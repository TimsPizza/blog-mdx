"use client";

import { RowsSkeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowDown,
  ArrowUp,
  Bot,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe,
  Maximize2,
  Monitor,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  X,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  actionClass,
  AdminSearch,
  AdminWorkspace,
  panelClass,
  quietClass,
} from "./admin-workspace";
import { formatDuration, VisitReading } from "./visit-reading";
import { defaults, readVisitFilters, visitFilterParams, visitRequestParams } from "./visit-filters";

type AdminVisitItem = {
  id: number;
  articleUid: string;
  articlePath: string;
  ip: string | null;
  ua: string | null;
  createdAt: string;
  durationMs: number | null;
  completedAt: string | null;
};

type FilterChange = Partial<typeof defaults>;
type OnFilter = (change: FilterChange) => void;
const fields = [
  { key: "articleUid", label: "Article UID", placeholder: "Exact UID" },
  { key: "ip", label: "IP address", placeholder: "Full or partial IP" },
  { key: "ua", label: "User agent", placeholder: "Browser or device" },
  { key: "from", label: "From", placeholder: "YYYY-MM-DD or ISO" },
  { key: "to", label: "Through", placeholder: "YYYY-MM-DD or ISO" },
  { key: "limit", label: "Record limit", placeholder: "200" },
] as const;
const pageSize = 20;
const rowClass =
  "grid grid-cols-[minmax(0,1fr)_1rem] items-center gap-x-4 px-4 md:grid-cols-[9rem_minmax(0,1fr)_21%_16%_1rem] md:px-6";
const filterLink =
  "relative w-fit max-w-full cursor-pointer rounded-sm text-left decoration-dotted underline-offset-4 hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring";

function PageButtons({
  page,
  total,
  onChange,
}: {
  page: number;
  total: number;
  onChange: (page: number) => void;
}) {
  if (total <= 1) return null;
  return (
    <div className="flex gap-2">
      <Button
        variant="outline"
        className={quietClass}
        size="icon"
        aria-label="Previous page"
        disabled={page === 0}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft size={16} />
      </Button>
      <Button
        variant="outline"
        className={quietClass}
        size="icon"
        aria-label="Next page"
        disabled={page + 1 >= total}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight size={16} />
      </Button>
    </div>
  );
}

