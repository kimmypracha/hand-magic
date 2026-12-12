import { describe, expect, it } from "vitest";
import { coverFit, PinchDetector, pinchRatio, toScreen, type Hand } from "./gestures";

// A simple hand: wrist at (0.5, 0.9), middle knuckle 0.2 above, thumb and index tips placed per test.
function hand(thumb: [number, number], index: [number, number]): Hand {
  const h: Hand = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.6 }));
  h[0] = { x: 0.5, y: 0.9 };
  h[9] = { x: 0.5, y: 0.7 };
  h[4] = { x: thumb[0], y: thumb[1] };
  h[8] = { x: index[0], y: index[1] };
  return h;
}

describe("pinch", () => {
  it("measures the gap relative to hand size", () => {
    expect(pinchRatio(hand([0.45, 0.6], [0.47, 0.6]))).toBeCloseTo(0.1);
    expect(pinchRatio(hand([0.4, 0.6], [0.56, 0.6]))).toBeCloseTo(0.8);
  });

  it("uses hysteresis so the edge does not flicker", () => {
    const p = new PinchDetector(0.3, 0.45);
    expect(p.update(hand([0.45, 0.6], [0.52, 0.6])).pinching).toBe(false); // 0.35: not yet
    expect(p.update(hand([0.45, 0.6], [0.5, 0.6])).started).toBe(true); // 0.25: starts
    expect(p.update(hand([0.45, 0.6], [0.52, 0.6])).pinching).toBe(true); // 0.35: still held
    expect(p.update(hand([0.4, 0.6], [0.5, 0.6])).ended).toBe(true); // 0.5: released
    expect(p.update(null).pinching).toBe(false);
  });
});

describe("cover and mirroring", () => {
  it("covers a wide screen with a 16:9 video and mirrors x", () => {
    const c = coverFit(1280, 720, 1600, 1000);
    expect(c.dw).toBeCloseTo(1777.78, 1);
    expect(c.dh).toBeCloseTo(1000);
    const left = toScreen({ x: 0, y: 0.5 }, c);
    const right = toScreen({ x: 1, y: 0.5 }, c);
    expect(left.x).toBeGreaterThan(right.x);
    expect(left.y).toBeCloseTo(500);
  });
});
