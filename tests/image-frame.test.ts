import { describe, expect, it } from "vitest";
import { DEFAULT_FRAME, frameImageSize, moveFrame } from "@/lib/image-frame";

const natural = { width: 1000, height: 1000 };
const frame = { ...DEFAULT_FRAME, width: 600, height: 400 };

describe("interactive frame", () => {
  it("keeps the center fixed and ignores movement perpendicular to a side", () => {
    expect(moveFrame(frame, natural, "w", 25, -60)).toEqual({
      ...frame,
      width: 550,
    });
    expect(moveFrame(frame, natural, "se", 25, -60)).toEqual({
      ...frame,
      width: 650,
      height: 280,
    });
  });

  it("allows portrait frames and limits extreme drags", () => {
    expect(moveFrame(frame, natural, "nw", 900, -900)).toEqual({
      ...frame,
      width: 160,
      height: 600,
    });
    expect(moveFrame(frame, natural, "se", 900, -900)).toEqual({
      ...frame,
      width: 800,
      height: 80,
    });
  });

  it("pans a cropped image along the overflowing axis without exposing blank space", () => {
    expect(frameImageSize(frame, natural)).toEqual({ width: 600, height: 600 });
    expect(moveFrame(frame, natural, "pan", 40, 50)).toEqual({
      ...frame,
      y: 25,
    });
    expect(moveFrame(frame, natural, "pan", 0, -500).y).toBe(100);
  });

  it("moves the full image into available padding in contain mode", () => {
    const full = { ...frame, fit: "contain" as const };
    expect(frameImageSize(full, natural)).toEqual({ width: 400, height: 400 });
    expect(moveFrame(full, natural, "pan", 50, 20)).toEqual({ ...full, x: 75 });
  });
});