function PathRanking({ paths, onFilter }: { paths: [string, number][]; onFilter: OnFilter }) {
  const [ascending, setAscending] = useState(false);
  const [page, setPage] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const perPage = 10;
  const start = page * perPage;
  const sorted = ascending ? [...paths].sort((a, b) => a[1] - b[1]) : paths;
  const rows = sorted.slice(start, start + perPage);
  const Arrow = ascending ? ArrowUp : ArrowDown;

  function changePage(next: number) {
    setPage(next);
    listRef.current?.scrollTo({ top: 0 });
  }

  return (
    <>
      <div
        ref={listRef}
        className={cn("min-h-0 overflow-y-auto", paths.length > perPage && "h-[30rem]")}
      >
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-muted text-muted-foreground sticky top-0 z-10 text-xs">
            <tr>
              <th scope="col" className="pl-5 font-medium sm:pl-6">
                Article path
              </th>
              <th
                scope="col"
                className="w-24 pr-5 text-right font-medium sm:w-40 sm:pr-6"
                aria-sort={ascending ? "ascending" : "descending"}
              >
                <button
                  type="button"
                  className="hover:text-foreground inline-flex h-10 cursor-pointer items-center gap-1"
                  title={ascending ? "Most visits first" : "Fewest visits first"}
                  onClick={() => {
                    setAscending(!ascending);
                    changePage(0);
                  }}
                >
                  Visits <Arrow size={14} aria-hidden="true" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-border/60 divide-y">
            {rows.map(([path, count]) => (
              <tr key={path} className="hover:bg-muted/40 h-11">
                <td className="pl-5 sm:pl-6">
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      className={cn(filterLink, "block truncate py-2")}
                      title={`Filter by path: ${path}`}
                      onClick={() => onFilter({ articlePath: path, exactPath: true })}
                    >
                      {path}
                    </button>
                  </Dialog.Close>
                </td>
                <td className="pr-5 text-right font-medium tabular-nums sm:pr-6">
                  <div className="flex items-center justify-end gap-3">
                    <span className="bg-muted hidden h-1.5 flex-1 rounded-sm sm:block">
                      <span
                        className="bg-primary block h-full rounded-sm [.dark_&]:bg-[#e5b48c]"
                        style={{ width: `${(100 * count) / paths[0][1]}%` }}
                      />
                    </span>
                    <span className="w-8">{count}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {paths.length > perPage && (
        <div className="border-border flex shrink-0 items-center justify-between border-t px-5 py-3 sm:px-6">
          <span className="text-muted-foreground text-xs tabular-nums" role="status">
            {start + 1}–{start + rows.length} of {paths.length} paths
          </span>
          <PageButtons page={page} total={Math.ceil(paths.length / perPage)} onChange={changePage} />
        </div>
      )}
    </>
  );
}

function VisitOverview({ items, onFilter }: { items: AdminVisitItem[]; onFilter: OnFilter }) {
  const counts = new Map<string, number>();
  for (const { articlePath } of items) {
    counts.set(articlePath, (counts.get(articlePath) ?? 0) + 1);
  }
  const paths = [...counts].sort((a, b) => b[1] - a[1]);
  const uniqueIps = new Set(items.map((item) => item.ip).filter(Boolean));
  const metrics = [
    { label: "Visits", value: items.length },
    { label: "Unique IPs", value: uniqueIps.size },
    { label: "Articles", value: new Set(items.map((item) => item.articleUid)).size },
  ];

  return (
    <section className={cn(panelClass, "grid md:grid-cols-[45%_1fr]")} aria-label="Visit summary">
      <div className="bg-primary/[0.055] flex flex-col justify-center gap-4 p-5 sm:p-7">
        <h2 className="text-muted-foreground font-sans text-xs font-semibold tracking-widest uppercase">
          In these results
        </h2>
        <dl className="grid grid-cols-3 gap-2">
          {metrics.map(({ label, value }) => (
            <div key={label} className="flex flex-col-reverse gap-1.5">
              <dt className="text-muted-foreground text-sm">{label}</dt>
              <dd className="font-serif text-4xl tracking-tight tabular-nums sm:text-[42px]">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="border-border/70 flex min-w-0 flex-col justify-center gap-3 border-t p-5 sm:px-7 md:border-t-0 md:border-l">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-muted-foreground font-sans text-xs font-semibold tracking-widest uppercase">
            Most visited paths
          </h2>
          <Dialog.Root>
            <Dialog.Trigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className={cn(quietClass, "-my-1.5 -mr-2 px-2 text-xs")}
              >
                View all <Maximize2 size={13} />
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
              <Dialog.Content className="bg-background border-border fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border shadow-xl">
                <div className="flex shrink-0 items-start justify-between gap-3 p-5 sm:px-6">
                  <div>
                    <Dialog.Title className="font-serif text-2xl tracking-tight">
                      Most visited paths
                    </Dialog.Title>
                    <Dialog.Description className="text-muted-foreground mt-1 text-sm">
                      Based on {items.length} loaded {items.length === 1 ? "visit" : "visits"}.
                    </Dialog.Description>
                  </div>
                  <Dialog.Close asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn(quietClass, "-mr-2 shrink-0")}
                      aria-label="Close"
                    >
                      <X size={18} />
                    </Button>
                  </Dialog.Close>
                </div>
                <PathRanking key={paths.length} paths={paths} onFilter={onFilter} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
        <ol className="space-y-2.5">
          {paths.slice(0, 3).map(([path, count]) => (
            <li
              key={path}
              className="grid grid-cols-[minmax(0,1fr)_28%_2rem] items-center gap-3 text-[13px]"
            >
              <button
                type="button"
                className={cn(filterLink, "truncate")}
                title={`Filter by path: ${path}`}
                onClick={() => onFilter({ articlePath: path, exactPath: true })}
              >
                {path.replace(/\.mdx?$/i, "")}
              </button>
              <span className="bg-muted h-2 rounded-sm">
                <span
                  className="bg-primary block h-full rounded-sm [.dark_&]:bg-[#e5b48c]"
                  style={{ width: `${(100 * count) / paths[0][1]}%` }}
                />
              </span>
              <span className="text-right font-medium tabular-nums">{count}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function BrowserLabel({ ua }: { ua: string | null }) {
  if (!ua) return <span>—</span>;
  const robot = /bot|crawler|spider|slurp/i.test(ua);
  const mobile = /mobile|android|ipad/i.test(ua);
  const browser = [
    [/Edg(?:e|A|iOS)?\//, "Edge"],
    [/OPR\//, "Opera"],
    [/Firefox|FxiOS/, "Firefox"],
    [/Chrome|CriOS/, "Chrome"],
    [/Safari/, "Safari"],
  ] as const;
  const match = browser.find(([pattern]) => pattern.test(ua));
  const Icon = robot ? Bot : mobile ? Smartphone : match ? Monitor : Globe;
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Icon className="size-4 shrink-0" />
      <span className="truncate">{robot ? "Bot" : (match?.[1] ?? "Other")}</span>
    </span>
  );
}

function VisitRow({ item, onFilter }: { item: AdminVisitItem; onFilter: OnFilter }) {
  const [open, setOpen] = useState(false);
  const date = new Date(item.createdAt);
  const day = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
  const dateText = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const timeText = date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const details = [
    [
      "Reached comments",
      item.completedAt ? new Date(item.completedAt).toLocaleString() : "Not recorded",
    ],
    ["Article path", item.articlePath],
    ["Article UID", item.articleUid],
    ["IP address", item.ip],
    ["User agent", item.ua],
  ];

  return (
    <div>
      <div
        className={cn(
          rowClass,
          "hover:bg-muted/30 relative gap-y-2 py-4 text-sm",
          open && "bg-muted/40",
        )}
      >
        <button
          type="button"
          className="focus-visible:ring-ring absolute inset-0 cursor-pointer focus-visible:ring-2 focus-visible:ring-inset"
          aria-label={`Visit details for ${item.articlePath} at ${timeText}`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        />
        <button
          type="button"
          title={`Filter by date: ${day}`}
          className={cn(filterLink, "row-start-2 text-xs tabular-nums md:row-start-auto")}
          onClick={() => onFilter({ from: day, to: day })}
        >
          <time dateTime={item.createdAt} className="flex flex-wrap gap-x-2 md:flex-col md:gap-y-1">
            <span className="md:text-[13px]">{dateText}</span>
            <span className="text-muted-foreground">{timeText}</span>
          </time>
        </button>
        <button
          type="button"
          className={cn(
            filterLink,
            "col-start-1 row-start-1 truncate font-medium md:col-start-auto md:row-start-auto",
          )}
          title={`Filter by path: ${item.articlePath}`}
          onClick={() => onFilter({ articlePath: item.articlePath, exactPath: true })}
        >
          <span className="block truncate">{item.articlePath}</span>
          {(item.durationMs != null || item.completedAt) && (
            <span className="text-muted-foreground flex flex-wrap items-center gap-2 pt-1 text-xs font-normal tabular-nums">
              {item.durationMs != null && <span>{formatDuration(item.durationMs)} active</span>}
              {item.completedAt && (
                <span className="rounded bg-emerald-600/10 px-1.5 py-0.5 font-medium text-emerald-800 dark:text-emerald-300">
                  Completed
                </span>
              )}
            </span>
          )}
        </button>
        <button
          type="button"
          disabled={!item.ip}
          title={item.ip ? `Filter by IP: ${item.ip}` : undefined}
          className={cn(
            filterLink,
            "text-muted-foreground col-start-1 row-start-3 truncate font-mono text-xs disabled:pointer-events-none md:col-start-auto md:row-start-auto",
          )}
          onClick={() => item.ip && onFilter({ ip: item.ip, exactIp: true })}
        >
          {item.ip ?? "—"}
        </button>
        <span className="text-muted-foreground pointer-events-none hidden text-[13px] md:flex">
          <BrowserLabel ua={item.ua} />
        </span>
        <ChevronDown
          size={16}
          className={cn(
            "text-muted-foreground pointer-events-none col-start-2 row-span-3 row-start-1 transition-transform md:col-auto md:row-auto",
            open && "rotate-180",
          )}
        />
      </div>
      {open && (
        <div className="bg-muted/25 space-y-4 px-4 py-5 text-xs sm:px-6">
          {item.durationMs != null ? (
            <VisitReading id={item.id} />
          ) : (
            <p className="text-muted-foreground">No reading samples recorded.</p>
          )}
          <dl className="grid gap-3 sm:grid-cols-[8rem_1fr]">
            {details.map(([label, value]) => (
              <div key={label} className="grid gap-1 sm:contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-mono leading-relaxed break-all select-text">{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

function activeFilters(filters: typeof defaults) {
  const { articlePath, exactPath, ip, exactIp, from, to, articleUid, ua, limit } = filters;
  const chips: { label: string; value: string; clear: FilterChange }[] = [
    {
      label: exactPath ? "Path" : "Path contains",
      value: articlePath,
      clear: { articlePath: "", exactPath: false },
    },
    {
      label: exactIp ? "IP" : "IP contains",
      value: ip,
      clear: { ip: "", exactIp: false },
    },
    {
      label: from && to ? "Date" : from ? "From" : "Through",
      value: from && to && from !== to ? `${from} – ${to}` : from || to,
      clear: { from: "", to: "" },
    },
    { label: "UID", value: articleUid, clear: { articleUid: "" } },
    { label: "User agent", value: ua, clear: { ua: "" } },
    {
      label: "Limit",
      value: limit === defaults.limit ? "" : limit,
      clear: { limit: defaults.limit },
    },
  ];
  return chips.filter(({ value }) => value.trim());
}

export function VisitsAdmin() {
  const searchParams = useSearchParams();
  const [applied, setApplied] = useState(() => readVisitFilters(searchParams));
  const [filters, setFilters] = useState(applied);
  const [expanded, setExpanded] = useState(false);
  const [items, setItems] = useState<AdminVisitItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const logRef = useRef<HTMLElement>(null);

  useEffect(() => {
    function restoreFilters() {
      const next = readVisitFilters(new URLSearchParams(window.location.search));
      setFilters(next);
      load(next);
    }
    window.addEventListener("popstate", restoreFilters);
    return () => window.removeEventListener("popstate", restoreFilters);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function loadVisits() {
      try {
        const params = visitRequestParams(applied);
        const response = await fetch(`/api/admin/visits?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok || !Array.isArray(payload.data?.items)) {
          setError(payload.error?.message || "Could not load visits.");
          return;
        }
        setItems(payload.data.items);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof RangeError
              ? "Enter a valid date or ISO timestamp."
              : "Could not load visits.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadVisits();
    return () => controller.abort();
  }, [applied]);

  function load(next: typeof defaults) {
    setLoading(true);
    setError("");
    setPage(0);
    setApplied({ ...next });
  }

  function applyFilters(next: typeof defaults) {
    const params = visitFilterParams(next);
    if (params.toString() !== visitFilterParams(applied).toString()) {
      const url = new URL(window.location.href);
      for (const key of Object.keys(defaults)) url.searchParams.delete(key);
      params.forEach((value, key) => url.searchParams.set(key, value));
      window.history.pushState(null, "", url);
    }
    load(readVisitFilters(params));
  }

  function applyChange(change: FilterChange) {
    setFilters({ ...filters, ...change });
    applyFilters({ ...applied, ...change });
    if (logRef.current && logRef.current.getBoundingClientRect().top < 0) {
      logRef.current.scrollIntoView({ block: "start" });
    }
  }

  function changePage(next: number) {
    setPage(next);
    logRef.current?.focus({ preventScroll: true });
    logRef.current?.scrollIntoView({ block: "start" });
  }

  const chips = activeFilters(applied);
  const canReset = Boolean(
    chips.length || filters.articlePath || fields.some(({ key }) => filters[key] !== defaults[key]),
  );
  const start = page * pageSize;
  const rows = items.slice(start, start + pageSize);
  const ready = !loading && !error;

  return (
    <AdminWorkspace
      title="Visits"
      action={
        <Button className={actionClass} disabled={loading} onClick={() => load(applied)}>
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
        </Button>
      }
    >
      {!error && items.length > 0 && <VisitOverview items={items} onFilter={applyChange} />}
      <section
        ref={logRef}
        tabIndex={-1}
        className={cn(panelClass, "scroll-mt-24 outline-none")}
        aria-label="Visit log"
      >
        <form
          className="flex flex-col gap-4 p-4 sm:px-6"
          onSubmit={(event) => {
            event.preventDefault();
            applyFilters(filters);
          }}
        >
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="grow basis-full sm:max-w-md sm:basis-0">
              <AdminSearch
                label="Filter by article path"
                value={filters.articlePath}
                onChange={(articlePath) =>
                  setFilters({ ...filters, articlePath, exactPath: false })
                }
              />
            </div>
            <Button
              type="button"
              variant="outline"
              className={cn(quietClass, "sm:ml-auto")}
              aria-expanded={expanded}
              aria-controls="visit-filters"
              onClick={(event) => {
                if (!expanded || event.currentTarget.form?.reportValidity()) setExpanded(!expanded);
              }}
            >
              <SlidersHorizontal size={15} /> Filters {chips.length > 0 && `(${chips.length})`}
            </Button>
            <Button type="submit" className={actionClass} disabled={loading}>
              Apply
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="text-muted-foreground hover:bg-muted hover:text-foreground ml-auto sm:ml-0"
              disabled={loading || !canReset}
              onClick={() => {
                setFilters(defaults);
                applyFilters(defaults);
              }}
            >
              Reset
            </Button>
          </div>
          <div id="visit-filters" hidden={!expanded}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {fields.map(({ key, label, placeholder }) => (
                <label key={key} className="flex min-w-0 flex-col gap-1.5 text-xs font-medium">
                  <span>{label}</span>
                  <Input
                    type={key === "limit" ? "number" : "text"}
                    min={1}
                    max={500}
                    className="border-border rounded-lg bg-transparent"
                    placeholder={placeholder}
                    value={filters[key]}
                    onChange={(event) =>
                      setFilters({
                        ...filters,
                        [key]: event.target.value,
                        exactIp: key === "ip" ? false : filters.exactIp,
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </div>
          {chips.length > 0 && (
            <div role="group" aria-label="Active filters" className="flex flex-wrap gap-2">
              {chips.map(({ label, value, clear }) => (
                <button
                  key={label}
                  type="button"
                  aria-label={`Remove ${label} filter: ${value}`}
                  title={`${label}: ${value}`}
                  onClick={() => applyChange(clear)}
                  className="bg-primary/10 hover:bg-primary/15 focus-visible:ring-ring inline-flex min-h-8 max-w-full cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs focus-visible:ring-2"
                >
                  <span className="text-muted-foreground shrink-0">{label}</span>
                  <span className="truncate font-medium">{value}</span>
                  <X className="size-3.5 shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </form>

        {loading && <RowsSkeleton label="Loading visits…" />}
        {error && (
          <p
            role="alert"
            className="px-6 py-10 text-center text-sm text-red-700 [.dark_&]:text-red-300"
          >
            {error}
          </p>
        )}
        {ready && !items.length && (
          <p role="status" className="text-muted-foreground py-14 text-center text-sm">
            No visits found.
          </p>
        )}
        {ready && items.length > 0 && (
          <>
            <div
              className={cn(
                rowClass,
                "bg-muted/45 text-muted-foreground border-border/70 hidden border-y py-3 text-xs font-medium md:grid",
              )}
            >
              <span>Local time</span>
              <span>Article path</span>
              <span>IP address</span>
              <span>Browser</span>
            </div>
            <div className="divide-border/60 border-border/60 divide-y border-t md:border-0">
              {rows.map((item) => (
                <VisitRow key={item.id} item={item} onFilter={applyChange} />
              ))}
            </div>
            <div className="border-border/70 text-muted-foreground flex items-center justify-between border-t px-4 py-3 text-xs tabular-nums sm:px-6">
              <span>
                {start + 1}–{start + rows.length} of {items.length} visits loaded
              </span>
              <PageButtons
                page={page}
                total={Math.ceil(items.length / pageSize)}
                onChange={changePage}
              />
            </div>
          </>
        )}
      </section>
    </AdminWorkspace>
  );
}
