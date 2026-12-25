"use client";

import { AnimatedListItem } from "@/components/animations/animated-section";
import { stripMarkdown } from "@/components/mdx/heading-utils";
import { ArticleVisitTracker } from "@/components/posts/article-visit-tracker";
import { TableOfContents } from "@/components/posts/table-of-contents";
import { Badge } from "@/components/ui/badge";
import { type Post } from "@/lib/api";
import { Calendar, Clock, MessageSquareText } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { ArticleColumn } from "./article-column";
import { CoverImage } from "./cover-image";
import { CommentsSection } from "./comments-section";
import { ReadingProgress } from "./reading-progress";

interface ArticleViewClientProps {
  post: Post;
  contentSource: string;
  author?: {
    name: string;
  } | null;
  category?: {
    name: string;
  } | null;
  media?: {
    source_url: string;
  } | null;
  children: ReactNode;
}

export function ArticleViewClient({
  post,
  contentSource,
  category,
  media,
  children,
}: ArticleViewClientProps) {
  const articleRef = useRef<HTMLDivElement | null>(null);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [showPins, setShowPins] = useState(true);
  const articlePath = post.articlePath ?? `${post.slug}.mdx`;

  // estimate reading time
  const readingTime = Math.ceil(stripMarkdown(contentSource).length / 300);

  const date = new Date(post.date).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <>
      <ArticleVisitTracker
        articleRef={articleRef}
        articleUid={post.articleUid}
        articlePath={articlePath}
      />
      <ReadingProgress articleRef={articleRef} />
      <div ref={articleRef} className="relative">
        <article className="prose lg:prose-lg xl:prose-xl 2xl:prose-2xl prose-headings:text-foreground/90 prose-p:text-foreground/80 relative mx-auto mb-12 max-w-none!">
          <ArticleColumn>
            <AnimatedListItem>
              <header className="not-prose">
                <h1
                  className="text-foreground mb-4! text-4xl wrap-anywhere font-bold tracking-tight"
                  dangerouslySetInnerHTML={{
                    __html: post.title?.rendered || "Untitled",
                  }}
                />
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  {category && (
                    <Badge variant="outline" className="rounded-full">
                      {category.name}
                    </Badge>
                  )}
                  <div className="text-muted-foreground flex items-center gap-1">
                    <Calendar className="h-4 w-4" />
                    <span>{date}</span>
                  </div>
                  <div className="text-muted-foreground flex items-center gap-1">
                    <Clock className="h-4 w-4" />
                    <span>{` ${readingTime} minute(s)`}</span>
                  </div>
                  {post.articleUid && (!root || CSS.highlights) && (
                    <button
                      type="button"
                      aria-pressed={showPins}
                      onClick={() => setShowPins(!showPins)}
                      title={
                        showPins
                          ? "Hide inline comments"
                          : "Show inline comments"
                      }
                      className="text-muted-foreground hover:text-primary aria-pressed:text-primary dark:aria-pressed:text-[#edbd9b] inline-flex cursor-pointer items-center gap-1.5 rounded-md py-1 text-sm"
                    >
                      <MessageSquareText size={15} /> Inline comments
                    </button>
                  )}
                </div>
              </header>
            </AnimatedListItem>

            {media?.source_url && (
              <AnimatedListItem>
                <CoverImage
                  src={media.source_url}
                  alt=""
                  frame={post.coverFrame}
                  priority
                />
              </AnimatedListItem>
            )}

            <AnimatedListItem>
              <div ref={setRoot} className="relative">
                <div id="article-content" className="reading-prose">
                  {children}
                </div>
              </div>
            </AnimatedListItem>

            <AnimatedListItem>
              {post.articleUid && (
                <CommentsSection
                  key={post.articleUid}
                  articleUid={post.articleUid}
                  articlePath={articlePath}
                  root={root}
                  showPins={showPins}
                  enablePins={() => setShowPins(true)}
                />
              )}
            </AnimatedListItem>
          </ArticleColumn>
        </article>

        <TableOfContents
          className="hidden md:!fixed xl:w-[calc(50vw-28rem)] 2xl:w-64"
          content={contentSource}
        />
      </div>
    </>
  );
}
