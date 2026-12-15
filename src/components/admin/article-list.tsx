"use client";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Folder,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  actionClass,
  AdminSearch,
  AdminWorkspace,
  panelClass,
  quietClass,
} from "./admin-workspace";
import { type ArticleBatchOp, runArticleBatch } from "./article-batch";

export type ArticleListItem = {
  path: string;
  title: string;
  date: string;
  tags?: string[];
  categories?: string[];
  status?: string;
};

const tabs = [
  { value: "", label: "All" },
  { value: "published", label: "Published" },
  { value: "draft", label: "Drafts" },
  { value: "archived", label: "Archived" },
];

const batchLabels = { archive: "Archiving", unarchive: "Restoring", delete: "Deleting" };

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const rowClass =
  "grid grid-cols-[1rem_minmax(0,1fr)_2rem] items-center gap-x-3 px-4 md:grid-cols-[1rem_minmax(0,1fr)_15%_7rem_7rem_2rem] md:gap-x-4 md:px-6";

function ArticleStatus({ status = "draft" }: { status?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium capitalize",
        status === "published"
          ? "bg-emerald-600/10 text-emerald-800 [.dark_&]:text-emerald-300"
          : status === "archived"
            ? "bg-muted text-muted-foreground"
            : "bg-amber-500/15 text-amber-900 [.dark_&]:text-amber-300",
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

export default function ArticleAdminClient({
  initialItems: articles,
  loadFailed,
}: {
  initialItems: ArticleListItem[];
  loadFailed: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(new Set<string>());
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [newestFirst, setNewestFirst] = useState(true);
  const [refreshing, startTransition] = useTransition();
  const [progress, setProgress] = useState("");
  const batch = useRef<AbortController | null>(null);
  const pending = refreshing || Boolean(progress);
  const [error, setError] = useState("");

  useEffect(() => () => batch.current?.abort(), []);

  const categories = [...new Set(articles.flatMap((item) => item.categories ?? []))].sort();
  if (category && !categories.includes(category)) categories.push(category);
  const query = filter.trim().toLowerCase();
  const matches = articles.filter(
    (item) =>
      (!category || item.categories?.includes(category)) &&
      [item.path, item.title, ...(item.tags ?? [])].some((text) =>
        text.toLowerCase().includes(query),
      ),
  );
  const visible = matches
    .filter((item) => !status || (item.status ?? "draft") === status)
    .sort((a, b) => (newestFirst ? -1 : 1) * a.date.localeCompare(b.date));
  const checked = visible.filter((item) => selected.has(item.path));
  const allSelected = visible.length > 0 && checked.length === visible.length;
  const archived = checked.filter((item) => item.status === "archived");
  const active = checked.filter((item) => item.status !== "archived");

  function clearSelection() {
    setSelected(new Set());
  }

  function toggleSelect(path: string) {
    const next = new Set(selected);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    setSelected(next);
  }

  async function runBulk(op: ArticleBatchOp, targets: ArticleListItem[]) {
    if (!targets.length || pending || batch.current) return;
    if (
      op === "delete" &&
      !window.confirm(
        `Permanently delete ${targets.length} selected article(s)? This cannot be undone.`,
      )
    ) {
      return;
    }

    setError("");
    const controller = new AbortController();
    batch.current = controller;
    const failed = await runArticleBatch(op, targets, controller.signal, (position) => {
      setProgress(`${batchLabels[op]} ${position} of ${targets.length}. Keep this page open.`);
    });
    if (controller.signal.aborted) return;
    batch.current = null;
    setProgress("");
    setSelected(failed);
    if (failed.size) {
      setError(
        `Could not confirm updates for ${failed.size} of ${targets.length} articles. Check the list before retrying.`,
      );
    }
    startTransition(() => router.refresh());
  }

  return (
    <AdminWorkspace
      title="Articles"
      action={
        <Button asChild className={actionClass}>
          <Link href="/admin/article/new">
            <Plus size={17} />
            New draft
          </Link>
        </Button>
      }
    >
      <fieldset disabled={pending} className={cn(panelClass, "min-w-0")}>
        <div className="border-border/70 flex items-center justify-between gap-2 border-b px-4 sm:px-6">
          <div
            className="grid w-full grid-cols-4 gap-2 sm:flex sm:w-auto sm:gap-7"
            role="group"
            aria-label="Filter by status"
          >
            {tabs.map((tab) => {
              const count = tab.value
                ? matches.filter((item) => (item.status ?? "draft") === tab.value).length
                : matches.length;
              return (
                <button
                  key={tab.label}
                  aria-pressed={status === tab.value}
                  className={cn(
                    "flex h-16 cursor-pointer flex-col-reverse items-center justify-center gap-0.5 border-b-2 text-xs font-medium focus-visible:outline-offset-[-3px] sm:h-14 sm:flex-row sm:gap-1.5 sm:text-sm",
                    status === tab.value
                      ? "border-primary text-foreground"
                      : "text-muted-foreground hover:text-foreground border-transparent",
                  )}
                  onClick={() => {
                    setStatus(tab.value);
                    clearSelection();
                  }}
                >
                  {tab.label}
                  <span
                    className={cn(
                      "rounded-md text-base tabular-nums sm:px-1.5 sm:py-0.5 sm:text-xs",
                      status === tab.value ? "sm:bg-primary/15" : "sm:bg-muted/70",
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Refresh articles"
            title="Refresh articles"
            disabled={pending}
            onClick={() => {
              setError("");
              startTransition(() => router.refresh());
            }}
            className="text-muted-foreground hover:bg-muted hover:text-foreground hidden sm:inline-flex"
          >
            <RefreshCw size={16} className={pending ? "animate-spin" : ""} />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3 p-4 sm:px-6">
          <div className="grow basis-full sm:max-w-md sm:basis-0">
            <AdminSearch
              label="Search title, path or tag"
              value={filter}
              onChange={(value) => {
                setFilter(value);
                clearSelection();
              }}
            />
          </div>
          <div className="relative min-w-0 flex-1 sm:ml-auto sm:max-w-52">
            <Folder
              size={16}
              className="text-muted-foreground pointer-events-none absolute top-3 left-3 max-sm:hidden"
            />
            <select
              aria-label="Category"
              className="border-border focus-visible:outline-ring h-10 w-full cursor-pointer appearance-none truncate rounded-lg border bg-transparent pr-8 pl-3 text-sm sm:pl-9"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                clearSelection();
              }}
            >
              <option value="">All categories</option>
              {categories.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <ChevronDown size={15} className="pointer-events-none absolute top-3 right-3" />
          </div>
          <Button
            variant="outline"
            className={cn(quietClass, "max-sm:px-3")}
            onClick={() => setNewestFirst(!newestFirst)}
          >
            {newestFirst ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
            <span>
              {newestFirst ? "Newest" : "Oldest"}
              <span className="max-sm:sr-only"> first</span>
            </span>
          </Button>
        </div>

        {error && (
          <p role="alert" className="px-4 pb-4 text-sm text-red-700 sm:px-6 [.dark_&]:text-red-300">
            {error}
          </p>
        )}
        {checked.length > 0 && (
          <div className="bg-primary/10 flex flex-wrap items-center gap-2 px-4 py-2 text-sm sm:px-6">
            <span className="mr-auto font-medium max-sm:basis-full" aria-live="polite">
              {progress || `${checked.length} selected`}
            </span>
            {active.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                className={quietClass}
                disabled={pending}
                onClick={() => runBulk("archive", active)}
              >
                <Archive size={15} /> Archive {archived.length > 0 && `(${active.length})`}
              </Button>
            )}
            {archived.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                className={quietClass}
                disabled={pending}
                onClick={() => runBulk("unarchive", archived)}
              >
                <ArchiveRestore size={15} /> Restore {active.length > 0 && `(${archived.length})`}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="gap-2 text-red-700 hover:bg-red-600/10 hover:text-red-700 [.dark_&]:text-red-300 [.dark_&]:hover:text-red-200"
              disabled={pending}
              onClick={() => runBulk("delete", checked)}
            >
              <Trash2 size={15} />
              Delete
            </Button>
            <Button
              size="icon"
              variant="ghost"
              disabled={pending}
              onClick={clearSelection}
              aria-label="Clear selection"
            >
              <X size={16} />
            </Button>
          </div>
        )}
        <div
          className={cn(
            rowClass,
            "bg-muted/45 text-muted-foreground border-border/70 border-y py-3 text-xs font-medium",
          )}
        >
          <Checkbox
            aria-label="Select all visible articles"
            className="accent-primary cursor-pointer"
            disabled={!visible.length || pending}
            checked={allSelected}
            ref={(node) => {
              if (node) node.indeterminate = checked.length > 0 && !allSelected;
            }}
            onChange={() =>
              setSelected(allSelected ? new Set() : new Set(visible.map((item) => item.path)))
            }
          />
          <span>Article</span>
          <span className="hidden md:block">Category</span>
          <span className="hidden md:block">Status</span>
          <span className="hidden md:block">Created</span>
          <span className="text-center">Edit</span>
        </div>

        <ul className="divide-border/60 divide-y" aria-busy={pending}>
          {visible.map((item) => {
            const editUrl = `/admin/article/edit/${item.path.split("/").map(encodeURIComponent).join("/")}`;
            const date = dateFormat.format(new Date(item.date));
            return (
              <li
                key={item.path}
                className={cn(
                  rowClass,
                  "hover:bg-muted/30 py-4 text-sm transition-colors",
                  selected.has(item.path) && "bg-primary/5",
                )}
              >
                <Checkbox
                  className="accent-primary cursor-pointer"
                  checked={selected.has(item.path)}
                  disabled={pending}
                  onChange={() => toggleSelect(item.path)}
                  aria-label={`Select ${item.title}`}
                />
                <div className="min-w-0">
                  <Link
                    prefetch={false}
                    href={editUrl}
                    className="hover:text-primary font-semibold break-words hover:underline"
                  >
                    {item.title || "Untitled article"}
                  </Link>
                  <p className="text-muted-foreground mt-1 truncate text-xs" title={item.path}>
                    /{item.path}
                  </p>
                  {!!item.tags?.length && (
                    <p className="text-muted-foreground mt-1 text-xs break-words">
                      {item.tags.map((tag) => `#${tag}`).join("  ")}
                    </p>
                  )}
                  <div className="text-muted-foreground mt-2 flex flex-wrap items-center gap-2 text-xs md:hidden">
                    <ArticleStatus status={item.status} />
                    {date}
                  </div>
                </div>
                <span
                  className="text-muted-foreground hidden truncate md:block"
                  title={item.categories?.join(", ")}
                >
                  {item.categories?.join(", ") || "—"}
                </span>
                <div className="hidden md:block">
                  <ArticleStatus status={item.status} />
                </div>
                <time
                  dateTime={item.date}
                  className="text-muted-foreground hidden text-[13px] tabular-nums md:block"
                >
                  {date}
                </time>
                <Link
                  prefetch={false}
                  href={editUrl}
                  aria-label={`Edit ${item.title}`}
                  className="text-muted-foreground hover:bg-muted hover:text-foreground grid size-8 place-items-center rounded-md"
                >
                  <Pencil size={15} />
                </Link>
              </li>
            );
          })}
        </ul>
        {!visible.length && (
          <div className="text-muted-foreground space-y-2 px-4 py-14 text-center text-sm">
            <p>{loadFailed ? "Could not load articles." : "No articles found."}</p>
            {loadFailed ? (
              <Button
                variant="link"
                disabled={pending}
                onClick={() => startTransition(() => router.refresh())}
              >
                Try again
              </Button>
            ) : (
              (status || category || filter) && (
                <Button
                  variant="link"
                  onClick={() => {
                    setStatus("");
                    setCategory("");
                    setFilter("");
                    clearSelection();
                  }}
                >
                  Clear filters
                </Button>
              )
            )}
          </div>
        )}
      </fieldset>
    </AdminWorkspace>
  );
}
