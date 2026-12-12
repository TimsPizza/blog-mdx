import { GET } from "@/app/api/admin/visits/route";
import { okAsync } from "neverthrow";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/lib/server/admin-auth", () => ({
  requireAdminResult: () => okAsync({ user: { id: "admin" } }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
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
