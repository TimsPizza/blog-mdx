"use client";

import type { ReadingPoint } from "@/lib/reading";
import { useEffect, useMemo, useState, type PointerEvent } from "react";

export function formatDuration(ms: number) {
  if (ms < 1000) return ms === 0 ? "0s" : "<1s";
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export function VisitReading({ id }: { id: number }) {
  const [points, setPoints] = useState<ReadingPoint[]>();
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/admin/visits/reading?id=${id}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = await response.json();
        if (!response.ok || !Array.isArray(payload.data?.points)) throw new Error();
        if (!controller.signal.aborted) setPoints(payload.data.points);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [id]);

  if (error) return <p role="alert">Could not load reading progress. Reopen to retry.</p>;
  if (!points) return <p role="status">Loading reading progress…</p>;
  if (!points.length) return <p>No reading samples recorded.</p>;
  return <ReadingChart points={points} />;
}

function ReadingChart({ points }: { points: ReadingPoint[] }) {
  const [index, setIndex] = useState(points.length - 1);
  const point = points[index];
  const duration = points[points.length - 1].durationMs;
  const { path, peak } = useMemo(() => {
    const peak = points.reduce((max, p) => Math.max(max, p.progress), 0);
    const path = points
      .map(({ progress, durationMs, at }, i) => {
        const gap = !i || at - points[i - 1].at > 3000;
        return `${gap ? "M" : "L"}${(durationMs / (duration || 1)) * 1000},${100 - progress}`;
      })
      .join(" ");
    return { path, peak };
  }, [duration, points]);

  function inspect(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const fraction = (event.clientX - rect.left) / rect.width;
    const ms = Math.max(0, Math.min(1, fraction)) * duration;
    const right = points.findIndex((p) => p.durationMs >= ms);
    if (right < 1) return setIndex(right === 0 ? 0 : points.length - 1);
    setIndex(ms - points[right - 1].durationMs < points[right].durationMs - ms ? right - 1 : right);
  }

  const timestamp = new Date(point.at);
  const label = `${timestamp.toLocaleString()}, ${formatDuration(point.durationMs)} active, ${
    point.progress
  }% depth`;

  return (
    <section
      aria-label="Reading progress"
      className="border-border/70 space-y-4 border-b pb-4 tabular-nums"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">Reading progress</h3>
        <div className="text-muted-foreground flex gap-4">
          <span>
            <strong className="text-foreground">{formatDuration(duration)}</strong> active
          </span>
          <span>
            <strong className="text-foreground">{peak}%</strong> deepest
          </span>
        </div>
      </div>
      <div className="bg-background/70 border-border/60 rounded-xl border px-4 pt-6 pb-3">
        <div className="relative mr-1 ml-9 h-40 sm:h-48">
          {[100, 75, 50, 25, 0].map((level) => (
            <div
              key={level}
              className="border-border absolute inset-x-0 border-t border-dashed"
              style={{ top: `${100 - level}%` }}
            >
              <span className="text-muted-foreground absolute right-full mr-2 -translate-y-1/2 text-[11px]">
                {level}%
              </span>
            </div>
          ))}
          <svg
            viewBox="0 0 1000 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute inset-0 size-full overflow-visible text-[#985732] [.dark_&]:text-[#e5b48c]"
          >
            <path
              d={path}
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <div
            className="border-primary/60 absolute inset-y-0 border-l"
            style={{ left: `${(point.durationMs / (duration || 1)) * 100}%` }}
          >
            <span
              className="bg-primary ring-background absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2"
              style={{ top: `${100 - point.progress}%` }}
            />
          </div>
          <div
            role="slider"
            aria-label="Inspect reading samples"
            aria-valuetext={label}
            aria-valuemin={1}
            aria-valuemax={points.length}
            aria-valuenow={index + 1}
            tabIndex={0}
            className="focus-visible:ring-ring absolute inset-0 cursor-crosshair touch-pan-y focus-visible:ring-2"
            onKeyDown={(event) => {
              const next = {
                ArrowLeft: index - 1,
                ArrowRight: index + 1,
                ArrowDown: index - 1,
                ArrowUp: index + 1,
                Home: 0,
                End: points.length - 1,
              }[event.key];
              if (next === undefined) return;
              event.preventDefault();
              setIndex(Math.max(0, Math.min(points.length - 1, next)));
            }}
            onPointerMove={inspect}
            onPointerDown={inspect}
          />
        </div>
        <div className="text-muted-foreground mt-3 mr-1 ml-9 flex justify-between text-[11px]">
          <span>0s</span>
          <span>Active time</span>
          <span>{formatDuration(duration)}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <time dateTime={timestamp.toISOString()}>{timestamp.toLocaleString()}</time>
        <span>
          {formatDuration(point.durationMs)} active · <strong>{point.progress}%</strong> depth
        </span>
      </div>
      <p className="text-muted-foreground leading-relaxed">
        Depth tracks the bottom of the viewport from the first line to the comments. Active time
        pauses offscreen, in hidden tabs or after 60 seconds of inactivity.
      </p>
    </section>
  );
}
