import { expect, it } from "vitest";
import { clusterPins } from "@/components/posts/comment-pins";

const pins = (...positions: number[]) => positions.map((top, id) => ({ top, id }));

it("sorts pins and prevents long chains from collapsing an entire article", () => {
  const groups = clusterPins(pins(90, 0, 60, 30, 60), false);
  expect(groups.map(({ top, pins }) => [top, pins.length])).toEqual([
    [0, 2],
    [60, 3],
  ]);
});

it("separates after a wider gap than the merge threshold on both layouts", () => {
  for (const [mobile, gap] of [
    [false, 40],
    [true, 48],
  ] as const) {
    const merged = clusterPins(pins(0, gap - 1), mobile);
    expect(merged).toHaveLength(1);
    expect(clusterPins(pins(0, gap + 7), mobile, merged)).toHaveLength(1);
    const split = clusterPins(pins(0, gap + 8), mobile, merged);
    expect(split).toHaveLength(2);
    expect(clusterPins(pins(0, gap), mobile, split)).toHaveLength(2);
  }
});

it("keeps a separate target for every original comment as widths change", () => {
  const input = pins(12, 12, 56);
  const desktop = clusterPins(input, false);
  expect(desktop).toHaveLength(2);
  const mobile = clusterPins(input, true, desktop);
  expect(mobile).toHaveLength(1);
  expect(mobile[0].pins).toEqual(input);
});
