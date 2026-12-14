export type ImageFrame = {
  width: number;
  height: number;
  fit: "cover" | "contain";
  x: number;
  y: number;
};

export const DEFAULT_FRAME: ImageFrame = {
  width: 800,
  height: 450,
  fit: "cover",
  x: 50,
  y: 50,
};

export const FRAME_LIMITS = {
  width: { min: 160, max: 800 },
  height: { min: 80, max: 600 },
  x: { min: 0, max: 100 },
  y: { min: 0, max: 100 },
};

export function normalizeFrame(
  input: Partial<Record<keyof ImageFrame, unknown>>,
): ImageFrame {
  function bounded(key: keyof typeof FRAME_LIMITS) {
    const { min, max } = FRAME_LIMITS[key];
    const value = input[key];
    return typeof value === "number" && Number.isFinite(value)
      ? Math.min(max, Math.max(min, Math.round(value)))
      : DEFAULT_FRAME[key];
  }

  return {
    width: bounded("width"),
    height: bounded("height"),
    fit: input.fit === "contain" ? "contain" : "cover",
    x: bounded("x"),
    y: bounded("y"),
  };
}

type Size = Pick<ImageFrame, "width" | "height">;
export type FrameGrip =
  | "pan"
  | "n"
  | "ne"
  | "e"
  | "se"
  | "s"
  | "sw"
  | "w"
  | "nw";

export function frameImageSize(frame: ImageFrame, natural: Size): Size {
  const fit = frame.fit === "contain" ? Math.min : Math.max;
  const scale = fit(frame.width / natural.width, frame.height / natural.height);
  return { width: natural.width * scale, height: natural.height * scale };
}

// Deltas are in article pixels, measured from the start of the gesture.
export function moveFrame(
  frame: ImageFrame,
  natural: Size,
  grip: FrameGrip,
  dx: number,
  dy: number,
): ImageFrame {
  if (grip === "pan") {
    const image = frameImageSize(frame, natural);
    // CSS object-position percentages refer to the signed free space.
    const xSpace = frame.width - image.width;
    const ySpace = frame.height - image.height;
    return normalizeFrame({
      ...frame,
      x: Math.abs(xSpace) < 0.5 ? frame.x : frame.x + (dx * 100) / xSpace,
      y: Math.abs(ySpace) < 0.5 ? frame.y : frame.y + (dy * 100) / ySpace,
    });
  }

  // Both edges move equally so that the frame stays centered in the article.
  const horizontal = grip.includes("e") ? 1 : grip.includes("w") ? -1 : 0;
  const vertical = grip.includes("s") ? 1 : grip.includes("n") ? -1 : 0;
  return normalizeFrame({
    ...frame,
    width: frame.width + 2 * horizontal * dx,
    height: frame.height + 2 * vertical * dy,
  });
}

// The blog's frontmatter writer supports scalar fields and arrays.
export function coverMetadata(frame: ImageFrame) {
  return {
    coverWidth: frame.width,
    coverHeight: frame.height,
    coverFit: frame.fit,
    coverX: frame.x,
    coverY: frame.y,
  };
}

export function isImageUrl(value: string) {
  if (/^\/(?![\/\\])/.test(value)) return true;
  try {
    return ["https:", "http:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}
