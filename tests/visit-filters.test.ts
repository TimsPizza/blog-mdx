import { GET } from "@/app/api/admin/visits/route";
import {
  defaults,
  readVisitFilters,
  visitFilterParams,
  visitRequestParams,
} from "@/components/admin/visit-filters";
import { okAsync } from "neverthrow";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/lib/server/admin-auth", () => ({
  requireAdminResult: () => okAsync({ user: { id: "admin" } }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("restores exact filters and local calendar dates from a copied URL", () => {
  const filters = {
    articlePath: "笔记/a+b & c.mdx",
    exactPath: true,
    articleUid: "a#42",
    ip: "2001:db8::1",
    exactIp: true,
    ua: "Chrome/123",
    from: "2026-12-11",
    to: "2026-12-11",
    limit: "50",
  };
  const url = new URL(`http://localhost/admin/visits?${visitFilterParams(filters)}`);
  const restored = readVisitFilters(url.searchParams);
  expect(restored).toEqual(filters);
  const request = visitRequestParams(restored);
  expect(request.get("from")).toBe(new Date(2026, 11, 11).toISOString());
  expect(request.get("to")).toBe(new Date(2026, 11, 11, 23, 59, 59, 999).toISOString());
  expect(request.get("exactIp")).toBe("1");
  expect(request.get("exactPath")).toBe("1");
});

it("keeps default filters out of history and ignores unrelated parameters", () => {
  expect(visitFilterParams(defaults).toString()).toBe("");
  const params = new URLSearchParams("exactIp=1&exactPath=1&limit=-1&other=value");
  expect(readVisitFilters(params)).toEqual(defaults);
  const partial = readVisitFilters(new URLSearchParams("ip=192.0&limit=1000"));
  expect(visitFilterParams(partial).toString()).toBe("ip=192.0&limit=500");
});

async function visitQuery(filters: Record<string, string>) {
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "mock");
  vi.stubEnv("CLOUDFLARE_D1_DATABASE_ID", "mock");
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "mock");
  const requests: { sql: string; params: unknown[] }[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)));
    return Response.json({ success: true, result: [] });
  });
  const params = new URLSearchParams(filters);
  const response = await GET(new Request(`http://localhost/api/admin/visits?${params}`));
  expect(response.status).toBe(200);
  expect(requests).toHaveLength(1);
  return requests[0];
}

it("combines exact path and IP with both bounds of the selected day", async () => {
  const from = "2026-12-11T07:00:00.000Z";
  const to = "2026-12-12T06:59:59.999Z";
  const { sql, params } = await visitQuery({
    articlePath: "notes/one_two.mdx",
    exactPath: "1",
    ip: "192.0.2.1",
    exactIp: "1",
    from,
    to,
  });
  expect(sql).toContain('"article_path" = ?');
  expect(sql).toContain('"ip" = ?');
  expect(sql).toContain('"created_at" >= ?');
  expect(sql).toContain('"created_at" <= ?');
  expect(params).toEqual(["notes/one_two.mdx", "192.0.2.1", from, to, 200]);
});

it("keeps partial searches for typed filters", async () => {
  const { sql, params } = await visitQuery({ articlePath: "notes", ip: "192.0." });
  expect(sql).toContain('"article_path" like ?');
  expect(sql).toContain('"ip" like ?');
  expect(params).toEqual(["%notes%", "%192.0.%", 200]);
});
