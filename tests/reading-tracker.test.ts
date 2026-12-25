import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { trackVisit } from "@/components/posts/article-visit-tracker";
import { checkpoint, deliver, retryReadings } from "@/components/posts/reading-outbox";
import { readingDepth, retryWindowMs, type ReadingBatch } from "@/lib/reading";

const messages: { visitKey: string; batch?: ReadingBatch; completedAt?: number }[] = [];
const batches = () => messages.flatMap((message) => message.batch ?? []);
let online = true;
let offset = 0;
let stop: (() => void) | undefined;
let page: EventTarget & { hidden: boolean };
const article = {
  isConnected: true,
  querySelector: (selector: string) => ({
    getBoundingClientRect: () => ({ top: (selector === "#article-content" ? 200 : 2200) - offset }),
  }),
} as unknown as HTMLElement;

class MemoryStorage {
  getItem(key: string) {
    return Reflect.get(this, key) ?? null;
  }
  setItem(key: string, value: string) {
    Reflect.set(this, key, value);
  }
  removeItem(key: string) {
    Reflect.deleteProperty(this, key);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  messages.length = 0;
  offset = 0;
  online = true;
  page = Object.assign(new EventTarget(), { hidden: false, querySelector: () => null });
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerHeight: 600, setInterval, clearInterval }),
  );
  vi.stubGlobal("document", page);
  vi.stubGlobal("localStorage", new MemoryStorage());
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      expect(init.keepalive).toBe(true);
      if (!online) throw new Error("offline");
      messages.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 202 });
    }),
  );
});

