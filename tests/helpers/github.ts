import { vi } from "vitest";

type File = { content: string; sha: string };

/** In-memory GitHub Contents API; production Octokit and content-store code run unchanged. */
export class GitHubFixture {
  readonly files = new Map<string, File>();
  readonly failedReads = new Map<string, number>();
  readonly failedDeletes = new Set<string>();
  readonly failedWrites = new Set<string>();
  readonly commits: string[] = [];
  private revision = 0;
  private readonly snapshots = new Map<string, Map<string, File>>();
  private delayedRead?: { path: string; started: () => void; resume: Promise<void> };

  pauseNextRead(path: string) {
    let started!: () => void;
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { started = resolve; });
    const resume = new Promise<void>((resolve) => { release = resolve; });
    this.delayedRead = { path, started, resume };
    return { pending, release };
  }

  private snapshot() {
    const revision = `commit-${this.revision}`;
    this.snapshots.set(revision, new Map(this.files));
    return revision;
  }

  seed(path: string, content: string) {
    this.files.set(path, { content, sha: `blob-${++this.revision}` });
  }

  article(path: string, title = path, status = "published") {
    this.seed(
      `content/${path}`,
      `---\nuid: ${path}\ntitle: ${title}\nstatus: ${status}\noriginalCategory: notes\ncreatedAt: 1700000000\n---\n\n${title} body`,
    );
  }

  readonly fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.origin !== "https://api.github.com") {
      throw new Error(`Unexpected network request: ${url.origin}`);
    }
    if (url.pathname === "/repos/test/blog/commits") {
      return Response.json([{ sha: this.snapshot() }]);
    }
    const prefix = "/repos/test/blog/contents/";
    if (!url.pathname.startsWith(prefix)) {
      throw new Error(`Unexpected GitHub request: ${url.pathname}`);
    }
    const path = decodeURIComponent(url.pathname.slice(prefix.length));
    const method = init?.method ?? "GET";
    const respond = (data: unknown, status = 200) =>
      Response.json(data, { status });

    if (method === "GET") {
      const failureStatus = this.failedReads.get(path);
      if (failureStatus !== undefined) {
        return respond({ message: "Read failed" }, failureStatus);
      }
      const files = this.snapshots.get(url.searchParams.get("ref") ?? "") ?? this.files;
      const delayedRead = this.delayedRead;
      if (delayedRead?.path === path) {
        this.delayedRead = undefined;
        delayedRead.started();
        await delayedRead.resume;
      }
      const file = files.get(path);
      if (file) {
        return respond({
          type: "file",
          path,
          name: path.split("/").at(-1),
          sha: file.sha,
          content: Buffer.from(file.content).toString("base64"),
        });
      }
      const entries = new Map();
      for (const [filePath, file] of files) {
        if (!filePath.startsWith(`${path}/`)) continue;
        const relativePath = filePath.slice(path.length + 1);
        const name = relativePath.split("/")[0];
        entries.set(name, {
          name,
          path: `${path}/${name}`,
          type: relativePath.includes("/") ? "dir" : "file",
          sha: file.sha,
        });
      }
      return entries.size
        ? respond(Array.from(entries.values()))
        : respond({ message: "Not Found" }, 404);
    }

    const body = JSON.parse(String(init?.body));
    const existing = this.files.get(path);
    if (existing && existing.sha !== body.sha) {
      return respond({ message: "SHA conflict" }, 409);
    }
    if (method === "PUT") {
      if (this.failedWrites.has(path)) return respond({ message: "Write failed" }, 422);
      this.seed(path, Buffer.from(body.content, "base64").toString("utf8"));
      this.commits.push(`commit-${this.revision}`);
      return respond({
        content: { sha: this.files.get(path)!.sha },
        commit: { sha: `commit-${this.revision}` },
      });
    }
    if (method === "DELETE") {
      if (this.failedDeletes.has(path)) return respond({ message: "Delete failed" }, 409);
      this.files.delete(path);
      const commit = `commit-${++this.revision}`;
      this.commits.push(commit);
      return respond({ commit: { sha: commit } });
    }
    throw new Error(`Unexpected GitHub method: ${method}`);
  });
}
