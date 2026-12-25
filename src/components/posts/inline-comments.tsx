"use client";

import {
  FloatingFocusManager,
  FloatingPortal,
  autoUpdate,
  flip,
  hide,
  inline,
  offset,
  shift,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from "@floating-ui/react";
import { ChevronLeft, ChevronRight, MessageSquarePlus, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { maxQuoteLength, type CommentAnchor } from "@/lib/comment-anchor";
import { cn } from "@/lib/utils";
import type { PinGroup } from "./comment-pins";
import { CommentCard, CommentForm, type CommentActions, type CommentNode } from "./comment-thread";
import {
  useQuietPins,
  useTouchCommentMenu,
  type Pin,
  type SelectionTarget,
} from "./use-comment-pins";

type Draft = { range: Range; anchor: CommentAnchor };
type Props = {
  root: HTMLDivElement;
  groups: PinGroup<Pin>[];
  tree: CommentNode[];
  actions: CommentActions;
  selection: SelectionTarget | null;
  clearSelection: () => void;
  openId: number | null;
  setOpenId: (id: number | null) => void;
};

function useRangePosition(range: Range, toolbar: boolean, onClose: () => void, rail?: HTMLElement) {
  const reference = useMemo(
    () => ({
      contextElement: range.startContainer.parentElement ?? undefined,
      getBoundingClientRect: () => {
        const rect = range.getBoundingClientRect();
        // Keep the discussion beside the pin without covering the quoted lines.
        return rail
          ? new DOMRect(rail.getBoundingClientRect().right, rect.top, 0, rect.height)
          : rect;
      },
      getClientRects: () => range.getClientRects(),
    }),
    [range, rail],
  );
  const padding = { top: 80, bottom: 12, left: 12, right: 12 };
  // Leave room for OS selection controls that don't emit a cancelable contextmenu.
  const toolbarGap = toolbar && window.matchMedia("(pointer: coarse)").matches ? 76 : 10;
  const floating = useFloating({
    open: true,
    onOpenChange: (open) => {
      if (!open) onClose();
    },
    placement: toolbar ? "top" : "bottom-end",
    strategy: "fixed",
    whileElementsMounted: autoUpdate,
    middleware: [
      !rail && inline(),
      offset(toolbar ? toolbarGap : 14),
      flip({ padding }),
      shift({ padding }),
      toolbar && hide(),
    ],
  });
  const { setPositionReference, setFloating } = floating.refs;
  useLayoutEffect(() => {
    setPositionReference(reference);
  }, [reference, setPositionReference]);
  const dismiss = useDismiss(floating.context, {
    outsidePress: (event) =>
      !(event.target instanceof Element && event.target.closest("[data-comment-pin]")),
  });
  const role = useRole(floating.context, { enabled: !toolbar, role: "dialog" });
  return {
    setFloating,
    context: floating.context,
    floatingStyles: {
      ...floating.floatingStyles,
      ...(floating.middlewareData.hide?.referenceHidden && { visibility: "hidden" as const }),
    },
    ...useInteractions([dismiss, role]),
  };
}

function SelectionButton({
  selection,
  compose,
  close,
}: {
  selection: SelectionTarget;
  compose: (draft: Draft) => void;
  close: () => void;
}) {
  const { setFloating, floatingStyles, getFloatingProps } = useRangePosition(
    selection.range,
    true,
    close,
  );
  const tooLong = selection.range.toString().replace(/\s+/g, " ").length > maxQuoteLength;
  return (
    <FloatingPortal>
      <button
        {...getFloatingProps()}
        data-penciled=""
        ref={setFloating}
        style={floatingStyles}
        type="button"
        aria-label="Comment on selection"
        title="Comment on selection"
        className="bg-foreground text-background z-[60] flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-full px-3 text-xs shadow-lg disabled:cursor-default"
        disabled={tooLong}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          const anchor = selection.capture();
          if (anchor) compose({ range: selection.range, anchor });
        }}
      >
        {tooLong ? `Select up to ${maxQuoteLength} characters` : <MessageSquarePlus size={18} />}
      </button>
    </FloatingPortal>
  );
}

const tool =
  "inline-flex size-10 md:size-8 cursor-pointer items-center justify-center rounded-full hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";

