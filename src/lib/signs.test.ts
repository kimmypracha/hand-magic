import { describe, expect, it } from "vitest";
import { boltPath } from "../effects/lightning";
import { BurstDetector, handPose, HandSides, HoldDetector, SteadyPose, TwoHandZoom, ZOOM_MAX, ZOOM_MIN, type Pose } from "./gestures";
import { makeHand } from "./testHands";

describe("hand signs", () => {
  const signs: [Pose, string, Parameters<typeof makeHand>[1]][] = [
    ["open", "1111", {}], ["fist", "0000", { thumb: "folded" }], ["thumbsUp", "0000", { thumb: "up" }],
    ["point", "1000", { thumb: "folded" }], ["sword", "1100", { thumb: "folded", spread: -0.5 }], ["peace", "1100", { thumb: "folded", spread: 3 }],
    ["horns", "1001", { thumb: "folded" }], ["horns", "1001", { thumb: "out" }], ["three", "1110", { thumb: "folded" }],
    ["shaka", "0001", { thumb: "out" }], ["other", "0001", { thumb: "folded" }], ["gyan", "5111", { thumb: "index" }], ["other", "5555", {}],
  ];
  it.each(signs)("reads %s (%s)", (pose, bend, options) => {
    expect(handPose(makeHand(bend, options))).toBe(pose);
  });

  it("reads the same sign when the hand is turned or tilted", () => {
    for (const [pose, bend, options] of signs.filter(([p]) => p !== "thumbsUp" && p !== "gyan")) {
      for (const turned of [{ yaw: 0.9 }, { yaw: -0.9 }, { roll: 1.2 }, { roll: -0.8, yaw: 0.6 }]) expect(handPose(makeHand(bend, { ...options, ...turned }))).toBe(pose);
    }
  });

  it("ignores shapes a hand only passes through", () => {
    const s = new SteadyPose(110);
    s.update("open", 0); s.update("open", 120);
    expect(["three", "peace", "point"].map((p, i) => s.update(p as Pose, 150 + i * 33))).toEqual(["open", "open", "open"]);
    s.update("fist", 260);
    expect(s.update("fist", 380)).toBe("fist");
  });

  it("names hands by where they are on screen, and keeps the names when arms cross", () => {
    const s = new HandSides(), W = 1400, hand = (x: number) => ({ at: { x, y: 500 }, size: 100 });
    expect(s.update([hand(1000)], W, 0)).toEqual(["right"]); // alone, on the right half
    expect(new HandSides().update([hand(300)], W, 0)).toEqual(["left"]);
    expect(s.update([hand(1000), hand(400)], W, 33)).toEqual(["right", "left"]); // the new one takes the other side
    // The arms cross slowly: each hand is followed, so the right hand ends up on the left.
    let t = 33;
    for (let k = 1; k <= 12; k++) s.update(k % 2 ? [hand(1000 - k * 60), hand(400 + k * 60)] : [hand(400 + k * 60), hand(1000 - k * 60)], W, (t += 33));
    expect(s.update([hand(280), hand(1120)], W, (t += 33))).toEqual(["right", "left"]);
    // Both gone for a while: placed afresh by position.
    expect(s.update([hand(280), hand(1120)], W, t + 2000)).toEqual(["left", "right"]);
    // Two new hands in the same frame: the one on the right is the right hand, whatever the order.
    expect(new HandSides().update([hand(900), hand(500)], W, 0)).toEqual(["right", "left"]);
  });

  it("fires once per hold", () => {
    const d = new HoldDetector(400);
    expect([0, 200, 400, 800].map((t) => d.update(true, t))).toEqual([false, false, true, false]);
    d.update(false, 900);
    expect(d.update(true, 1000)).toBe(false);
    expect(d.update(true, 1400)).toBe(true);
  });
});

describe("two-hand zoom", () => {
  const at = (gap: number) => [{ x: 0, y: 0 }, { x: gap, y: 0 }];
  it("zooms with the gap, stays in range and continues from the last zoom", () => {
    const z = new TwoHandZoom();
    expect(z.update(at(200), 1)).toBe(1);
    expect(z.update(at(300), 1)).toBeCloseTo(1.5);
    expect(z.update(at(100), 1.5)).toBeCloseTo(0.5);
    expect(z.update([], 1.5)).toBe(1.5);
    expect(z.active).toBe(false);
    expect(z.update(at(100), 1.5)).toBe(1.5);
    expect(z.update(at(9000), 1.5)).toBe(ZOOM_MAX);
    expect(z.update(at(0), 1.5)).toBe(ZOOM_MIN);
  });
});

describe("shockwave", () => {
  it("bursts only when a held fist opens quickly", () => {
    const b = new BurstDetector(250, 500);
    expect(b.update("open", 0)).toBe(false);
    b.update("fist", 100); b.update("fist", 400);
    expect(b.update("other", 500)).toBe(false);
    expect(b.update("open", 600)).toBe(true);
    expect(b.update("open", 650)).toBe(false);
    b.update("fist", 1000); b.update("fist", 1300);
    expect(b.update("open", 2500)).toBe(false);
  });
});

describe("lightning", () => {
  it("joins both ends with a jagged path", () => {
    const a = { x: 0, y: 0 }, b = { x: 100, y: 0 };
    const path = boltPath(a, b, 0.2, 4);
    expect(path).toHaveLength(17);
    expect([path[0], path[16]]).toEqual([a, b]);
    expect(path.some((p) => p.y !== 0)).toBe(true);
  });
});
