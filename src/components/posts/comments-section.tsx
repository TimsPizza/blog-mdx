"use client";

import { RowsSkeleton } from "@/components/ui/skeleton";
import { useEffect, useState } from "react";
import {
  buildTree,
  CommentCard,
  CommentForm,
  type CommentActions,
  type CommentItem,
} from "./comment-thread";
import { InlineComments } from "./inline-comments";
import { useCommentPins } from "./use-comment-pins";

type CommentsSectionProps = {
  articleUid: string;
  articlePath: string;
  root: HTMLDivElement | null;
  showPins: boolean;
  enablePins: () => void;
};

export function CommentsSection({
  articleUid,
  articlePath,
  root,
  showPins,
  enablePins,
}: CommentsSectionProps) {
  const [items, setItems] = useState<CommentItem[]>([]);
  const [archivedCount, setArchivedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [votes, setVotes] = useState<Record<number, { upvotes: number; downvotes: number }>>({});
  const { groups, selection, clearSelection } = useCommentPins(root, articleUid, items);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const params = new URLSearchParams({ articleUid, articlePath });
        const res = await fetch(`/api/comments?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) throw new Error();
        const { data } = await res.json();
        if (!controller.signal.aborted) {
          if (!Array.isArray(data?.items)) throw new Error("Invalid comments");
          setItems(data.items);
          setArchivedCount(data.archivedCount ?? 0);
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [articlePath, articleUid]);

  const actions: CommentActions = {
    async post(content, target) {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleUid, articlePath, content, ...target }),
      });
      if (!res.ok || !(await res.json()).ok) throw new Error("Comment submission failed");
    },
    async vote(id, direction) {
      const res = await fetch("/api/comments/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, direction }),
      });
      if (!res.ok) throw new Error("Vote failed");
      const { data } = await res.json();
      // Voting must not tear down the selection engine and re-anchor the whole document.
      setVotes((prev) => ({ ...prev, [id]: { upvotes: data.upvotes, downvotes: data.downvotes } }));
    },
  };

  const tree = buildTree(
    items.map((item) => (votes[item.id] ? { ...item, ...votes[item.id] } : item)),
  );
  const positions = new Map(
    groups.flatMap(({ pins }) => pins.map((pin) => [pin.id, pin.range] as const)),
  );
  return (
    <>
      {root && showPins && (
        <InlineComments
          root={root}
          groups={groups}
          selection={selection}
          clearSelection={clearSelection}
          tree={tree}
          actions={actions}
          openId={openId}
          setOpenId={setOpenId}
        />
      )}
      <section data-article-comments aria-busy={loading} className="mt-12 space-y-6 border-t pt-8">
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold">Comments</h2>
          <p className="text-muted-foreground text-sm">Share your thoughts below.</p>
        </div>
        {archivedCount > 0 && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">
            {archivedCount} comments archived by timspizza
          </p>
        )}
        {error && (
          <p role="alert" className="text-destructive text-sm">
            Failed to load comments.
          </p>
        )}
        {loading && <RowsSkeleton label="Loading comments…" />}
        {!loading && !error && items.length === 0 && (
          <p className="text-muted-foreground text-sm">No comments yet.</p>
        )}
        <div className="space-y-5">
          {tree.map((item) => {
            const range = positions.get(item.id);
            return (
              <CommentCard
                key={item.id}
                item={item}
                actions={actions}
                jump={
                  range
                    ? () => {
                        enablePins();
                        clearSelection();
                        const rect = range.getBoundingClientRect();
                        window.scrollBy({
                          top: rect.top - window.innerHeight * 0.32,
                          behavior: "instant",
                        });
                        setOpenId(item.id);
                      }
                    : undefined
                }
              />
            );
          })}
        </div>
        <CommentForm submit={(content) => actions.post(content)} />
      </section>
    </>
  );
}
