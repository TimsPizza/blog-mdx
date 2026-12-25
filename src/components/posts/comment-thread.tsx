"use client";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { CommentAnchor } from "@/lib/comment-anchor";
import { ArrowUpRight, MessageSquare, ThumbsDown, ThumbsUp, User } from "lucide-react";
import { useState } from "react";

export type CommentItem = {
  id: number;
  authorName: string | null;
  content: string;
  createdAt: string;
  parentId: number | null;
  upvotes: number;
  downvotes: number;
  anchor: CommentAnchor | null;
};
export type CommentNode = CommentItem & { replies: CommentNode[] };
export type CommentActions = {
  post: (
    content: string,
    target?: { parentId: number } | { anchor: CommentAnchor },
  ) => Promise<void>;
  vote: (id: number, direction: "up" | "down") => Promise<void>;
};

export function buildTree(items: CommentItem[]): CommentNode[] {
  const nodes = items.map((item) => ({ ...item, replies: [] as CommentNode[] }));
  const map = new Map(nodes.map((node) => [node.id, node]));
  const roots: CommentNode[] = [];
  for (const node of nodes) {
    const parent = node.parentId && map.get(node.parentId);
    if (parent) parent.replies.push(node);
    else roots.push(node);
  }
  return roots;
}

export function CommentForm({
  submit,
  cancel,
  reply,
  inline,
}: {
  submit: (content: string) => Promise<void>;
  cancel?: () => void;
  reply?: boolean;
  inline?: boolean;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(false);
  const kind = reply ? "reply" : "comment";
  const placeholder = reply ? "What are your thoughts?" : "Write a comment...";
  if (sent && (reply || inline)) {
    return (
      <p role="status" className="text-primary text-sm">
        Thanks! Your {kind} is pending approval.
      </p>
    );
  }
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy || !value.trim()) return;
        setBusy(true);
        setError(false);
        try {
          await submit(value.trim());
          setSent(true);
          setValue("");
        } catch {
          setError(true);
        } finally {
          setBusy(false);
        }
      }}
    >
      <Textarea
        aria-label={placeholder}
        autoFocus={reply || inline}
        placeholder={placeholder}
        value={value}
        required
        disabled={busy}
        className="text-base md:text-sm"
        onChange={(event) => {
          setValue(event.target.value);
          setSent(false);
        }}
      />
      {sent && (
        <p role="status" className="text-primary text-sm">
          Thanks! Your comment is pending approval.
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          Failed to submit {kind}. Please try again.
        </p>
      )}
      <div className="flex justify-end gap-2">
        {cancel && (
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={cancel}>
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          size={reply || inline ? "sm" : "default"}
          disabled={busy || !value.trim()}
        >
          {busy ? "Submitting..." : reply ? "Reply" : "Post comment"}
        </Button>
      </div>
    </form>
  );
}

export function CommentCard({
  item,
  actions,
  jump,
  compact = false,
  depth = 0,
}: {
  item: CommentNode;
  actions: CommentActions;
  jump?: () => void;
  compact?: boolean;
  depth?: number;
}) {
  const [reply, setReply] = useState(false);
  const [error, setError] = useState(false);
  return (
    <div className="flex w-full gap-3 text-sm">
      {!compact && (
        <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full border">
          <User size={16} />
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
          <span className="text-foreground font-medium">{item.authorName || "Anonymous"}</span>
          <time dateTime={item.createdAt}>
            {new Date(item.createdAt).toLocaleString("en-US", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </time>
        </div>
        {item.anchor && !compact && (
          <blockquote className="bg-muted/60 border-primary/60 rounded-r-lg border-l-2 px-3 py-2 wrap-anywhere">
            <p className="line-clamp-3">{item.anchor.quote}</p>
            {jump ? (
              <button
                type="button"
                className="text-primary mt-1 inline-flex cursor-pointer items-center gap-1 text-xs hover:underline"
                onClick={jump}
              >
                View in article <ArrowUpRight size={13} />
              </button>
            ) : (
              <span className="text-muted-foreground text-xs">Original passage unavailable</span>
            )}
          </blockquote>
        )}
        <p className="leading-relaxed wrap-anywhere whitespace-pre-wrap">{item.content}</p>
        <div className="text-muted-foreground -ml-2 flex flex-wrap items-center gap-1">
          {(["up", "down"] as const).map((direction) => {
            const Icon = direction === "up" ? ThumbsUp : ThumbsDown;
            return (
              <Button
                key={direction}
                variant="ghost"
                size="sm"
                className="h-8 gap-1.5 px-2 text-xs"
                aria-label={direction === "up" ? "Upvote" : "Downvote"}
                onClick={async () => {
                  setError(false);
                  try {
                    await actions.vote(item.id, direction);
                  } catch {
                    setError(true);
                  }
                }}
              >
                <Icon size={14} />
                {direction === "up" ? item.upvotes : item.downvotes}
              </Button>
            );
          })}
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 px-2 text-xs"
            aria-expanded={reply}
            onClick={() => setReply(!reply)}
          >
            <MessageSquare size={14} /> Reply
          </Button>
        </div>
        {error && <p role="alert">Could not submit vote.</p>}
        {reply && (
          <CommentForm
            reply
            cancel={() => setReply(false)}
            submit={(value) => actions.post(value, { parentId: item.id })}
          />
        )}
        {!!item.replies.length && (
          <div className={depth < 2 ? "space-y-3 border-l pl-3" : "space-y-3"}>
            {item.replies.map((child) => (
              <CommentCard
                key={child.id}
                item={child}
                actions={actions}
                compact={compact || depth >= 1}
                depth={depth + 1}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
