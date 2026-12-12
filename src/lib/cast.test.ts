import { describe, expect, it } from "vitest";
import { CastDetector, type SignHand } from "./cast";
import { handPose, type Pt, type Side } from "./gestures";
import { fitCircle } from "./rituals";
import { makeHand } from "./testHands";

type Options = NonNullable<Parameters<typeof makeHand>[1]>;
const hand = (bend: string, x: number, options: Options & { y?: number; side?: Side } = {}): SignHand => {
  const { y = 500, side = "right", ...rest } = options;
  const pts = makeHand(bend, { thumb: "folded", ...rest, at: { x, y } });
  return { pts, shape: pts, pose: handPose(pts), side };
};
const open = (x: number, o: Parameters<typeof hand>[2] = {}) => hand("1111", x, { thumb: "out", ...o });
const sword = (x: number) => hand("1100", x, { spread: -0.5 });
const hold = (n: number, ...hands: SignHand[]) => Array.from({ length: n }, () => hands);

/** Feed frames 33 ms apart and collect every spell that was cast. */
function play(frames: SignHand[][], d = new CastDetector(), from = 0) {
  return frames.map((f, i) => d.update(f, from + i * 33)?.spell).filter(Boolean);
}
const circle = (turns: number, r = 60, squash = 1, n = 22): Pt[] =>
  Array.from({ length: Math.round(turns * n) }, (_, i) => { const a = (i / n) * Math.PI * 2; return { x: 800 + Math.cos(a) * r, y: 500 + Math.sin(a) * r * squash }; });

describe("signs that are held", () => {
  it.each([
    ["orb", hand("5111", 500, { thumb: "index" })],
    ["shield", hand("1100", 500, { spread: 3 })],
    ["clones", hand("0001", 500, { thumb: "out" })],
  ])("casts %s once, after a hold", (spell, h) => {
    expect(play(hold(10, h))).toEqual([]);
    expect(play(hold(80, h))).toEqual([spell]);
  });

  it("shoots webs with one hand, and makes chaos magic with both", () => {
    const right = hand("1001", 700), left = hand("1001", 300, { side: "left" });
    expect(play(hold(45, right))).toEqual(["web", "web"]);
    expect(play([...hold(6, right), ...hold(60, right, left)])).toEqual(["chaos"]);
  });

  it("needs both fists on the wrong side for a pulse", () => {
    const fists = (r: number, l: number) => hold(40, hand("0000", r), hand("0000", l, { side: "left" }));
    expect(play(fists(400, 600))).toEqual(["pulse"]);
    expect(play(fists(600, 400))).toEqual([]);
  });

  it("does nothing for two different signs, or for a sign that flickers", () => {
    expect(play(hold(60, hand("1100", 700, { spread: 3 }), hand("0001", 300, { side: "left", thumb: "out" })))).toEqual([]);
    const flicker = Array.from({ length: 60 }, (_, i) => [i % 14 < 5 ? hand("1100", 500, { spread: 3 }) : hand("5555", 500)]);
    expect(play(flicker)).toEqual([]);
  });

  it("makes magic circles with both palms up, but not with one", () => {
    expect(play(hold(60, open(800), open(400, { side: "left" })))).toEqual(["circle"]);
    expect(play(hold(60, open(800)))).toEqual([]);
  });

  it("casts nothing else while a magic is playing", () => {
    const all = [hand("1100", 500, { spread: 3 }), hand("0001", 500, { thumb: "out" }), hand("5111", 500, { thumb: "index" }), hand("5511", 500, { thumb: "middle" }), open(500), sword(500), open(500)];
    for (const only of [null, "web", "blast", "time"] as const) {
      const d = new CastDetector();
      const cast = all.flatMap((h) => hold(25, h)).map((f, i) => d.update(f, i * 33, only)).filter(Boolean);
      expect(cast).toEqual([]);
      expect(d.charge).toBeNull();
    }
  });

  it("does not start the next magic with a sign that is still held from before", () => {
    const d = new CastDetector(), shaka = hand("0001", 500, { thumb: "out" });
    for (let i = 0; i < 20; i++) d.update([shaka], i * 33, null);
    expect(play(hold(60, shaka), d, 660)).toEqual([]);
    expect(play([...hold(8), ...hold(40, shaka)], d, 2700)).toEqual(["clones"]);
  });

  it("rests after an effect, so one sign cannot set off the next", () => {
    const shield = hand("1100", 500, { spread: 3 }), shaka = hand("0001", 500, { thumb: "out" });
    expect(play([...hold(25, shield), ...hold(25, shaka)])).toEqual(["shield"]);
    expect(play([...hold(25, shield), ...hold(60, shaka)])).toEqual(["shield", "clones"]);
  });
});

