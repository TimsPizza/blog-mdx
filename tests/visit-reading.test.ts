import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { okAsync, errAsync } from "neverthrow";
import { POST } from "@/app/api/visits/route";
import { GET as list } from "@/app/api/admin/visits/route";
import { GET as detail } from "@/app/api/admin/visits/reading/route";
import { proxy } from "@/proxy";
import { NextRequest } from "next/server";
import { AppError } from "@/types/error";

let allowed = true;
vi.mock("@/lib/server/admin-auth", () => ({
  requireAdminResult: () => (allowed ? okAsync({}) : errAsync(AppError.unauthorized())),
}));

let db: DatabaseSync;
beforeEach(() => {
  allowed = true;
  db = new DatabaseSync(":memory:");
  db.exec(readFileSync("drizzle/0000_freezing_shard.sql", "utf8"));
  db.exec("insert into visits(article_path,article_uid) values ('old.mdx','old')");
  db.exec(readFileSync("drizzle/0001_reading_progress.sql", "utf8"));
  db.exec(readFileSync("drizzle/0002_visit_completion.sql", "utf8"));
  for (const key of ["ACCOUNT_ID", "D1_DATABASE_ID", "API_TOKEN"]) {
    vi.stubEnv("CLOUDFLARE_" + key, "mock");
  }
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const { sql, params } = JSON.parse(String(init.body));
    const results = db.prepare(sql).all(...params);
    return Response.json({ success: true, result: [{ results }] });
  });
});

afterEach(() => {
  db.close();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const visitKey = "a".repeat(32);
const article = { articlePath: "one.mdx", articleUid: "one" };
const visit = { visitKey, ...article };
const points = [15, 81, 52].map((progress, i) => ({
  at: Date.now() + i * 1000,
  durationMs: i * 1000,
  progress,
}));
const url = "http://localhost/api/admin/visits";
const request = () => new Request(url + "/reading?id=2");

async function post(payload: unknown) {
  const response = await POST(
    new Request("http://localhost/api/visits", {
      method: "POST",
      headers: { "x-real-ip": "192.0.2.44" },
      body: JSON.stringify(payload),
    }),
  );
  return response.status;
}

it("migrates existing visits, accepts old clients and isolates simultaneous tabs", async () => {
  expect(await post(visit)).toBe(202);
  expect(await post({ ...visit, visitKey: "b".repeat(32) })).toBe(202);
  expect(await post(article)).toBe(202);
  expect(await post({ visitKey, batch: { sequence: 0, points } })).toBe(202);
  const { data } = await (await list(new Request(url))).json();
  expect(data.items).toHaveLength(4);
  expect(data.items.find((item: { id: number }) => item.id === 2).durationMs).toBe(2000);
  expect(
    data.items.filter((item: { durationMs: number | null }) => item.durationMs == null),
  ).toHaveLength(3);
  expect(JSON.stringify(data)).not.toContain(visitKey);
  expect(JSON.stringify(data)).not.toContain("points");
});

it("handles a close before registration, stale checkpoints, retries and reversed arrival", async () => {
  const first = { sequence: 0, points: points.slice(0, 2) };
  const partial = { sequence: 0, points: points.slice(0, 1) };
  const last = { sequence: 1, points: points.slice(2) };
  expect(await post({ ...visit, batch: last })).toBe(202);
  expect(await post(visit)).toBe(202);
  for (const batch of [partial, first, first, partial, last]) {
    expect(await post({ visitKey, batch })).toBe(202);
  }
  const response = await detail(request());
  expect((await response.json()).data.points).toEqual(points);
  expect(db.prepare("select count(*) as count from visits").get()?.count).toBe(2);
  db.exec("delete from visits where id = 2");
  expect(db.prepare("select * from reading_batches").all()).toEqual([]);
});

it("rejects invalid samples before creating a visit and requires admin for reads", async () => {
  for (const invalid of [
    [],
    Array(21).fill(points[0]),
    [...points].reverse(),
    [{ ...points[0], progress: 101 }],
    [{ ...points[0], durationMs: -1 }],
    [{ ...points[0], at: "now" }],
  ]) {
    expect(await post({ ...visit, batch: { sequence: 0, points: invalid } })).toBe(400);
  }
  expect(await post({ ...article, batch: { sequence: 0, points } })).toBe(400);
  expect(await post({ ...visit, batch: { sequence: -1, points } })).toBe(400);
  expect(db.prepare("select count(*) as count from visits").get()?.count).toBe(1);
  allowed = false;
  expect((await detail(request())).status).toBe(401);
});

it("keeps the API budget for comments available after throttling reading uploads", () => {
  const headers = { "x-real-ip": "192.0.2.111" };
  const upload = new NextRequest("http://localhost/api/visits", { method: "POST", headers });
  for (let i = 0; i < 100; i++) expect(proxy(upload).status).toBe(200);
  expect(proxy(upload).status).toBe(429);
  expect(proxy(new NextRequest("http://localhost/api/comments", { headers })).status).toBe(200);
});

it("keeps completion per visit even with identical IPs, articles and 100% readings", async () => {
  const other = { ...visit, visitKey: "c".repeat(32) };
  const startedAt = Date.now() - 10_000;
  const completedAt = startedAt + 5000;
  expect(await post(visit)).toBe(202);
  expect(await post(other)).toBe(202);
  const batch = { sequence: 0, points: [{ ...points[0], progress: 100 }] };
  expect(await post({ visitKey: other.visitKey, batch })).toBe(202);
  expect(await post({ ...visit, startedAt, completedAt })).toBe(202);
  expect(await post({ ...visit, startedAt, completedAt: completedAt + 100 })).toBe(202);
  const { data } = await (await list(new Request(url))).json();
  expect(data.items).toHaveLength(3);
  expect(data.items).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: 2,
        ip: "192.0.2.44",
        completedAt: new Date(completedAt).toISOString(),
        durationMs: null,
      }),
      expect.objectContaining({ id: 3, ip: "192.0.2.44", completedAt: null, durationMs: 0 }),
      expect.objectContaining({ id: 1, completedAt: null }),
    ]),
  );
});

it("accepts an offline completion before registration without a second visit", async () => {
  const startedAt = Date.now() - 8000;
  const completedAt = startedAt + 3000;
  expect(await post({ ...visit, startedAt, completedAt })).toBe(202);
  expect(await post({ ...visit, startedAt })).toBe(202);
  expect(await post({ visitKey, batch: { sequence: 0, points } })).toBe(202);
  const { data } = await (await list(new Request(url))).json();
  expect(data.items).toHaveLength(2);
  expect(data.items).toContainEqual(
    expect.objectContaining({
      completedAt: new Date(completedAt).toISOString(),
      durationMs: 2000,
    }),
  );
});

it("rejects unkeyed or malformed completion events", async () => {
  const startedAt = Date.now();
  expect(await post({ ...article, startedAt, completedAt: startedAt })).toBe(400);
  for (const completedAt of [null, true, "now", startedAt - 1, startedAt + 600_000]) {
    expect(await post({ ...visit, startedAt, completedAt })).toBe(400);
  }
  expect(db.prepare("select count(*) as count from visits").get()?.count).toBe(1);
});