afterEach(async () => {
  stop?.();
  stop = undefined;
  await Promise.resolve();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("clamps viewport depth to the article, even for very short content", () => {
  expect(readingDepth(900, 1100, 600)).toBe(0);
  expect(readingDepth(100, 1100, 600)).toBe(50);
  expect(readingDepth(100, 500, 600)).toBe(100);
  expect(readingDepth(500, 500, 600)).toBe(0);
});

it("samples locally, preserves backtracking and flushes once on hide + pagehide", async () => {
  stop = trackVisit(article, "one.mdx", "one");
  offset = 1600;
  for (let i = 0; i < 200; i++) window.dispatchEvent(new Event("scroll"));
  await vi.advanceTimersByTimeAsync(1000);
  offset = 500;
  await vi.advanceTimersByTimeAsync(13_999);
  expect(messages).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(batches()).toHaveLength(1);
  expect(
    batches()[0]
      .points.slice(0, 3)
      .map((point) => point.progress),
  ).toEqual([20, 100, 45]);
  await vi.advanceTimersByTimeAsync(500);
  page.hidden = true;
  page.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("pagehide"));
  await vi.advanceTimersByTimeAsync(120_000);
  expect(batches()).toHaveLength(2);
  expect(batches()[1].points.at(-1)?.durationMs).toBe(15_500);
  page.hidden = false;
  window.dispatchEvent(new Event("pageshow"));
  await vi.advanceTimersByTimeAsync(2400);
  stop();
  expect(batches()[2].points.at(-1)?.durationMs).toBe(17_900);
  expect(batches()[2].points.at(-1)?.at).toBe(Date.now());
  expect(new Set(messages.map((m) => m.visitKey)).size).toBe(1);
});

it("stops counting when only comments are visible or the reader goes idle", async () => {
  stop = trackVisit(article, "one.mdx", "one");
  await vi.advanceTimersByTimeAsync(90_000);
  expect(batches().at(-1)?.points.at(-1)?.durationMs).toBe(60_000);
  window.dispatchEvent(new Event("keydown"));
  await vi.advanceTimersByTimeAsync(2000);
  offset = 2300;
  await vi.advanceTimersByTimeAsync(30_000);
  expect(batches().at(-1)?.points.at(-1)?.durationMs).toBe(62_000);
});

it("replays an offline close, retaining the visit metadata until confirmed", async () => {
  online = false;
  stop = trackVisit(article, "one.mdx", "one");
  await vi.advanceTimersByTimeAsync(2050);
  stop();
  await Promise.resolve();
  expect(Object.keys(localStorage)).toHaveLength(2);
  online = true;
  await retryReadings();
  expect(Object.keys(localStorage)).toHaveLength(0);
  expect(batches()[0].points.at(-1)?.durationMs).toBe(2050);
  expect(messages.find((message) => message.batch)).toMatchObject({ articleUid: "one" });
  await retryReadings();
  expect(batches()).toHaveLength(1);
});

it("retains a newer checkpoint after a late ack and drops expired records", async () => {
  const visitKey = "a".repeat(32);
  const point = { at: Date.now(), durationMs: 0, progress: 0 };
  const old = { visitKey, batch: { sequence: 0, points: [point] } };
  checkpoint(old);
  const ack = deliver(old);
  checkpoint({ visitKey, batch: { sequence: 0, points: [point, point] } });
  await ack;
  expect(Object.keys(localStorage)).toHaveLength(1);
  vi.advanceTimersByTime(retryWindowMs + 1);
  await retryReadings();
  expect(Object.keys(localStorage)).toHaveLength(0);
  expect(batches()).toHaveLength(1);
});

it("still sends in-memory batches when storage is blocked", async () => {
  vi.stubGlobal("localStorage", undefined);
  stop = trackVisit(article, "one.mdx", "one");
  await vi.advanceTimersByTimeAsync(15_000);
  expect(batches()).toHaveLength(1);
});

function browserArticle() {
  let notify: (entries: { isIntersecting: boolean }[]) => void;
  let resized: () => void;
  let changed: () => void;
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: typeof notify) {
        notify = callback;
      }
      observe = observe;
      disconnect = disconnect;
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "MutationObserver",
    class {
      constructor(callback: () => void) {
        changed = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("requestAnimationFrame", (callback: () => void) => setTimeout(callback, 16));
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
  const state = { busy: true, height: 0, top: 400, image: { complete: false, offsetHeight: 0 } };
  const content = Object.assign(new EventTarget(), {
    firstElementChild: null,
    getBoundingClientRect: () => ({ top: 100 - window.scrollY, height: state.height }),
    querySelectorAll: () => [state.image],
  });
  const comments = {
    isConnected: true,
    getBoundingClientRect: () => ({ top: state.top - window.scrollY }),
    getAttribute: () => String(state.busy),
  };
  Object.assign(window, { scrollY: 0 });
  Object.assign(page, { readyState: "loading" });
  const dom = {
    isConnected: true,
    querySelector: (selector: string) => (selector === "#article-content" ? content : comments),
  } as unknown as HTMLElement;
  stop = trackVisit(dom, "one.mdx", "one");
  return {
    state,
    observe,
    disconnect,
    content,
    load() {
      Object.assign(page, { readyState: "complete" });
      window.dispatchEvent(new Event("load"));
    },
    render() {
      state.height = 300;
      Object.assign(content, {
        firstElementChild: { getBoundingClientRect: content.getBoundingClientRect },
      });
      resized();
    },
    commentsReady() {
      state.busy = false;
      changed();
    },
    intersect(isIntersecting: boolean) {
      notify([{ isIntersecting }]);
    },
    scroll(y: number) {
      Object.assign(window, { scrollY: y });
      window.dispatchEvent(new Event("scroll"));
    },
  };
}

it("waits for load, body layout, comments and images and ignores initial intersection", async () => {
  const view = browserArticle();
  view.scroll(20);
  await vi.advanceTimersByTimeAsync(20);
  expect(view.observe).not.toHaveBeenCalled();
  view.load();
  await vi.advanceTimersByTimeAsync(20);
  expect(view.observe).not.toHaveBeenCalled();
  view.render();
  await vi.advanceTimersByTimeAsync(20);
  expect(view.observe).not.toHaveBeenCalled();
  view.commentsReady();
  await vi.advanceTimersByTimeAsync(20);
  expect(view.observe).not.toHaveBeenCalled();
  view.state.image.complete = true;
  view.content.dispatchEvent(new Event("load"));
  await vi.advanceTimersByTimeAsync(20);
  expect(view.observe).toHaveBeenCalledTimes(1);
  view.intersect(true);
  view.state.top = 360;
  view.intersect(true);
  view.scroll(0);
  expect(messages).toHaveLength(1);
  view.scroll(100);
  view.scroll(200);
  view.intersect(true);
  expect(view.disconnect).toHaveBeenCalledTimes(1);
  expect(messages).toHaveLength(2);
  expect(messages[1]).toMatchObject({ completedAt: Date.now(), visitKey: messages[0].visitKey });
});

it("saves one independent completion for an offline scroll into the comments", async () => {
  online = false;
  const view = browserArticle();
  view.state.top = 2000;
  view.state.image.offsetHeight = 200;
  view.load();
  view.render();
  view.commentsReady();
  await vi.advanceTimersByTimeAsync(20);
  view.intersect(false);
  view.scroll(1450);
  view.intersect(true);
  const completedAt = Date.now();
  await vi.advanceTimersByTimeAsync(50);
  expect(Object.keys(localStorage)).toHaveLength(3);
  online = true;
  await retryReadings();
  await retryReadings();
  expect(messages.filter((m) => m.completedAt)).toEqual([
    expect.objectContaining({ visitKey: messages[0].visitKey, completedAt }),
  ]);
  expect(batches()).toHaveLength(1);
});

it("cancels a pending observer when navigating away before the article is ready", async () => {
  const view = browserArticle();
  stop?.();
  view.load();
  view.render();
  view.commentsReady();
  await vi.advanceTimersByTimeAsync(20);
  expect(view.observe).not.toHaveBeenCalled();
});

it("keeps throttled uploads queued until Retry-After elapses", async () => {
  const visit = { visitKey: "b".repeat(32), articlePath: "one.mdx", articleUid: "one" };
  checkpoint(visit);
  vi.mocked(fetch).mockResolvedValueOnce(
    new Response(null, { status: 429, headers: { "Retry-After": "60" } }),
  );
  await retryReadings();
  vi.advanceTimersByTime(59_000);
  await retryReadings();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(Object.keys(localStorage)).toHaveLength(1);
  vi.advanceTimersByTime(1000);
  await retryReadings();
  expect(Object.keys(localStorage)).toHaveLength(0);
});
