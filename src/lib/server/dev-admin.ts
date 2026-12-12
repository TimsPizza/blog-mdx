// dev:admin binds the server to loopback. Also reject requests from other sites.
export function isLocalDevAdmin(headers: Pick<Headers, "get">): boolean {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.DEV_ADMIN_BYPASS !== "1" ||
    process.env.VERCEL
  ) {
    return false;
  }

  const host = headers.get("host");
  if (!host || !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) return false;

  const source = headers.get("sec-fetch-site");
  if (source && source !== "same-origin" && source !== "none") return false;
  const origin = headers.get("origin");
  return !origin || origin === `http://${host}`;
}
