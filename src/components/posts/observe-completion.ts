// Called after the article has mounted. A client-side navigation may already
// have a complete document while the new article is still being rendered.
export function observeCompletion(content: Element, comments: Element, complete: () => void) {
  if (typeof IntersectionObserver === "undefined" || typeof ResizeObserver === "undefined") return;

  let observer: IntersectionObserver | undefined;
  let frame = 0;
  let stopped = false;
  let intersecting = false;
  let previousY = 0;
  let previousTop = 0;
  let scrolledAt = -Infinity;

  function cleanup() {
    stopped = true;
    cancelAnimationFrame(frame);
    waiting.disconnect();
    layout.disconnect();
    observer?.disconnect();
    window.removeEventListener("load", schedule);
    window.removeEventListener("scroll", scroll);
    document.removeEventListener("visibilitychange", visibility);
    content.removeEventListener("load", schedule, true);
    content.removeEventListener("error", schedule, true);
  }

  function check() {
    if (stopped || !intersecting || document.hidden || !comments.isConnected) return;
    const top = comments.getBoundingClientRect().top;
    // The initial observer notification, resize and layout shifts alone are
    // not evidence of scrolling. Also allow short posts already on screen.
    if (performance.now() - scrolledAt < 250 && top < previousTop && top < window.innerHeight) {
      cleanup();
      complete();
    }
    previousTop = top;
  }

  function scroll() {
    scrolledAt = window.scrollY > previousY ? performance.now() : -Infinity;
    previousY = window.scrollY;
    if (intersecting) check();
  }

  function visibility() {
    scrolledAt = -Infinity;
    previousY = window.scrollY;
    previousTop = comments.getBoundingClientRect().top;
    if (!observer) schedule();
  }

  function start() {
    frame = 0;
    if (stopped || observer || document.hidden || document.readyState !== "complete") return;
    if (comments.getAttribute("aria-busy") === "true" || !content.firstElementChild) return;
    if (content.getBoundingClientRect().height <= 0) return;
    if (document.fonts?.status === "loading") {
      void document.fonts.ready.then(schedule);
      return;
    }
    // Lazy images with reserved space need not load before the reader scrolls.
    for (const img of content.querySelectorAll("img")) {
      if (!img.complete && !img.offsetHeight) return;
    }
    waiting.disconnect();
    layout.disconnect();
    previousY = window.scrollY;
    previousTop = comments.getBoundingClientRect().top;
    observer = new IntersectionObserver((entries) => {
      intersecting = entries[entries.length - 1].isIntersecting;
      if (intersecting) check();
      else previousTop = comments.getBoundingClientRect().top;
    });
    observer.observe(comments);
    window.addEventListener("scroll", scroll, { passive: true });
  }

  function schedule() {
    if (!stopped && !observer && !frame) frame = requestAnimationFrame(start);
  }

  const waiting = new MutationObserver(schedule);
  const layout = new ResizeObserver(schedule);
  layout.observe(content);
  waiting.observe(comments, { attributeFilter: ["aria-busy"] });
  content.addEventListener("load", schedule, true);
  content.addEventListener("error", schedule, true);
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("load", schedule, { once: true });
  schedule();
  return cleanup;
}
