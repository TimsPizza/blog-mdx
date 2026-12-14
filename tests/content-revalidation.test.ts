import { coverMetadata, DEFAULT_FRAME, normalizeFrame } from "@/lib/image-frame";
import { AppError } from "@/types/error";
import { errAsync, okAsync, type ResultAsync } from "neverthrow";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GitHubFixture } from "./helpers/github";

const cache = vi.hoisted(() => {
  const entries = new Map<string, { value: unknown; tags: string[] }>();
  return {
    entries,
    revalidatePath: vi.fn(),
    revalidateTag: vi.fn((tag: string) => {
      for (const [key, entry] of entries) {
        if (entry.tags.includes(tag)) entries.delete(key);
      }
    }),
    unstable_cache: vi.fn((read: () => Promise<unknown>, keys: string[], options: { tags: string[] }) => async () => {
      const key = JSON.stringify(keys);
      if (entries.has(key)) return structuredClone(entries.get(key)!.value);
      const value = await read();
      entries.set(key, { value: structuredClone(value), tags: options.tags });
      return value;
    }),
  };
});

const newsletter = vi.hoisted(() => ({ enqueue: vi.fn() }));
vi.mock("next/cache", () => cache);
vi.mock("octokit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("octokit")>();
  return {
    ...actual,
    Octokit: class extends actual.Octokit {
      constructor(options: ConstructorParameters<typeof actual.Octokit>[0]) {
        super({ ...options, retry: { enabled: false }, throttle: { enabled: false } });
      }
    },
  };
});
vi.mock("@/lib/server/admin-auth", () => ({
  requireAdminResult: () => okAsync({ user: { id: "admin" } }),
  requireAdminSession: async () => ({ user: { id: "admin" } }),
}));
vi.mock("@/lib/server/newsletter", () => ({ enqueueArticleForNewsletter: newsletter.enqueue }));

async function value<T>(result: ResultAsync<T, AppError>): Promise<T> {
  const resolved = await result;
  if (resolved.isErr()) throw resolved.error;
  return resolved.value;
}

async function worker() {
  vi.resetModules();
  return {
    content: await import("@/lib/server/content-store"),
    api: await import("@/lib/api"),
    article: await import("@/app/api/article/route"),
    categories: await import("@/app/api/categories/route"),
  };
}

type Worker = Awaited<ReturnType<typeof worker>>;

function articleRequest(op: string, params: Record<string, unknown>) {
  return new Request("http://localhost/api/article", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ v: 1, op, params }),
  });
}

