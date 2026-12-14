"use client";
import { FeaturedPostCard } from "@/components/home/featured-post-card";
import { Pagination } from "@/components/ui/pagination";
import { type Category, type PostSummary } from "@/lib/api";
import { LayoutGrid, List } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

const VIEW_KEY = "article-view";

function subscribeView(notify: () => void) {
  window.addEventListener("storage", notify);
  return () => window.removeEventListener("storage", notify);
}

function readView() {
  try {
    return localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "list";
  } catch {
    return "list";
  }
}

interface PostsGridProps {
  resultCount: number;
  posts: PostSummary[];
  currentPage: number;
  totalPages: number;
  categories?: Category[];
  getPageHref: (page: number) => string;
  onPageChange: (page: number) => void;
}

export function PostsGrid({
  resultCount,
  posts,
  currentPage,
  totalPages,
  categories = [],
  getPageHref,
  onPageChange,
}: PostsGridProps) {
  const savedView = useSyncExternalStore(
    subscribeView,
    readView,
    () => "list" as const,
  );
  const [selection, setSelection] = useState<"list" | "grid">();
  const view = selection ?? savedView;
  const categoryMap = new Map(categories.map((item) => [item.id, item]));
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm" aria-live="polite">
          {resultCount} {resultCount === 1 ? "article" : "articles"}
        </p>
        <div
          role="group"
          aria-label="Article layout"
          className="flex gap-1 rounded-lg border p-1"
        >
          {(["list", "grid"] as const).map((mode) => {
            const Icon = mode === "list" ? List : LayoutGrid;
            const label = mode === "list" ? "List" : "Cards";
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={view === mode}
                aria-label={label}
                title={label}
                onClick={() => {
                  setSelection(mode);
                  try {
                    localStorage.setItem(VIEW_KEY, mode);
                  } catch {
                    // Keep the selection for this page.
                  }
                }}
                className="text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm"
              >
                <Icon size={16} />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>
      </div>
      {!resultCount && (
        <p className="text-muted-foreground border-t py-12 text-center">
          No articles found.
        </p>
      )}
      <div
        className={
          view === "list" ? "divide-y border-y" : "grid gap-4 lg:grid-cols-2"
        }
      >
        {posts.map((post) => {
          const categoryId = post.categories?.[0];
          const category =
            typeof categoryId === "number"
              ? (categoryMap.get(categoryId) ?? null)
              : null;
          return (
            <FeaturedPostCard
              key={post.id}
              post={post}
              view={view}
              category={category}
            />
          );
        })}
      </div>

      {totalPages > 1 && (
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          getPageHref={getPageHref}
          onPageChange={onPageChange}
        />
      )}
    </div>
  );
}
