import { parseAnchor, type CommentAnchor } from "@/lib/comment-anchor";
import { annotate, type Annotation } from "penciled/headless";
import { useEffect, useState } from "react";
import { clusterPins, type PinGroup, type PinPosition } from "./comment-pins";

type Anchored = { id: number; anchor: CommentAnchor | null; createdAt: string };
export type Pin = PinPosition & { range: Range };
export type SelectionTarget = { range: Range; capture: () => CommentAnchor | null };

const excluded =
  "pre, table, figure, button, input, textarea, video, audio, .not-prose, [data-no-comments]";
const blocks = "p, li, blockquote, h1, h2, h3, h4, h5, h6";

// Cancel the long-press menu, not touchstart: selection handles still need native gestures.
export function useTouchCommentMenu(root: HTMLElement) {
  useEffect(() => {
    const body = root.querySelector<HTMLElement>("#article-content");
    if (!body || !CSS.highlights) return;
    function preventMenu(event: MouseEvent) {
      const pointer = "pointerType" in event && event.pointerType;
      if (pointer ? pointer !== "touch" : !window.matchMedia("(pointer: coarse)").matches) return;
      const target = event.target;
      if (!(target instanceof Element) || !target.closest(blocks)) return;
      if (target.closest(`${excluded}, a, img, select, [contenteditable]`)) return;
      event.preventDefault();
    }
    body.dataset.inlineComments = "";
    body.addEventListener("contextmenu", preventMenu);
    return () => {
      delete body.dataset.inlineComments;
      body.removeEventListener("contextmenu", preventMenu);
    };
  }, [root]);
}

function textBlock(range: Range) {
  const start = range.startContainer.parentElement;
  const end = range.endContainer.parentElement;
  if (!start || !end || start.closest(excluded) || end.closest(excluded)) return null;
  const block = start.closest(blocks);
  if (!block || !end.closest(blocks)) return null;
  if (
    range.commonAncestorContainer.nodeType !== Node.TEXT_NODE &&
    range.cloneContents().querySelector(excluded)
  )
    return null;
  return block;
}

export function useCommentPins(root: HTMLElement | null, uid: string, items: Anchored[]) {
  const [groups, setGroups] = useState<PinGroup<Pin>[]>([]);
  const [selection, setSelection] = useState<SelectionTarget | null>(null);

  useEffect(() => {
    const body = root?.querySelector("#article-content");
    if (!root || !body || !CSS.highlights) return;
    const container = root;
    const engine = annotate(body, {
      documentId: uid,
      storage: "memory",
      colors: ["comment"],
      onSelect(context) {
        if (!context || window.getSelection()?.isCollapsed || !textBlock(context.range)) {
          setSelection(null);
          if (context) engine.blur();
          return;
        }
        const { range } = context;
        setSelection({
          range,
          capture() {
            const annotation = engine.create(range);
            if (!annotation) return null;
            const anchor = parseAnchor(annotation);
            // Only approved comments belong to the persistent annotation set.
            if (!annotation.meta?.approved) engine.remove(annotation.id);
            return anchor;
          },
        });
      },
    });
    const annotations: Annotation[] = items.flatMap(({ id, anchor, createdAt }) =>
      anchor
        ? [
            {
              ...anchor,
              id: String(id),
              version: 1 as const,
              color: "comment",
              createdAt,
              updatedAt: createdAt,
              meta: { approved: true },
            },
          ]
        : [],
    );
    engine.import(annotations);

    let frame = 0;
    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const origin = container.getBoundingClientRect().top;
        const paragraphs = new Map<Element, Pin[]>();
        for (const annotation of annotations) {
          const range = engine.getRange(annotation.id);
          if (!range) continue;
          const block = textBlock(range);
          const rect = range.getClientRects()[0];
          if (!block || !rect) continue;
          const top = rect.top + rect.height / 2 - origin;
          const pins = paragraphs.get(block) ?? [];
          pins.push({ id: Number(annotation.id), top, range });
          paragraphs.set(block, pins);
        }
        const pins = [...paragraphs.values()].flatMap((paragraph) => {
          const top = Math.min(...paragraph.map((pin) => pin.top));
          return paragraph.map((pin) => ({ ...pin, top }));
        });
        const mobile = window.matchMedia("(max-width: 767px)").matches;
        setGroups((previous) => clusterPins(pins, mobile, previous));
      });
    }
    const resize = new ResizeObserver(schedule);
    resize.observe(body);
    const mutations = new MutationObserver(schedule);
    mutations.observe(body, { childList: true, characterData: true, subtree: true });
    window.addEventListener("resize", schedule);
    document.fonts?.addEventListener("loadingdone", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutations.disconnect();
      window.removeEventListener("resize", schedule);
      document.fonts?.removeEventListener("loadingdone", schedule);
      engine.destroy();
    };
  }, [items, root, uid]);

  return { groups, selection, clearSelection: () => setSelection(null) };
}

// Keep the rail hidden while a finger rests after a scroll and throughout inertia.
// Touch events remain passive so native scrolling and selection handles keep working.
export function useQuietPins() {
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    let held = false;
    let timer = 0;
    let scrolling = false;
    function touch(event: TouchEvent) {
      if (
        event.target instanceof Element &&
        event.target.closest("[data-comment-pin], [data-penciled]")
      )
        return;
      held = true;
      scrolling = true;
      window.clearTimeout(timer);
      setQuiet(true);
    }
    function settle() {
      if (!scrolling || held) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        scrolling = false;
        setQuiet(false);
      }, 300);
    }
    function release(event: TouchEvent) {
      held = event.touches.length > 0;
      settle();
    }
    window.addEventListener("touchstart", touch, { passive: true });
    window.addEventListener("touchend", release, { passive: true });
    window.addEventListener("touchcancel", release, { passive: true });
    window.addEventListener("scroll", settle, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("touchstart", touch);
      window.removeEventListener("touchend", release);
      window.removeEventListener("touchcancel", release);
      window.removeEventListener("scroll", settle);
    };
  }, []);
  return quiet;
}