describe("the gauntlet and the snap", () => {
  const ready = hand("5511", 500, { thumb: "middle" });
  const worn = (frames: SignHand[][]) => { const d = new CastDetector(); return frames.map((f, i) => d.update(f, i * 33, "snap")?.spell).filter(Boolean); };

  it("calls the gauntlet with a raised right fist, held for a second", () => {
    expect(play(hold(40, hand("0000", 500)))).toEqual(["gauntlet"]);
    expect(play([...hold(20, hand("0000", 500)), ...hold(20, open(500))])).toEqual([]);
    expect(play(hold(60, hand("0000", 500, { side: "left" })))).toEqual([]);
    expect(play(hold(60, hand("0000", 500, { roll: Math.PI / 2 })))).toEqual([]); // a hand resting sideways
  });
  it("snaps with the gauntlet on, even into a fist", () => {
    const after = [hand("1011", 500), hand("0000", 500), open(500)];
    for (const h of after) expect(worn([...hold(14, ready), ...hold(8, h)])).toEqual(["snap"]);
    expect(worn([...hold(4, ready), ...hold(20, hand("1011", 500))])).toEqual([]); // not held
    expect(worn([...hold(14, ready), ...hold(3), ...hold(4, after[0])])).toEqual(["snap"]); // blurred for a moment
  });
  it("never snaps without the gauntlet", () => {
    expect(play([...hold(20, ready), ...hold(10, hand("1011", 500)), ...hold(20, ready), ...hold(10, open(500))])).not.toContain("snap");
  });
  it("is not set off by a fist, a pinch or an opening hand", () => {
    for (const h of [hand("0000", 500), hand("5111", 500, { thumb: "index" })]) expect(worn([...hold(12, h), ...hold(20, open(500))])).toEqual([]);
  });
});

describe("movements", () => {
  it("throws lightning from a sword seal, once", () => {
    expect(play([...hold(14, sword(500)), ...hold(3, hand("5555", 500)), ...hold(20, open(500))])).toEqual(["lightning"]);
    expect(play([...hold(4, sword(500)), ...hold(20, open(500))])).toEqual([]); // not held
    expect(play([...hold(14, sword(500)), ...hold(40, hand("5555", 500)), ...hold(5, open(500))])).toEqual([]); // too late
  });

  const two = (x: number, o: Parameters<typeof hand>[2] = {}) => hand("1100", x, { spread: 2, ...o }); // between a sword and a peace sign
  const swirl = (path: Pt[], left: SignHand | null = two(300, { side: "left" })) => path.map((p) => [two(p.x, { y: p.y }), ...(left ? [left] : [])]);

  it("finds the circle through an arc", () => {
    const found = fitCircle(circle(0.5))!;
    expect(found.radius).toBeCloseTo(60, 0);
    expect(found.at.x).toBeCloseTo(800, 0);
    expect(fitCircle(Array.from({ length: 10 }, (_, i) => ({ x: i * 9, y: i * 4 })))).toBeNull();
  });

  it("opens a portal when two fingers swirl while the other hand holds the ring", () => {
    expect(play(swirl(circle(1.8)))).toEqual(["portal"]);
    expect(play(swirl(circle(1.8).reverse()))).toEqual(["portal"]);
    const runUp = Array.from({ length: 12 }, (_, i) => ({ x: 1100 - i * 20, y: 500 }));
    expect(play(swirl([...runUp, ...circle(1.9)]))).toEqual(["portal"]);
    const blurred = swirl(circle(1.9)).map((f, i) => (i % 9 > 6 ? [hand("5555", f[0].pts[0].x, { y: f[0].pts[0].y }), f[1]] : f));
    expect(play(blurred)).toEqual(["portal"]);
  });

  it("opens no portal with one hand, one finger, a wave, a flat loop or half a circle", () => {
    expect(play(swirl(circle(2), null))).not.toContain("portal");
    expect(play(circle(2).map((p) => [hand("1000", p.x, { y: p.y }), hand("1000", 300, { side: "left" })]))).toEqual([]);
    const wave = Array.from({ length: 90 }, (_, i) => ({ x: 800 + Math.sin(i / 4) * 120, y: 500 }));
    for (const path of [wave, circle(2.5, 60, 0.15), circle(0.7), circle(4, 3)]) expect(play(swirl(path))).toEqual([]);
  });

  it("puts on the sling ring without a shield or lightning", () => {
    for (const spread of [-0.5, 2, 3]) expect(play([...hold(40, two(300, { side: "left", spread })), ...hold(40, two(300, { side: "left", spread }), two(800, { spread })), ...hold(20, open(800))])).toEqual([]);
  });

  it("parts praying hands into the mirror dimension, even if the camera loses them", () => {
    const pair = (dx: number, dy: number) => [open(500 + dx, { y: 500 - dy }), open(500 - dx, { y: 500 + dy, side: "left" })];
    const pray = hold(6, ...pair(30, 0)), apart = hold(6, ...pair(5, 220));
    expect(play([...pray, ...apart])).toEqual(["mirror"]);
    expect(play([...pray, ...hold(60), ...apart])).toEqual(["mirror"]);
    for (const [dx, dy] of [[180, 180], [150, 0]]) expect(play([...pray, ...hold(6, ...pair(dx, dy))])).toEqual([]);
    expect(play(apart)).toEqual([]);
  });

  it("spreads praying hands wide sideways into the Void", () => {
    const pair = (dx: number) => [open(500 + dx, { y: 500 }), open(500 - dx, { y: 500, side: "left" })];
    expect(play([...hold(6, ...pair(30)), ...hold(6, ...pair(210))])).toEqual(["void"]);
    expect(play(hold(30, ...pair(210)))).not.toContain("void"); // never together first
  });

  it("blasts when a still palm is pushed at the camera, not when it waves or drifts closer", () => {
    const grow = (n: number, to: number, dx = 0) => Array.from({ length: n }, (_, i) => [open(500 + dx * i, { size: 1 + ((to - 1) * i) / (n - 1) })]);
    expect(play([...hold(25, open(500)), ...grow(8, 1.7), ...hold(5, open(500, { size: 1.7 }))])).toEqual(["blast"]);
    expect(play(grow(90, 1.7))).toEqual([]);
    expect(play([...hold(25, open(500)), ...grow(8, 1.7, 40)])).toEqual([]);
  });
});

