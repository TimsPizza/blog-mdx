import { AppError } from "@/types/error";
import type { ResultAsync } from "neverthrow";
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
      page: "/api/fixture/route",
      route: "/api/fixture",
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

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["Date"] });
    tagsManifest.clear();
    vi.stubEnv("MDX_REPO_URL", `https://github.com/test/blog#runtime-${crypto.randomUUID()}`);
    vi.stubEnv("GITHUB_REPO_ACCESS_TOKEN", "fixture-token");
    github = new GitHubFixture();
    github.article("notes/existing.mdx", "Existing");
    vi.stubGlobal("fetch", github.fetch);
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

  it("reuses cached lists and returns a new publication on the next request", async () => {
    const content = await import("@/lib/server/content-store");
    await request(() => value(content.listDocuments()));
    github.fetch.mockClear();
    await request(() => value(content.listDocuments()));
    expect(github.fetch).toHaveBeenCalledTimes(1); // Only the uncached revision check.

    await request(async () => {
      const store = content.getContentStore();
      if (store.isErr()) throw store.error;
      await value(store.value.upsertDoc({
        path: "notes/new.mdx", content: "New body", message: "publish",
        meta: { uid: "new", title: "New", status: "published" },
      }));
    });
    const docs = await request(() => value(content.listDocuments()));
    expect(docs.map((doc) => doc.path)).toEqual(["notes/existing.mdx", "notes/new.mdx"]);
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
