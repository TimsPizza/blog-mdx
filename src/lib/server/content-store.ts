import { GitHubContentStore } from "@/lib/api/github";
import { type MdxDocument } from "@/lib/api/types";
import {
  CONTENT_CACHE_TAG,
  CONTENT_CACHE_TTL_SECONDS,
} from "@/lib/server/content-cache";
import { revalidateContentRoutes } from "@/lib/server/content-revalidation";
import { AppError } from "@/types/error";
import { err, errAsync, ok, type Result, ResultAsync } from "neverthrow";
import { unstable_cache } from "next/cache";

type RepoConfig = {
  owner: string;
  repo: string;
  branch?: string;
};

function parseRepoUrl(url: string | undefined): Result<RepoConfig, AppError> {
  if (!url) {
    return err(
      new AppError({
        code: "INTERNAL",
        message: "MDX_REPO_URL environment variable is required.",
        tag: "ENV",
        expose: false,
      }),
    );
  }
  const trimmed = url.trim();
  const match = trimmed.match(
    /github\.com[:/]+([^/]+)\/([^/#?]+)(?:[#?](.*))?/i,
  );
  if (!match) {
    return err(
      new AppError({
        code: "INTERNAL",
        message: `MDX_REPO_URL is not a valid GitHub repository URL: ${url}`,
        tag: "ENV",
        expose: false,
      }),
    );
  }
  const owner = match[1];
  const repo = match[2];
  const rest = match[3];
  const branch = rest ? rest.replace(/^ref=|^#/, "") : undefined;
  return ok({
    owner,
    repo: repo.replace(/\.git$/, ""),
    branch,
  });
}

let cachedStore: GitHubContentStore | null = null;

export function getContentStore(): Result<GitHubContentStore, AppError> {
  if (cachedStore) return ok(cachedStore);
  return parseRepoUrl(process.env.MDX_REPO_URL).andThen((repoConfig) => {
    const token =
      process.env.GITHUB_REPO_ACCESS_TOKEN ?? process.env.GITHUB_TOKEN;
    if (!token) {
      return err(
        new AppError({
          code: "INTERNAL",
          message:
            "GITHUB_REPO_ACCESS_TOKEN or GITHUB_TOKEN environment variable is required.",
          tag: "ENV",
          expose: false,
        }),
      );
    }
    cachedStore = new GitHubContentStore({
      owner: repoConfig.owner,
      repo: repoConfig.repo,
      branch: repoConfig.branch,
      docsPath: "content",
      token,
      onWrite: revalidateContentRoutes,
    });
    return ok(cachedStore);
  });
}

function readSnapshot<T>(
  key: string,
  revision: string,
  read: () => ResultAsync<T, AppError>,
): ResultAsync<T, AppError> {
  const cachedRead = unstable_cache(
    async () => {
      const result = await read();
      if (result.isErr()) throw result.error;
      return result.value;
    },
    // Immutable snapshots keep a slow pre-write read from repopulating
    // the current revision's cache after invalidation.
    ["mdx-content", process.env.MDX_REPO_URL ?? "", revision, key],
    {
      tags: [CONTENT_CACHE_TAG],
      revalidate: CONTENT_CACHE_TTL_SECONDS,
    },
  );
  return ResultAsync.fromPromise(
    cachedRead(),
    (error) => AppError.fromUnknown(error, { tag: "FETCH" }),
  );
}

function logReadError(key: string, error: AppError): AppError {
  console.error("[content] GitHub content read failed", {
    key,
    code: error.code,
    tag: error.tag,
    githubStatus: error.details?.githubStatus,
    message: error.message,
  });
  return error;
}

function readAtRevision<T>(
  key: string,
  read: (store: GitHubContentStore, revision: string) => ResultAsync<T, AppError>,
): ResultAsync<T, AppError> {
  return getContentStore().match(
    (store) => store.getRevision().andThen((revision) => read(store, revision)),
    (error) => errAsync(error),
  ).mapErr((error) => logReadError(key, error));
}

function readCached<T>(
  key: string,
  read: (store: GitHubContentStore, revision: string) => ResultAsync<T, AppError>,
): ResultAsync<T, AppError> {
  return readAtRevision(key, (store, revision) =>
    readSnapshot(key, revision, () => read(store, revision)),
  );
}

function readAvailableDocuments(
  paths: string[],
  read: (path: string) => ResultAsync<MdxDocument, AppError>,
): ResultAsync<MdxDocument[], AppError> {
  return ResultAsync.combine(
    paths.map((path) =>
      read(path).orElse((error) => {
        logReadError(`document:${path}`, error);
        return ok(null);
      }),
    ),
  ).map((docs) => docs.filter((doc) => doc !== null));
}

export function listDocuments(): ResultAsync<MdxDocument[], AppError> {
  return readAtRevision("documents", (store, revision) =>
    readSnapshot("document-paths", revision, () =>
      store.listDocumentPaths(revision),
    ).andThen((paths) =>
      readAvailableDocuments(paths, (path) =>
        readSnapshot(`document:${path}`, revision, () =>
          store.getDoc(path, revision, { bestEffort: true }),
        ),
      ),
    ),
  );
}

export function listDocumentsFresh(): ResultAsync<MdxDocument[], AppError> {
  return getContentStore().match(
    (store) =>
      store.listDocumentPaths().andThen((paths) =>
        readAvailableDocuments(paths, (path) =>
          store.getDoc(path, undefined, { bestEffort: true }),
        ),
      ),
    (error) => errAsync(error),
  );
}

export function getDocument(
  path: string,
  options: { fresh?: boolean } = {},
): ResultAsync<MdxDocument, AppError> {
  if (!options.fresh) {
    return readCached(`document:${path}`, (store, revision) =>
      store.getDoc(path, revision),
    );
  }
  return getContentStore().match(
    (store) => store.getDocFresh(path),
    (error) => errAsync(error),
  );
}

export function listAllCategories(): ResultAsync<string[], AppError> {
  return readCached("categories", (store, revision) =>
    store.listAllCategories(revision),
  );
}

export function listDocsByCategory(
  category: string,
): ResultAsync<MdxDocument[], AppError> {
  return readCached(`category:${category}`, (store, revision) =>
    store.listDocsByCategory(category, revision),
  );
}

export function createCategory(
  category: string,
): ResultAsync<{ path: string; commitSha?: string }, AppError> {
  return getContentStore().match(
    (store) => store.createCategory(category),
    (error) => errAsync(error),
  );
}

export function deleteCategory(
  category: string,
): ResultAsync<{ deleted: true; commitSha?: string }, AppError> {
  return getContentStore().match(
    (store) => store.deleteCategory(category),
    (error) => errAsync(error),
  );
}
