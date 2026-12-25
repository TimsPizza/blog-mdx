import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { okAsync } from "neverthrow";
import { GET, POST } from "@/app/api/comments/route";
import { GET as adminList, POST as moderate } from "@/app/api/admin/comments/route";

vi.mock("@/lib/server/admin-auth", () => ({
  requireAdminResult: () => okAsync({}),
}));

let db: DatabaseSync;
beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec(readFileSync("drizzle/0000_freezing_shard.sql", "utf8"));
  db.exec(
    "INSERT INTO comments (article_path,article_uid,author_name,content,status) VALUES ('old.mdx','old','192.0.2.55','Original','approved')",
  );
  db.exec(readFileSync("drizzle/0003_inline_comments.sql", "utf8"));
  for (const key of ["ACCOUNT_ID", "D1_DATABASE_ID", "API_TOKEN"])
    vi.stubEnv("CLOUDFLARE_" + key, "mock");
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

const article = { articleUid: "post1", articlePath: "forest.mdx", content: "A comment" };
const anchor = { quote: "松树🌲", prefix: "一棵", suffix: "下", start: 2, end: 6 };
const url = "http://localhost/api/comments";
function submit(body: object) {
  return POST(
    new Request(url, {
      method: "POST",
      headers: { "x-real-ip": "192.0.2.77" },
      body: JSON.stringify({ ...article, ...body }),
    }),
  );
}
async function list(uid = article.articleUid) {
  return (await (await GET(new Request(url + "?articleUid=" + uid))).json()).data;
}
async function action(action: string, id = 2) {
  const response = await moderate(
    new Request("http://localhost/api/admin/comments", {
      method: "POST",
      body: JSON.stringify({ action, ids: [id] }),
    }),
  );
  expect(response.ok).toBe(true);
}
it("migrates old comments without exposing visitor IP addresses and accepts regular posts", async () => {
  const old = await list("old");
  expect(old.items[0]).toMatchObject({
    anchor: null,
    authorName: "Anonymous",
    content: "Original",
  });
  expect((await submit({})).ok).toBe(true);
  expect(db.prepare("select anchor,author_name from comments where id=2").get()).toEqual({
    anchor: null,
    author_name: "Anonymous",
  });
});

it("round-trips a quoted passage through moderation, public cache and replies", async () => {
  expect((await submit({ anchor: { ...anchor, untrusted: true } })).ok).toBe(true);
  expect((await list()).items).toEqual([]);
  const pending = await adminList(
    new Request("http://localhost/api/admin/comments?status=pending"),
  );
  expect((await pending.json()).data.items[0].anchor).toEqual(anchor);
  await action("approve");
  const publicList = await list();
  expect(publicList.items[0]).toMatchObject({ anchor, authorName: "Anonymous" });
  expect(JSON.stringify(publicList)).not.toContain("192.0.2.77");
  await action("archive");
  expect((await list()).items).toEqual([]);
  await action("unarchive");
  expect((await list()).items[0].anchor).toEqual(anchor);
  expect((await submit({ parentId: 2 })).ok).toBe(true);
  await action("approve", 3);
  expect((await list()).items).toContainEqual(
    expect.objectContaining({ anchor: null, parentId: 2 }),
  );
  await action("delete");
  expect((await list()).items).toEqual([]);
});

it("rejects malformed, oversize or reply anchors and cross-article reply targets", async () => {
  for (const value of [
    {},
    true,
    { ...anchor, start: -1 },
    { ...anchor, end: 7 },
    { ...anchor, prefix: "a".repeat(33) },
    { ...anchor, quote: "a".repeat(1001), end: 1003 },
    { ...anchor, quote: "    " },
  ]) {
    expect((await submit({ anchor: value })).status).toBe(400);
  }
  expect((await submit({ anchor, parentId: 1 })).status).toBe(400);
  expect((await submit({ parentId: 1 })).status).toBe(400);
  expect(db.prepare("select count(*) as total from comments").get()?.total).toBe(1);
});