describe("the time circle", () => {
  /** Wrists together at the middle, one hand up and one down, turned by `roll`. */
  const flower = (roll: number, x = 500, y = 500, bend = "1111") => [
    hand(bend, x + 15 * Math.cos(roll), { y: y + 15 * Math.sin(roll), thumb: "out", roll: roll - 0.2 }),
    hand(bend, x - 15 * Math.cos(roll), { y: y - 15 * Math.sin(roll), thumb: "out", roll: roll + Math.PI - 0.6, side: "left" })];
  const turning = (to: number, n = 25) => Array.from({ length: n }, (_, i) => flower((to * i) / (n - 1)));

  it("is made by joined wrists that turn, either way", () => {
    expect(play(turning(1.6))).toEqual(["time"]);
    expect(play(turning(-1.6))).toEqual(["time"]);
    expect(play(hold(60, ...flower(0)))).toEqual([]);
    expect(play(turning(0.8))).toEqual([]);
  });
  it("is also made by moving the joined hands round in a circle", () => {
    expect(play(circle(1.3, 70).map((p) => flower(0, p.x, p.y)))).toEqual(["time"]);
  });
  it("goes on when the hands hide each other, or the tracker swaps them", () => {
    expect(play(turning(2).map((f, i) => (i > 8 && i < 18 ? [f[0]] : f)))).toEqual(["time"]);
    expect(play(turning(1.7).map((f, i) => (i % 10 > 5 ? [f[1], f[0]] : f)))).toEqual(["time"]);
  });
  it("is not made by praying hands, fists or hands apart", () => {
    const apart = (roll: number) => flower(roll).map((h, i) => ({ ...h, pts: h.pts.map((p) => ({ ...p, x: p.x + (i ? -150 : 150) })) }));
    const fists = turning(1.6).map((_, i) => flower(i / 15, 500, 500, "0000"));
    expect(play(fists)).not.toContain("time");
    expect(play(Array.from({ length: 25 }, (_, i) => apart(i / 15)))).toEqual([]);
    expect(play(Array.from({ length: 40 }, (_, i) => [open(530, { roll: i / 25 }), open(470, { roll: i / 25, side: "left" })]))).toEqual([]);
  });

  it("then follows one hand, stays when it closes, and does not jump when it returns", () => {
    const d = new CastDetector();
    expect(play(turning(1.6), d)).toEqual(["time"]);
    let now = 25 * 33;
    const run = (n: number, ...hands: SignHand[]) => { for (let i = 0; i < n; i++) d.update(hands, (now += 33), "time"); return d.time!.back; };
    expect(run(5, ...flower(1.6))).toBe(0);
    expect(run(15, open(500))).toBe(0);
    const half = run(1, open(500, { roll: -0.5 }));
    expect(half).toBeGreaterThan(0.3);
    expect(half).toBeLessThan(0.6);
    expect(run(5, hand("0000", 500, { roll: 0.3 }))).toBe(half);
    expect(run(15)).toBe(half);
    expect(run(1, open(500, { roll: 0.2 }))).toBeCloseTo(half, 5);
    expect(run(1, open(500, { roll: 0.7 }))).toBeCloseTo(0, 5);
    expect(run(1, open(500, { roll: -1.1 }))).toBe(1);
    d.update([], now + 33, null);
    expect(d.time).toBeNull();
  });
});
