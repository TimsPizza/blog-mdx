import { CoverImage } from "@/components/posts/cover-image";
import type { Category, PostSummary } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

interface FeaturedPostCardProps {
  post: PostSummary;
  category?: Category | null;
  view: "list" | "grid";
}

export function FeaturedPostCard({
  post,
  category,
  view,
}: FeaturedPostCardProps) {
  const list = view === "list";
  const date = new Date(post.date).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

  return (
    <Link
      href={`/posts/${post.slug}`}
      className={cn(
        "group focus-visible:outline-ring flex min-w-0 gap-4 focus-visible:outline-offset-4",
        list
          ? "items-start py-5 sm:gap-8 sm:py-6"
          : "bg-card hover:border-primary/60 items-center rounded-xl border p-4 transition-[border-color]",
      )}
    >
      {list && (
        <time
          dateTime={post.date}
          className="text-muted-foreground hidden w-28 shrink-0 pt-1 text-sm tabular-nums sm:block"
        >
          {date}
        </time>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2 wrap-anywhere">
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {category && (
            <span className="text-foreground/80 font-medium">
              {category.name}
            </span>
          )}
          <time dateTime={post.date} className={list ? "sm:hidden" : undefined}>
            {date}
          </time>
          <span>{post.readingTimeMinutes} min read</span>
        </div>
        <h2
          className="text-lg leading-snug sm:text-xl font-semibold decoration-primary/60 underline-offset-4 group-hover:underline"
          dangerouslySetInnerHTML={{
            __html: post.title.rendered || "Untitled",
          }}
        />
        {post.excerpt.rendered && (
          <p
            className={cn(
              "text-muted-foreground line-clamp-2 text-sm leading-relaxed",
              list && "sm:line-clamp-1",
            )}
            dangerouslySetInnerHTML={{ __html: post.excerpt.rendered }}
          />
        )}
      </div>
      {!list && post.featured_media && (
        <CoverImage
          src={post.featured_media}
          alt=""
          frame={post.coverFrame}
          thumbnail
          className="w-1/4 shrink-0 sm:w-32"
        />
      )}
      {list && (
        <ArrowUpRight
          aria-hidden
          size={18}
          className="text-muted-foreground group-hover:text-foreground mt-1 shrink-0"
        />
      )}
    </Link>
  );
}
