export const defaults = {
  articlePath: "",
  exactPath: false,
  articleUid: "",
  ip: "",
  exactIp: false,
  ua: "",
  from: "",
  to: "",
  limit: "200",
};

export function readVisitFilters(params: Pick<URLSearchParams, "get">) {
  const text = (key: string) => params.get(key)?.trim() ?? "";
  const articlePath = text("articlePath");
  const ip = text("ip");
  const limit = Number(text("limit"));
  return {
    articlePath,
    exactPath: !!articlePath && params.get("exactPath") === "1",
    articleUid: text("articleUid"),
    ip,
    exactIp: !!ip && params.get("exactIp") === "1",
    ua: text("ua"),
    from: text("from"),
    to: text("to"),
    limit: Number.isInteger(limit) && limit > 0 ? String(Math.min(limit, 500)) : defaults.limit,
  };
}

export function visitFilterParams(filters: typeof defaults) {
  const params = new URLSearchParams();
  for (const [key, raw] of Object.entries(filters)) {
    const value = typeof raw === "boolean" ? (raw ? "1" : "") : raw.trim();
    if (value && !(key === "limit" && value === defaults.limit)) params.set(key, value);
  }
  return params;
}

// Keep calendar dates in the address bar. Only the API needs UTC bounds.
export function visitRequestParams(filters: typeof defaults) {
  const params = visitFilterParams(filters);
  params.set("limit", filters.limit || defaults.limit);
  for (const key of ["from", "to"]) {
    const value = params.get(key);
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const time = key === "from" ? "00:00:00" : "23:59:59.999";
      params.set(key, new Date(`${value}T${time}`).toISOString());
    }
  }
  return params;
}
