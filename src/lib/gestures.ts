// Pure gesture math on MediaPipe hand landmarks. No DOM, so it is easy to test.
// Landmark indices: 0 wrist, 4 thumb tip, 8 index tip, 9 middle knuckle, 12 middle tip.

export type Pt = { x: number; y: number; z?: number };
export type Hand = Pt[];

export const LM = { WRIST: 0, THUMB_TIP: 4, INDEX_TIP: 8, MIDDLE_MCP: 9, MIDDLE_TIP: 12 } as const;

/** Bones to draw a hand skeleton. */
export const HAND_BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Hand size (wrist to middle knuckle), so thresholds work near or far from the camera. */
export const handScale = (h: Hand) => dist(h[LM.WRIST], h[LM.MIDDLE_MCP]) || 1e-6;

/** Thumb-to-index gap relative to hand size: about 0.1 when pinched, 0.6+ when open. */
export const pinchRatio = (h: Hand) => dist(h[LM.THUMB_TIP], h[LM.INDEX_TIP]) / handScale(h);

/** Midpoint of thumb and index tips: where a pinch "holds" things. */
export const pinchPoint = (h: Hand): Pt => ({
  x: (h[LM.THUMB_TIP].x + h[LM.INDEX_TIP].x) / 2,
  y: (h[LM.THUMB_TIP].y + h[LM.INDEX_TIP].y) / 2,
});

/** Centre of thumb, index and middle tips: where a held orb sits. */
export const fingertipCenter = (h: Hand): Pt => ({
  x: (h[LM.THUMB_TIP].x + h[LM.INDEX_TIP].x + h[LM.MIDDLE_TIP].x) / 3,
  y: (h[LM.THUMB_TIP].y + h[LM.INDEX_TIP].y + h[LM.MIDDLE_TIP].y) / 3,
});

/**
 * Pinch with hysteresis: it starts below `on` and only ends above `off`,
 * so a hand hovering at the edge does not flicker between states.
 */
export class PinchDetector {
  pinching = false;
  constructor(private on = 0.3, private off = 0.45) {}
  update(h: Hand | null): { pinching: boolean; started: boolean; ended: boolean } {
    const was = this.pinching;
    if (!h) this.pinching = false;
    else {
      const r = pinchRatio(h);
      this.pinching = was ? r < this.off : r < this.on;
    }
    return { pinching: this.pinching, started: !was && this.pinching, ended: was && !this.pinching };
  }
}

/** How a video of size vw x vh is laid out to cover a box of cw x ch (like CSS object-fit: cover). */
export type Cover = { ox: number; oy: number; dw: number; dh: number };
export function coverFit(vw: number, vh: number, cw: number, ch: number): Cover {
  if (!vw || !vh) return { ox: 0, oy: 0, dw: cw, dh: ch };
  const s = Math.max(cw / vw, ch / vh);
  return { dw: vw * s, dh: vh * s, ox: (cw - vw * s) / 2, oy: (ch - vh * s) / 2 };
}

/** Normalised landmark -> screen pixels, mirrored so it moves like a mirror. */
export const toScreen = (p: Pt, c: Cover): Pt => ({ x: c.ox + (1 - p.x) * c.dw, y: c.oy + p.y * c.dh });

/** Exponential smoothing for jittery points. */
export const smooth = (prev: Pt, next: Pt, k = 0.35): Pt => ({
  x: prev.x + (next.x - prev.x) * k,
  y: prev.y + (next.y - prev.y) * k,
});

// ---- Hand signs and two-hand zoom ----

/** Knuckle, two joints and tip of the index, middle, ring and little fingers. */
const FINGERS = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];

export type Pose = "open" | "fist" | "point" | "peace" | "sword" | "gyan" | "horns" | "thumbsUp" | "shaka" | "three" | "other";

/** Which fingers are straight in each sign: index, middle, ring, little. */
const SIGNS: [Pose, string][] = [["open", "1111"], ["point", "1000"], ["horns", "1001"], ["three", "1110"]];

