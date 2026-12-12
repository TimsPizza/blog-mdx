import { CONTENT_CACHE_TAG } from "@/lib/server/content-cache";
import { AppError } from "@/types/error";
import { okAsync, type ResultAsync } from "neverthrow";
import { createRequire } from "node:module";
import type { WorkStore } from "next/dist/server/app-render/work-async-storage.external";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GitHubFixture } from "./helpers/github";

// Exercise Next 16.1's real cache and request-completion invalidation, not the
// next/cache test double used by the mutation matrix in content-revalidation.test.ts.
const require = createRequire(import.meta.url);
require("next/dist/server/node-environment-baseline");
const { IncrementalCache } = require("next/dist/server/lib/incremental-cache") as typeof import("next/dist/server/lib/incremental-cache");
const { default: FileSystemCache } = require("next/dist/server/lib/incremental-cache/file-system-cache") as typeof import("next/dist/server/lib/incremental-cache/file-system-cache");
const { tagsManifest } = require("next/dist/server/lib/incremental-cache/tags-manifest.external") as typeof import("next/dist/server/lib/incremental-cache/tags-manifest.external");
const { workAsyncStorage } = require("next/dist/server/app-render/work-async-storage.external") as typeof import("next/dist/server/app-render/work-async-storage.external");
const { executeRevalidates } = require("next/dist/server/revalidation-utils") as typeof import("next/dist/server/revalidation-utils");

vi.mock("@/lib/server/admin-auth", () => ({
  requireAdminResult: () => okAsync({ user: { id: "admin" } }),
  requireAdminSession: async () => null,
}));
vi.mock("@/lib/server/newsletter", () => ({
  enqueueArticleForNewsletter: () => okAsync(undefined),
}));

async function value<T>(result: ResultAsync<T, AppError>): Promise<T> {
  const resolved = await result;
  if (resolved.isErr()) throw resolved.error;
  return resolved.value;
}

