import { runArticleBatch } from "@/components/admin/article-batch";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("archives a large selection in order with only one request in flight", async () => {
  const targets = Array.from({ length: 100 }, (_, i) => ({ path: `notes/${i}.mdx` }));
  const progress: number[] = [];
  const paths: string[] = [];
  let inFlight = 0;
  let peak = 0;
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    paths.push(JSON.parse(String(init.body)).params.path);
    peak = Math.max(peak, ++inFlight);
    await Promise.resolve();
    inFlight--;
    return Response.json({ ok: true });
  });

  const failed = await runArticleBatch("archive", targets, new AbortController().signal, (n) => {
    progress.push(n);
  });

  expect(peak).toBe(1);
  expect(paths).toEqual(targets.map(({ path }) => path));
  expect(progress).toEqual(targets.map((_, i) => i + 1));
  expect(failed.size).toBe(0);
});

it("continues after a timeout and a network error without retrying either write", async () => {
  const targets = ["a", "b", "c"].map((path) => ({ path }));
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response("FUNCTION_INVOCATION_TIMEOUT", { status: 504 }))
    .mockRejectedValueOnce(new TypeError("Network error"))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  vi.stubGlobal("fetch", request);

  const failed = await runArticleBatch("unarchive", targets, new AbortController().signal, vi.fn());

  expect(failed).toEqual(new Set(["a", "b"]));
  expect(request).toHaveBeenCalledTimes(3);
  expect(request).toHaveBeenLastCalledWith("/api/article", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      v: 1,
      op: "unarchive",
      params: { path: "c", message: "chore: unarchive c" },
    }),
  });
});

it("stops dispatching queued deletes when the page is left", async () => {
  const controller = new AbortController();
  const request = vi.fn(async () => {
    controller.abort();
    return Response.json({ ok: true });
  });
  vi.stubGlobal("fetch", request);

  await runArticleBatch("delete", [{ path: "a" }, { path: "b" }], controller.signal, vi.fn());

  expect(request).toHaveBeenCalledTimes(1);
});