const dist3 = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));

/** 1 for a straight finger, about 0.4 for a curled one: knuckle to tip, compared with the length of its bones. */
export function straightness(h: Hand, finger: number): number {
  const [k, a, b, t] = FINGERS[finger].map((i) => h[i]);
  return dist3(k, t) / (dist3(k, a) + dist3(a, b) + dist3(b, t) || 1e-6);
}

/**
 * Names the sign a hand is making. `shape` is the hand in 3D, so it does not matter how the hand
 * is turned; `screen` is where it is in the picture. Half-bent fingers fit no sign on purpose:
 * no effect is better than the wrong one.
 */
export function handPose(shape: Hand, screen: Hand = shape): Pose {
  const size = dist3(shape[0], shape[9]) || 1e-6;
  const gap = (a: number, b: number) => dist3(shape[a], shape[b]) / size;
  const fingers = FINGERS.map((_, i) => { const s = straightness(shape, i); return s > 0.835 ? "1" : s < 0.755 ? "0" : "?"; }).join("");
  const thumbOut = gap(4, 5) > 0.55 && gap(4, 13) > 0.8;

  if (fingers === "0000") {
    const rise = (screen[5].y - screen[4].y) / handScale(screen);
    return thumbOut && rise > 0.5 ? "thumbsUp" : "fist";
  }
  if (fingers === "0001") return thumbOut ? "shaka" : "other";
  // Gyan mudra: the thumb touches the index and not the middle finger, and the other three are straight.
  const touching = pinchRatio(screen) < 0.35 && gap(4, 8) < 0.6;
  if (touching) return fingers.endsWith("111") && gap(4, 8) < gap(4, 12) * 0.7 ? "gyan" : "other";
  if (fingers === "1100") {
    // Fingertips as far apart as the knuckles is the sword seal, twice as far is a peace sign. In
    // between is neither. Measured in photos of real hands: 1.1 when together, 1.9 to 2.0 in a V.
    const spread = dist(screen[8], screen[12]) / Math.max(dist(screen[5], screen[9]), handScale(screen) * 0.1);
    return spread < 1.4 ? "sword" : spread > 1.65 ? "peace" : "other";
  }
  return SIGNS.find(([, pattern]) => pattern === fingers)?.[0] ?? "other";
}

/** Waits until a sign has been the same for a moment, so a hand changing shape does not flash through others. */
export class SteadyPose {
  private pose: Pose | null = null;
  private next: Pose | null = null;
  private since = 0;
  constructor(private ms = 110) {}
  update(pose: Pose | null, now: number): Pose {
    if (pose !== this.next) { this.next = pose; this.since = now; }
    if (now - this.since >= this.ms) this.pose = pose;
    return this.pose ?? "other";
  }
}

/** Middle of the palm. */
export const palmCenter = (h: Hand): Pt => {
  const ids = [0, 5, 9, 13, 17];
  return { x: ids.reduce((t, i) => t + h[i].x, 0) / ids.length, y: ids.reduce((t, i) => t + h[i].y, 0) / ids.length };
};

export type Side = "left" | "right";

const TRACK_MS = 400; // a hand lost for longer than this is placed afresh
const TRACK_REACH = 3; // hand sizes a hand may move between two frames and still be the same one

/**
 * Which of the player's hands each one is, from where it is on screen rather than from the tracker's
 * left/right labels, which are often wrong. The picture is mirrored, so the right hand starts on the
 * right. After that each hand is followed as it moves, so crossed arms keep their names.
 */
export class HandSides {
  /** `v`: how fast it was moving, in pixels per millisecond, so hands passing each other are not swapped. */
  private tracks: { side: Side; at: Pt; v: Pt; size: number; seen: number }[] = [];

