import { retryWindowMs, type ReadingBatch } from "@/lib/reading";

type Message = {
  visitKey: string;
  articlePath?: string;
  articleUid?: string;
  startedAt?: number;
  completedAt?: number;
  batch?: ReadingBatch;
};

const prefix = "reading:v1:";
const pending = new Set<string>();
const maxEntries = 100;
let retryAfter = 0;

function entryKey(message: Message) {
  const event = message.completedAt !== undefined ? "complete" : message.batch?.sequence ?? "visit";
  return prefix + message.visitKey + ":" + event;
}

function keys() {
  return Object.keys(localStorage).filter((key) => key.startsWith(prefix));
}

// One key per batch so a second tab cannot overwrite another visit's queue.
export function checkpoint(message: Message) {
  try {
    const key = entryKey(message);
    if (localStorage.getItem(key) === null) {
      const entries = keys();
      if (entries.length >= maxEntries) {
        const oldest = entries
          .map((key) => ({ key, saved: savedAt(key) }))
          .sort((a, b) => a.saved - b.saved);
        for (const stale of oldest.slice(0, entries.length - maxEntries + 1)) {
          localStorage.removeItem(stale.key);
        }
      }
    }
    localStorage.setItem(key, JSON.stringify({ saved: Date.now(), message }));
  } catch {
    // Storage can be disabled or full. The in-memory batch is still sent.
  }
}

function savedAt(key: string): number {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null")?.saved ?? 0;
  } catch {
    return 0;
  }
}

export async function deliver(message: Message) {
  const key = entryKey(message);
  if (pending.has(key) || Date.now() < retryAfter) return false;
  pending.add(key);
  try {
    const response = await fetch("/api/visits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(message),
      keepalive: true,
    });
    if (response.status === 429) {
      const seconds = Number(response.headers.get("Retry-After")) || 60;
      retryAfter = Date.now() + seconds * 1000;
      return false;
    }
    if (response.status !== 202 && response.status !== 400) return false;
    try {
      // Never clear a newer checkpoint written while a replay was in flight.
      const current = JSON.parse(localStorage.getItem(key) ?? "null");
      if (JSON.stringify(current?.message) === JSON.stringify(message))
        localStorage.removeItem(key);
    } catch {
      // Replays after a missed acknowledgement are idempotent.
    }
    return response.status === 202;
  } catch {
    return false;
  } finally {
    pending.delete(key);
  }
}

export async function retryReadings(minAge = 0) {
  try {
    const now = Date.now();
    let sent = 0;
    for (const key of keys()) {
      const age = now - savedAt(key);
      if (age > retryWindowMs) {
        localStorage.removeItem(key);
        continue;
      }
      if (age < minAge || pending.has(key)) continue;
      const entry = JSON.parse(localStorage.getItem(key) ?? "null");
      if (!entry?.message || entryKey(entry.message) !== key) continue;
      await deliver(entry.message);
      if (++sent >= 2 || Date.now() < retryAfter) break;
    }
  } catch {
    // Nothing to replay without access to storage.
  }
}