describe("real Next cache runtime", () => {
  let github: GitHubFixture;
  let incrementalCache: InstanceType<typeof IncrementalCache>;

  async function request<T>(run: () => Promise<T>): Promise<T> {
    vi.advanceTimersByTime(10);
    const store = {
      page: "/api/article/route",
      route: "/api/article",
      isStaticGeneration: false,
      incrementalCache,
      previouslyRevalidatedTags: [],
    } as unknown as WorkStore;
    return workAsyncStorage.run(store, async () => {
      try {
        return await run();
      } finally {
        await executeRevalidates(store);
      }
    });
  }

  async function article(op: string, params: Record<string, unknown> = {}) {
    const { POST } = await import("@/app/api/article/route");
    return request(() => POST(new Request("http://localhost/api/article", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ v: 1, op, params }),
    })));
  }

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["Date"] });
    tagsManifest.clear();
    vi.stubEnv("MDX_REPO_URL", `https://github.com/test/blog#runtime-${crypto.randomUUID()}`);
    vi.stubEnv("GITHUB_REPO_ACCESS_TOKEN", "fixture-token");
    github = new GitHubFixture();
    github.article("notes/existing.mdx", "Existing");
    vi.stubGlobal("fetch", github.fetch);
    vi.spyOn(console, "error").mockImplementation(() => {});
    incrementalCache = new IncrementalCache({
      dev: false,
      requestHeaders: {},
      flushToDisk: false,
      maxMemoryCacheSize: 1024 * 1024,
      CurCacheHandler: FileSystemCache,
      getPrerenderManifest: () => ({
        version: 4, routes: {}, dynamicRoutes: {}, notFoundRoutes: [],
        preview: { previewModeId: "fixture", previewModeEncryptionKey: "", previewModeSigningKey: "" },
      }),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("serves create, read, update, and delete through the article route and revalidates each write", async () => {
    const slug = "new-category/new";
    const path = `${slug}.mdx`;
    const uid = "new-article";
    const { getPostByPath } = await import("@/lib/api");
    const expiredAt = () => tagsManifest.get(CONTENT_CACHE_TAG)?.expired ?? 0;
    const readList = async () => {
      const response = await article("list");
      expect(response.status).toBe(200);
      const { data } = await response.json();
      return data.items;
    };

    expect(await readList()).toMatchObject([{ path: "notes/existing" }]);
    github.fetch.mockClear();
    await readList();
    expect(github.fetch).toHaveBeenCalledTimes(1); // Only the uncached revision check.

    const created = await article("upsert", {
      path, content: "New body",
      meta: { uid, title: "New", status: "published" },
    });
    expect(created.status).toBe(200);
    expect(expiredAt()).toBeGreaterThan(0);
    const afterCreate = expiredAt();
    const { data: { newSha: createdSha } } = await created.json();
    expect(github.files.has("content/new-category/.keep")).toBe(false);
    expect(await readList()).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: slug, title: "New" }),
      expect.objectContaining({ path: "notes/existing" }),
    ]));

    const retrieved = await article("get", { uid });
    expect(retrieved.status).toBe(200);
    expect(await retrieved.json()).toMatchObject({
      data: { articleUid: uid, sha: createdSha, post: { path: slug, content: expect.stringContaining("New body") } },
    });
    const detail = await request(() => value(getPostByPath(slug)));
    expect(detail.post.content.mdx).toContain("New body");

    github.failedReads.set("content/notes/existing.mdx", 503);
    const updated = await article("upsert", {
      path, sha: createdSha, content: "Edited body",
      meta: { uid, title: "Edited", status: "published" },
    });
    expect(updated.status).toBe(200);
    expect(expiredAt()).toBeGreaterThan(afterCreate);
    const afterUpdate = expiredAt();
    const { data: { newSha: updatedSha } } = await updated.json();
    expect(updatedSha).not.toBe(createdSha);
    expect(await readList()).toMatchObject([{ path: slug, title: "Edited" }]);
    const editedDetail = await request(() => value(getPostByPath(slug)));
    expect(editedDetail.post.content.mdx).toContain("Edited body");
    github.failedReads.clear();

    const deleted = await article("delete", { path, sha: updatedSha });
    expect(deleted.status).toBe(200);
    expect(expiredAt()).toBeGreaterThan(afterUpdate);
    expect(await readList()).toMatchObject([{ path: "notes/existing" }]);
    const missing = await article("get", { uid });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    const deletedDetail = await request(async () => getPostByPath(slug));
    expect(deletedDetail.isErr() && deletedDetail.error.code).toBe("NOT_FOUND");
  }, 10_000);

  it("serves healthy articles and recovers a failed read at the same revision", async () => {
    const brokenPath = "content/notes/unavailable.mdx";
    const brokenUrlPath = `/repos/test/blog/contents/${brokenPath}`;
    const requestedPaths = () => github.fetch.mock.calls.map(([url]) =>
      decodeURIComponent(new URL(String(url)).pathname),
    );
    github.article("notes/unavailable.mdx", "Unavailable");
    github.article("diary/another.mdx", "Another");
    github.failedReads.set(brokenPath, 503);

    const partial = await article("list");
    expect(partial.status).toBe(200);
    const { data: { items } } = await partial.json();
    expect(items.map((item: { path: string }) => item.path).sort()).toEqual([
      "diary/another", "notes/existing",
    ]);
    expect(requestedPaths().filter((path) => path === brokenUrlPath)).toHaveLength(1);
    expect(console.error).toHaveBeenCalledWith("[content] GitHub content read failed", expect.objectContaining({
      key: `document:${brokenPath}`, githubStatus: 503,
    }));

    const { getPostListingData } = await import("@/lib/api");
    for (const fresh of [false, true]) {
      const listing = await request(() => value(getPostListingData({ fresh })));
      expect(listing.posts.map((post) => post.slug).sort()).toEqual([
        "diary/another", "notes/existing",
      ]);
    }
    github.failedReads.set(brokenPath, 403);
    const direct = await article("get", { path: "notes/unavailable.mdx" });
    expect(direct.status).toBe(403);

    github.failedReads.delete(brokenPath);
    github.fetch.mockClear();
    const recovered = await article("list");
    expect(recovered.status).toBe(200);
    const { data: { items: recoveredItems } } = await recovered.json();
    expect(recoveredItems.map((item: { path: string }) => item.path).sort()).toEqual([
      "diary/another", "notes/existing", "notes/unavailable",
    ]);
    expect(requestedPaths()).toEqual(["/repos/test/blog/commits", brokenUrlPath]);
  });

  it("expires cached data at request completion even if the revision stays the same", async () => {
    const content = await import("@/lib/server/content-store");
    const { revalidateContentRoutes } = await import("@/lib/server/content-revalidation");
    await request(() => value(content.listDocuments()));
    await request(async () => revalidateContentRoutes());
    github.fetch.mockClear();
    await request(() => value(content.listDocuments()));
    expect(github.fetch.mock.calls.some(([url]) => String(url).includes("/contents/"))).toBe(true);
  });

  it("cannot cache an old in-flight snapshot under the post-publication revision", async () => {
    const content = await import("@/lib/server/content-store");
    const paused = github.pauseNextRead("content/notes");
    const oldRequest = request(() => value(content.listDocuments()));
    await paused.pending;
    await request(async () => {
      const store = content.getContentStore();
      if (store.isErr()) throw store.error;
      await value(store.value.upsertDoc({
        path: "notes/new.mdx", content: "New body", message: "publish",
        meta: { uid: "new", title: "New", status: "published" },
      }));
    });
    paused.release();
    const oldDocs = await oldRequest;
    expect(oldDocs.map((doc) => doc.path)).not.toContain("notes/new.mdx");
    const newDocs = await request(() => value(content.listDocuments()));
    expect(newDocs.map((doc) => doc.path)).toContain("notes/new.mdx");
  });
});
