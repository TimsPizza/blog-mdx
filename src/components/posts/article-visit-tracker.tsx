"use client";

import { useEffect, type RefObject } from "react";
import { maxBatches, maxPoints, readingDepth, type ReadingPoint } from "@/lib/reading";
import { observeCompletion } from "./observe-completion";
import { checkpoint, deliver } from "./reading-outbox";

type ArticleVisitTrackerProps = {
  articlePath?: string;
  articleUid?: string;
  articleRef: RefObject<HTMLDivElement | null>;
};

export function ArticleVisitTracker({
  articlePath,
  articleUid,
  articleRef,
}: ArticleVisitTrackerProps) {
  useEffect(() => {
    if (!articlePath || !articleUid) return;
    // Avoid registering the throwaway mount in React Strict Mode.
    let stop: (() => void) | undefined;
    const timer = window.setTimeout(() => {
      if (articleRef.current) stop = trackVisit(articleRef.current, articlePath, articleUid);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      stop?.();
    };
  }, [articlePath, articleUid, articleRef]);

  return null;
}

const idleMs = 60_000;

export function trackVisit(article: HTMLElement, articlePath: string, articleUid: string) {
  const visitKey = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const visit = { visitKey, articlePath, articleUid, startedAt: Date.now() };
  let registered = false;
  checkpoint(visit);
  function acknowledge(ok: boolean) {
    if (ok) registered = true;
  }
  void deliver(visit).then(acknowledge);

  const content = article.querySelector("#article-content");
  const comments = article.querySelector("[data-article-comments]");
  const stopCompletion =
    content &&
    comments &&
    observeCompletion(content, comments, () => {
      const completion = { ...visit, completedAt: Date.now() };
      checkpoint(completion);
      void deliver(completion).then(acknowledge);
    });
  const nav = document.querySelector("#nav-container");
  let points: ReadingPoint[] = [];
  let sequence = 0;
  let durationMs = 0;
  let previous: ReadingPoint | undefined;
  let lastActivity = visit.startedAt;
  let paused = document.hidden;

  function message() {
    return { ...(registered ? { visitKey } : visit), batch: { sequence, points } };
  }

  function flush() {
    if (!points.length) return;
    const batch = message();
    checkpoint(batch);
    void deliver(batch).then(acknowledge);
    sequence++;
    points = [];
  }

  function sample() {
    if (paused || sequence >= maxBatches || !content || !comments) return;
    const at = Date.now();
    if (at - lastActivity > idleMs) {
      previous = undefined;
      return;
    }
    const start = (content.firstElementChild ?? content).getBoundingClientRect().top;
    const end = comments.getBoundingClientRect().top;
    const measured = article.isConnected && end > start;
    const visible =
      measured && start < window.innerHeight && end > (nav?.getBoundingClientRect().bottom ?? 0);
    if (!visible && !previous) return;
    const progress = measured
      ? readingDepth(start, end, window.innerHeight)
      : previous?.progress ?? 0;
    if (previous) {
      // Do not count sleep or long stalls as time spent reading.
      const delta = at - previous.at;
      if (delta > 0 && delta <= 3000) durationMs += delta;
    }
    if (points.length && at < points[points.length - 1].at) {
      flush();
      if (sequence >= maxBatches) return;
    }
    const point = { at, durationMs, progress };
    points.push(point);
    previous = visible ? point : undefined;
    if (points.length >= maxPoints) flush();
    else checkpoint(message());
  }

  function activity() {
    const now = Date.now();
    if (now - lastActivity > idleMs) previous = undefined;
    lastActivity = now;
  }

  function pause() {
    if (paused) return;
    sample();
    paused = true;
    previous = undefined;
    flush();
  }

  function resume() {
    if (!paused || document.hidden) return;
    paused = false;
    activity();
    sample();
  }

  function visibility() {
    if (document.hidden) pause();
    else resume();
  }

  sample();
  const sampling = window.setInterval(sample, 1000);
  const sending = window.setInterval(flush, 15_000);
  const events = ["scroll", "keydown", "pointerdown", "touchstart"];
  for (const event of events) window.addEventListener(event, activity, { passive: true });
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("pagehide", pause);
  window.addEventListener("pageshow", resume);
  return () => {
    stopCompletion?.();
    pause();
    window.clearInterval(sampling);
    window.clearInterval(sending);
    for (const event of events) window.removeEventListener(event, activity);
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("pagehide", pause);
    window.removeEventListener("pageshow", resume);
  };
}