function CommentPanel({
  range,
  quote,
  close,
  children,
  navigation,
  rail,
}: {
  rail?: HTMLElement;
  range: Range;
  quote: string;
  close: () => void;
  children: React.ReactNode;
  navigation?: React.ReactNode;
}) {
  const { context, setFloating, floatingStyles, getFloatingProps } = useRangePosition(
    range,
    false,
    close,
    rail,
  );
  const panel = context.elements.floating;
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !panel) return;
    const adjust = () => {
      const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      panel.style.setProperty("--keyboard-offset", bottom + "px");
      panel.style.setProperty("--visible-height", viewport.height + "px");
    };
    adjust();
    viewport.addEventListener("resize", adjust);
    viewport.addEventListener("scroll", adjust);
    return () => {
      viewport.removeEventListener("resize", adjust);
      viewport.removeEventListener("scroll", adjust);
    };
  }, [panel]);
  useEffect(() => {
    CSS.highlights.set("open-comment", new Highlight(range));
    return () => {
      CSS.highlights.delete("open-comment");
    };
  }, [range]);

  return (
    <FloatingPortal>
      <style>{`
        #article-content ::highlight(open-comment) {
          background-color: rgb(234 170 76 / 32%);
          text-decoration: underline;
          text-decoration-color: var(--color-primary);
        }
      `}</style>
      <FloatingFocusManager
        context={context}
        modal={false}
        initialFocus={rail ? 0 : -1}
        closeOnFocusOut={false}
      >
        <div
          {...getFloatingProps()}
          data-penciled=""
          aria-label="Inline comment"
          tabIndex={-1}
          ref={setFloating}
          style={floatingStyles}
          className="bg-popover text-popover-foreground border-border z-[60] flex max-h-[min(65dvh,32rem)] w-[23rem] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl border text-sm shadow-xl outline-none inline-comment-panel"
        >
          <header className="flex shrink-0 items-center gap-2 px-4 pt-3 pb-2">
            <h3 className="flex-1 font-semibold">Inline comment</h3>
            {navigation}
            <button type="button" className={tool} onClick={close} aria-label="Close comment">
              <X size={17} />
            </button>
          </header>
          <div className="space-y-4 overflow-y-auto overscroll-contain px-4 pb-4">
            <blockquote className="border-primary/70 bg-primary/6 max-h-28 overflow-y-auto rounded-r-lg border-l-2 px-3 py-2 leading-relaxed wrap-anywhere">
              {quote}
            </blockquote>
            {children}
          </div>
        </div>
      </FloatingFocusManager>
    </FloatingPortal>
  );
}

export function InlineComments({
  root,
  groups,
  tree,
  actions,
  selection,
  clearSelection,
  openId,
  setOpenId,
}: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const quiet = useQuietPins();
  useTouchCommentMenu(root);
  const group = groups.find(({ pins }) => pins.some(({ id }) => id === openId));
  const index = group?.pins.findIndex(({ id }) => id === openId) ?? -1;
  const active = group?.pins[index];
  const thread = tree.find(({ id }) => id === openId);

  function close() {
    setOpenId(null);
    setDraft(null);
    clearSelection();
  }

  return (
    <>
      {createPortal(
        <div
          className={cn(
            "not-prose pointer-events-none absolute inset-0 z-10 transition-opacity duration-150",
            quiet && "opacity-0 duration-0",
          )}
          inert={quiet}
        >
          {groups.map(({ pins, top }) => {
            const expanded = pins === group?.pins;
            return (
              <button
                type="button"
                key={pins[0].id}
                data-comment-pin=""
                aria-expanded={expanded}
                aria-label={`Toggle ${pins.length} inline comment${pins.length === 1 ? "" : "s"}`}
                style={{ top }}
                className="group pointer-events-auto absolute -right-6 flex h-11 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full focus-visible:ring-2 md:-right-8 md:h-10 md:w-8 min-[960px]:-right-11"
                onClick={() => {
                  setDraft(null);
                  clearSelection();
                  setOpenId(expanded ? null : pins[0].id);
                }}
              >
                <span
                  className={cn(
                    "flex size-[22px] items-center justify-center rounded-full rounded-bl-[4px] border text-[11px] font-semibold tabular-nums shadow-sm transition-transform group-hover:-translate-y-0.5 md:size-7 md:text-xs",
                    expanded
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-primary border-primary/45 group-hover:bg-primary group-hover:text-primary-foreground dark:text-[#edbd9b]",
                  )}
                >
                  {pins.length > 99 ? "99+" : pins.length}
                </span>
              </button>
            );
          })}
        </div>,
        root,
      )}
      {selection && !active && !draft && (
        <SelectionButton
          selection={selection}
          close={clearSelection}
          compose={(next) => {
            clearSelection();
            window.getSelection()?.removeAllRanges();
            setDraft(next);
          }}
        />
      )}
      {draft && (
        <CommentPanel range={draft.range} quote={draft.anchor.quote} close={close}>
          <CommentForm
            inline
            cancel={close}
            submit={(content) => actions.post(content, { anchor: draft.anchor })}
          />
        </CommentPanel>
      )}
      {active && group && thread?.anchor && (
        <CommentPanel
          rail={root}
          range={active.range}
          quote={thread.anchor.quote}
          close={close}
          navigation={
            group.pins.length > 1 && (
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label="Previous comment"
                  className={tool}
                  onClick={() => setOpenId(group.pins.at(index - 1)!.id)}
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="text-muted-foreground text-xs tabular-nums" aria-live="polite">
                  {index + 1} / {group.pins.length}
                </span>
                <button
                  type="button"
                  aria-label="Next comment"
                  className={tool}
                  onClick={() => setOpenId(group.pins[(index + 1) % group.pins.length].id)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )
          }
        >
          <CommentCard key={thread.id} compact item={thread} actions={actions} />
        </CommentPanel>
      )}
    </>
  );
}
