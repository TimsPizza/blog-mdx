import { requireAdminResult } from "@/lib/server/admin-auth";
import { proxy } from "@/proxy";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let headers: Headers;
vi.mock("next/headers", () => ({
  headers: async () => headers,
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}));

function checkProxy(path: string, method = "GET") {
  return proxy(new NextRequest(`http://localhost:3000${path}`, { headers, method }));
}

describe("local admin access", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEV_ADMIN_BYPASS", "1");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("GITHUB_PROFILE_ID", undefined);
    headers = new Headers({ host: "localhost:3000" });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(["localhost:3000", "127.0.0.1:3000"])(
    "allows pages and same-origin requests on %s without OAuth credentials",
    async (host) => {
      headers.set("host", host);
      headers.set("sec-fetch-site", "none");
      expect(checkProxy("/admin/article").status).toBe(200);
      expect((await requireAdminResult()).isOk()).toBe(true);

      headers.set("sec-fetch-site", "same-origin");
      headers.set("origin", `http://${host}`);
      expect(checkProxy("/api/admin/subscribe", "POST").status).toBe(200);
      expect((await requireAdminResult()).isOk()).toBe(true);
    },
  );

  it.each([
    ["regular development", () => vi.stubEnv("DEV_ADMIN_BYPASS", undefined)],
    ["production", () => vi.stubEnv("NODE_ENV", "production")],
    ["Vercel", () => vi.stubEnv("VERCEL", "1")],
    ["remote hosts", () => headers.set("host", "localhost.example.com")],
    ["another port", () => headers.set("origin", "http://localhost:4000")],
    ["cross-site requests", () => headers.set("sec-fetch-site", "cross-site")],
  ] as const)("keeps authentication for %s", async (_, setup) => {
    vi.stubEnv("GITHUB_PROFILE_ID", "123");
    setup();
    expect(checkProxy("/admin/visits").status).toBe(307);
    expect(checkProxy("/api/admin/subscribe", "POST").status).toBe(401);
    expect((await requireAdminResult()).isErr()).toBe(true);
  });
});