function categoryRequest(method: string, payload: Record<string, unknown>) {
  return new Request("http://localhost/api/categories", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

async function prime(reader: Worker) {
  await value(reader.content.listDocuments());
  await value(reader.content.getDocument("notes/existing.mdx"));
  await value(reader.content.listAllCategories());
  await value(reader.api.getPostListingData());
}

describe("content changes invalidate readers in another server instance", () => {
  let github: GitHubFixture;

  beforeEach(() => {
    vi.clearAllMocks();
    cache.entries.clear();
    vi.stubEnv("MDX_REPO_URL", "https://github.com/test/blog#main");
    vi.stubEnv("GITHUB_REPO_ACCESS_TOKEN", "fixture-token");
    github = new GitHubFixture();
    github.seed("content/notes/.keep", "");
    github.seed("content/default/.keep", "");
    github.article("notes/existing.mdx", "Existing");
    github.article("archived/old.mdx", "Old", "archived");
    vi.stubGlobal("fetch", github.fetch);
    newsletter.enqueue.mockImplementation(() => okAsync(undefined));
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    try {
      // Every committed file operation, including partial failures, invalidates.
      expect(cache.revalidateTag).toHaveBeenCalledTimes(github.commits.length);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });

  it("shows a newly published article without waiting for the one-hour TTL", async () => {
    const reader = await worker();
    await prime(reader);
    const writer = await worker();
    const response = await writer.article.POST(articleRequest("upsert", {
      path: "new-category/new.mdx", content: "New body",
      meta: { uid: "new", title: "New", status: "published" },
    }));
    expect(response.status).toBe(200);
    const listing = await value(reader.api.getPostListingData());
    expect(listing.posts.map((post) => post.slug)).toContain("new-category/new");
    expect(listing.categories.map((category) => category.path)).toContain("new-category");
    expect((await value(reader.content.listAllCategories()))).toContain("new-category");
  });

  it("preserves the CDN URL and framing across frontmatter, listing and detail reads", async () => {
    const { api, article, content } = await worker();
    const frame = { ...DEFAULT_FRAME, width: 512, height: 200, x: 0, y: 85, fit: "contain" as const };
    const coverImageUrl = "https://cdn.example.com/image.png?w=900&v=4";
    const path = "notes/framing.mdx";
    const response = await article.POST(articleRequest("upsert", {
      path, content: "Framed",
      meta: { uid: "framing", status: "published", coverImageUrl, ...coverMetadata(frame) },
    }));
    expect(response.status).toBe(200);
    const doc = await value(content.getDocument(path));
    expect(doc.meta).toMatchObject({ coverImageUrl, coverFrame: frame });
    const { posts } = await value(api.getPostListingData());
    expect(posts.find((post) => post.articleUid === "framing")).toMatchObject({
      featured_media: coverImageUrl, coverFrame: frame,
    });
    const { post } = await value(api.getPostByPath("notes/framing"));
    expect(post.coverFrame).toEqual(frame);
  });

  it("handles old and malformed cover metadata", async () => {
    const { content } = await worker();
    github.seed("content/notes/old.mdx", "---\ncoverImageUrl: https://cdn.example.com/old.png\n---\n");
    expect((await value(content.getDocument("notes/old.mdx"))).meta.coverFrame).toEqual(DEFAULT_FRAME);
    expect(normalizeFrame({ width: -1, height: 9999, x: NaN, y: 130, fit: "invalid" }))
      .toEqual({ width: 160, height: 600, x: 50, y: 100, fit: "cover" });
  });

  it("returns edited content and title to an already warm reader", async () => {
    const reader = await worker();
    await prime(reader);
    const writer = await worker();
    const response = await writer.article.POST(articleRequest("upsert", {
      path: "notes/existing.mdx", content: "Updated body",
      sha: github.files.get("content/notes/existing.mdx")!.sha,
      meta: { uid: "existing", title: "Updated", status: "published" },
    }));
    expect(response.status).toBe(200);
    expect((await value(reader.content.getDocument("notes/existing.mdx"))).content.trim()).toBe("Updated body");
    expect((await value(reader.api.getPostListingData())).posts[0].title.rendered).toBe("Updated");
  });

  it("removes the old path and exposes the new category after an editor move", async () => {
    const reader = await worker();
    await prime(reader);
    const writer = await worker();
    const response = await writer.article.POST(articleRequest("upsert", {
      previousPath: "notes/existing.mdx", path: "moved/existing.mdx",
      content: "Moved body", sha: github.files.get("content/notes/existing.mdx")!.sha,
      meta: { uid: "existing", title: "Moved", status: "published" },
    }));
    expect(response.status).toBe(200);
    const listing = await value(reader.api.getPostListingData());
    expect(listing.posts.map((post) => post.slug)).toEqual(["moved/existing"]);
    expect(listing.categories.map((category) => category.path)).toEqual(["moved"]);
    expect((await reader.content.getDocument("notes/existing.mdx")).isErr()).toBe(true);
  });

  it.each(["archive", "delete"])("removes an article from public lists after %s", async (op) => {
    const reader = await worker();
    await prime(reader);
    const writer = await worker();
    const response = await writer.article.POST(articleRequest(op, { path: "notes/existing.mdx" }));
    expect(response.status).toBe(200);
    expect((await value(reader.api.getPostListingData())).posts).toEqual([]);
  });

  it("restores an article after unarchive", async () => {
    const reader = await worker();
    await prime(reader);
    const writer = await worker();
    const response = await writer.article.POST(articleRequest("unarchive", { path: "archived/old.mdx" }));
    expect(response.status).toBe(200);
    expect((await value(reader.api.getPostListingData())).posts.map((post) => post.slug)).toContain("notes/old");
  });

  it("invalidates after the GitHub commit even if newsletter enqueue fails", async () => {
    const reader = await worker();
    await prime(reader);
    const writer = await worker();
    newsletter.enqueue.mockImplementation(() => errAsync(AppError.internal("DB")));
    const response = await writer.article.POST(articleRequest("upsert", {
      path: "notes/new.mdx", content: "New body",
      meta: { uid: "new", title: "New", status: "published" },
    }));
    expect(response.status).toBe(500);
    expect(github.files.has("content/notes/new.mdx")).toBe(true);
    expect(cache.revalidatePath).toHaveBeenCalledWith("/posts");
    expect((await value(reader.api.getPostListingData())).posts.map((post) => post.slug)).toContain("notes/new");
  });

  it("invalidates a committed edit even when the following move fails", async () => {
    const reader = await worker();
    await prime(reader);
    const writer = await worker();
    github.failedWrites.add("content/moved/existing.mdx");
    const response = await writer.article.POST(articleRequest("upsert", {
      previousPath: "notes/existing.mdx", path: "moved/existing.mdx",
      content: "Committed edit", sha: github.files.get("content/notes/existing.mdx")!.sha,
      meta: { uid: "existing", title: "Committed", status: "published" },
    }));
    expect(response.status).toBe(500);
    expect(cache.revalidatePath).toHaveBeenCalledWith("/posts");
    expect((await value(reader.content.getDocument("notes/existing.mdx"))).content.trim()).toBe("Committed edit");
  });

  it("invalidates a copied destination even when deleting the source fails", async () => {
    const reader = await worker();
    await prime(reader);
    const writer = await worker();
    github.failedDeletes.add("content/notes/existing.mdx");
    const response = await writer.article.POST(articleRequest("archive", { path: "notes/existing.mdx" }));
    expect(response.status).toBe(409);
    expect(github.files.has("content/archived/existing.mdx")).toBe(true);
    expect(cache.revalidatePath).toHaveBeenCalledWith("/posts");
    expect((await value(reader.content.listDocuments())).map((doc) => doc.path)).toContain("archived/existing.mdx");
  });

  it("refreshes categories after creating a category", async () => {
    const reader = await worker();
    await prime(reader);
    const writer = await worker();
    const response = await writer.categories.POST(categoryRequest("POST", { name: "new-category" }));
    expect(response.status).toBe(200);
    expect((await value(reader.content.listAllCategories()))).toContain("new-category");
  });

  it.each(["move", "delete"])("refreshes posts and categories when deleting a category with mode %s", async (mode) => {
    const reader = await worker();
    await prime(reader);
    const writer = await worker();
    const response = await writer.categories.DELETE(categoryRequest("DELETE", { name: "notes", mode }));
    expect(response.status).toBe(200);
    const listing = await value(reader.api.getPostListingData());
    expect(listing.posts.map((post) => post.slug)).toEqual(mode === "move" ? ["default/existing"] : []);
    expect((await value(reader.content.listAllCategories()))).not.toContain("notes");
  });

  it("does not delete a category in part when one of its articles cannot be read", async () => {
    const writer = await worker();
    github.article("notes/unavailable.mdx", "Unavailable");
    github.failedReads.set("content/notes/unavailable.mdx", 403);

    const response = await writer.categories.DELETE(categoryRequest("DELETE", {
      name: "notes", mode: "delete",
    }));
    expect(response.status).toBe(403);
    expect(github.commits).toEqual([]);
    expect(github.files.has("content/notes/existing.mdx")).toBe(true);
  });

  it("does not revalidate when a write fails before any commit", async () => {
    const writer = await worker();
    github.failedWrites.add("content/notes/new.mdx");
    const response = await writer.article.POST(articleRequest("upsert", {
      path: "notes/new.mdx", content: "New body",
      meta: { uid: "new", title: "New", status: "published" },
    }));
    expect(response.status).toBe(500);
    expect(cache.revalidatePath).not.toHaveBeenCalled();
    expect(cache.revalidateTag).not.toHaveBeenCalled();
  });

  it("does not let a slow pre-publish read poison the next list request", async () => {
    const reader = await worker();
    const paused = github.pauseNextRead("content/notes");
    const pendingListing = value(reader.api.getPostListingData());
    await paused.pending;
    const writer = await worker();
    const response = await writer.article.POST(articleRequest("upsert", {
      path: "notes/new.mdx", content: "New body",
      meta: { uid: "new", title: "New", status: "published" },
    }));
    expect(response.status).toBe(200);
    paused.release();
    await pendingListing;
    expect((await value(reader.api.getPostListingData())).posts.map((post) => post.slug)).toContain("notes/new");
  });

  it("reuses cached documents for the same revision while checking the current head", async () => {
    const reader = await worker();
    await value(reader.content.listDocuments());
    github.fetch.mockClear();
    await value(reader.content.listDocuments());
    expect(github.fetch).toHaveBeenCalledTimes(1);
    expect(String(github.fetch.mock.calls[0][0])).toContain("/commits");
    expect(github.fetch.mock.calls[0][1]?.cache).toBe("no-store");
  });

  it("pins every directory and file read to one immutable revision", async () => {
    const reader = await worker();
    await value(reader.content.listDocuments());
    const refs = github.fetch.mock.calls
      .map(([url]) => new URL(String(url)))
      .filter((url) => url.pathname.includes("/contents/"))
      .map((url) => url.searchParams.get("ref"));
    expect(new Set(refs).size).toBe(1);
    expect(refs[0]).toMatch(/^commit-/);
  });

  it("expires tagged data immediately rather than serving stale data while revalidating", async () => {
    const writer = await worker();
    await writer.categories.POST(categoryRequest("POST", { name: "new-category" }));
    expect(cache.revalidateTag).toHaveBeenCalledWith("mdx-content", { expire: 0 });
    expect(cache.revalidatePath).toHaveBeenCalledWith("/api/categories");
    expect(cache.revalidatePath).toHaveBeenCalledWith("/admin/category");
  });
});