  /** `hands`: palm centres and sizes in screen pixels. `width`: the screen width. */
  update(hands: { at: Pt; size: number }[], width: number, now: number): Side[] {
    const live = this.tracks.filter((t) => now - t.seen < TRACK_MS);
    const sides: (Side | null)[] = hands.map(() => null);
    // Closest pairs first, so two hands near each other are not mixed up.
    const ahead = (t: (typeof live)[number]) => ({ x: t.at.x + t.v.x * (now - t.seen), y: t.at.y + t.v.y * (now - t.seen) });
    const pairs = hands.flatMap((h, i) => live.map((t, j) => ({ i, j, d: dist(h.at, ahead(t)) / Math.max(h.size, t.size) })))
      .filter((p) => p.d < TRACK_REACH).sort((a, b) => a.d - b.d);
    const usedTrack = new Set<number>();
    for (const p of pairs) {
      if (sides[p.i] || usedTrack.has(p.j) || sides.includes(live[p.j].side)) continue;
      sides[p.i] = live[p.j].side;
      usedTrack.add(p.j);
    }
    // New hands: next to a known one they take the other side; otherwise the side of the screen they are on.
    const order = hands.map((_, i) => i).sort((a, b) => hands[a].at.x - hands[b].at.x);
    for (const i of order) {
      if (sides[i]) continue;
      const taken = sides.find(Boolean);
      if (taken) sides[i] = taken === "right" ? "left" : "right";
      else if (hands.length === 2) sides[i] = i === order[0] ? "left" : "right";
      else sides[i] = hands[i].at.x > width / 2 ? "right" : "left";
    }
    this.tracks = [
      ...hands.map((h, i) => {
        const was = live.find((t) => t.side === sides[i]), dt = was ? Math.max(1, now - was.seen) : 1;
        const v = was ? { x: was.v.x * 0.5 + ((h.at.x - was.at.x) / dt) * 0.5, y: was.v.y * 0.5 + ((h.at.y - was.at.y) / dt) * 0.5 } : { x: 0, y: 0 };
        return { side: sides[i]!, at: h.at, v, size: h.size, seen: now };
      }),
      ...live.filter((t) => !sides.includes(t.side)), // a hand out of sight for a moment keeps its place
    ];
    return sides as Side[];
  }
}

/** Fires when a closed fist springs open: hold it for `hold` ms, then open within `open` ms. */
export class BurstDetector {
  private fistSince: number | null = null;
  private readyUntil = -Infinity;
  constructor(private hold = 250, private open = 500) {}
  update(pose: Pose | null, now: number): boolean {
    if (pose === "fist") {
      this.fistSince ??= now;
      if (now - this.fistSince >= this.hold) this.readyUntil = now + this.open;
      return false;
    }
    this.fistSince = null;
    if (pose !== "open" || now > this.readyUntil) return false;
    this.readyUntil = -Infinity;
    return true;
  }
}

/** Fires once when a sign has been held for `ms`, then waits for it to be released. */
export class HoldDetector {
  private since: number | null = null;
  private fired = false;
  constructor(private ms = 450) {}
  update(active: boolean, now: number): boolean {
    if (!active) { this.since = null; this.fired = false; return false; }
    this.since ??= now;
    if (this.fired || now - this.since < this.ms) return false;
    this.fired = true;
    return true;
  }
}

export const ZOOM_MIN = 0.4;
export const ZOOM_MAX = 3;
export const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

/** Pinch with both hands, then pull apart to zoom in or push together to zoom out. */
export class TwoHandZoom {
  private start: { gap: number; zoom: number } | null = null;
  get active() { return this.start !== null; }
  /** `points` are the pinch points of every pinching hand. Returns the new zoom. */
  update(points: Pt[], zoom: number): number {
    if (points.length < 2) { this.start = null; return zoom; }
    const gap = Math.max(dist(points[0], points[1]), 20);
    this.start ??= { gap, zoom };
    return clampZoom((this.start.zoom * gap) / this.start.gap);
  }
}
