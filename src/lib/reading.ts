export type ReadingPoint = {
  at: number; // Unix milliseconds
  durationMs: number; // Cumulative foreground reading time
  progress: number;
};

export type ReadingBatch = {
  sequence: number;
  points: ReadingPoint[];
};

export const maxBatches = 1440;
export const maxPoints = 20;
export const retryWindowMs = 24 * 60 * 60 * 1000;

// The viewport's lower edge measures how far down the article was exposed.
// Track current depth, including backtracking, rather than the high-water mark.
export function readingDepth(start: number, end: number, viewport: number) {
  if (end <= start || viewport <= start) return 0;
  return Math.min(100, Math.round(((viewport - start) * 1000) / (end - start)) / 10);
}
