import { describe, expect, it } from "vitest";
import type { SignHand } from "./cast";
import { handPose, type Side } from "./gestures";
import { RINGS_PER_ARM, RingsSuitUp, TenRings } from "./shangChi";
import { makeHand } from "./testHands";

const hand = (bend: string, x: number, y = 500, side: Side = "right", size = 1): SignHand => {
  const pts = makeHand(bend, { thumb: bend === "1111" ? "out" : "folded", at: { x, y }, size });
  return { pts, shape: pts, pose: handPose(pts), side };
};
const fist = (x: number, y = 500, side: Side = "right", size = 1) => hand("0000", x, y, side, size);
const open = (x: number, y = 500, side: Side = "right") => hand("1111", x, y, side);
const FRAME = 33;

describe("putting on the Ten Rings", () => {
  const pull = (gaps: number[], crossed = false) => {
    const s = new RingsSuitUp();
    return gaps.some((g, i) => s.update([fist(crossed ? 500 - g / 2 : 500 + g / 2), fist(crossed ? 500 + g / 2 : 500 - g / 2, 500, "left")], i * FRAME));
  };
  const together = Array(15).fill(110), apart = Array.from({ length: 20 }, (_, i) => 110 + i * 16);

  it("slides on when fists are held together, then pulled apart", () => {
    expect(pull([...together, ...apart])).toBe(true);
  });
  it("needs both steps, and fists that are not crossed", () => {
    expect(pull(apart)).toBe(false); // never together
    expect(pull(together.concat(Array(20).fill(150)))).toBe(false); // never apart
    expect(pull([...together, ...apart], true)).toBe(false); // crossed fists are the vibranium pulse
    const s = new RingsSuitUp();
    const hands = (g: number) => [open(500 + g / 2), open(500 - g / 2, 500, "left")];
    expect([...together, ...apart].some((g, i) => s.update(hands(g), i * FRAME))).toBe(false);
  });
});

describe("using the Ten Rings", () => {
  const W = 1440, H = 900;
  const run = (r: TenRings, frames: SignHand[][], from = 0) => {
    let done = false;
    frames.forEach((hands, i) => { done = r.update(hands, W, H, from + i * FRAME, FRAME / 1000) || done; });
    return done;
  };

  it("throws a ring with a punch across the screen, or at the camera", () => {
    const r = new TenRings();
    run(r, [...Array(5).fill([fist(500)]), ...Array.from({ length: 6 }, (_, i) => [fist(500 + i * 70)])]);
    expect(r.worn.right).toBe(RINGS_PER_ARM - 1);
    expect(r.thrown).toHaveLength(1);
    expect(r.thrown[0].vx).toBeGreaterThan(0);
    const r2 = new TenRings();
    run(r2, [...Array(5).fill([fist(500)]), ...Array.from({ length: 6 }, (_, i) => [fist(500, 500, "right", 1 + i * 0.12)])]);
    expect(r2.worn.right).toBe(RINGS_PER_ARM - 1);
  });

  it("does not throw while the fist is still, drifting, or circling", () => {
    const r = new TenRings();
    run(r, [...Array(30).fill([fist(500)]), ...Array.from({ length: 40 }, (_, i) => [fist(500 + i * 5)])]);
    run(r, Array.from({ length: 60 }, (_, i) => [fist(700 + Math.cos(i / 5) * 150, 500 + Math.sin(i / 5) * 150)]), 5000);
    expect(r.worn.right).toBe(RINGS_PER_ARM);
  });

  it("whirls the rings round a fist that goes in circles", () => {
    const r = new TenRings();
    run(r, Array.from({ length: 60 }, (_, i) => [fist(700 + Math.cos(i / 5) * 150, 500 + Math.sin(i / 5) * 150)]));
    expect(r.whirl.right).toBeGreaterThan(0);
  });

  it("stops a thrown ring in the air, then an open hand calls it home", () => {
    const r = new TenRings();
    run(r, [...Array(5).fill([fist(400)]), ...Array.from({ length: 6 }, (_, i) => [fist(400 + i * 70)])]);
    run(r, Array(60).fill([fist(400)]), 400);
    expect(r.thrown[0].state).toBe("hover");
    run(r, Array(60).fill([open(400)]), 3000);
    expect(r.thrown).toHaveLength(0);
    expect(r.worn.right).toBe(RINGS_PER_ARM);
  });

  it("comes off with a fist pressed into the other palm", () => {
    const r = new TenRings();
    expect(run(r, Array(30).fill([fist(520, 520), open(480, 500, "left")]))).toBe(true);
    expect(run(new TenRings(), Array(30).fill([fist(800), open(400, 500, "left")]))).toBe(false);
  });
});
