// Shang-Chi: the Ten Rings. Fists together, then pulled apart, slides the rings on (five on each forearm).
// While they are on: punch to throw one, open the hand to call that arm's rings back, circle a fist to
// whirl them round it, and a fist pressed into the other palm (the kung fu salute) takes them off.
import { dist, handScale, palmCenter, type Pt, type Side } from "./gestures";
import type { SignHand } from "./cast";
import { Loop } from "./rituals";

const TAU = Math.PI * 2;
export const RINGS_PER_ARM = 5;
const closed = (h: SignHand) => h.pose === "fist" || h.pose === "thumbsUp";
const flat = (h: SignHand) => h.pose === "open" || h.pose === "other";

// ---- Putting them on ----

const TOGETHER = 1.9; // palms this many hand sizes apart, or closer, count as together
const APART = 3.8; // and this far apart puts the rings on
const TOGETHER_MS = 300;
const PULL_MS = 2500; // time allowed to pull the fists apart
const LOST_MS = 300; // a fist may be missed for this long

/** Both fists side by side, then pulled apart. Crossed fists are the vibranium pulse instead. */
export class RingsSuitUp {
  private since: number | null = null;
  private readyAt: number | null = null;
  private seen = -Infinity;
  private start = TOGETHER;
  /** While it is happening: where each wrist is, and how far along it is. */
  forming: { wrists: Partial<Record<Side, Pt>>; sizes: Partial<Record<Side, number>>; progress: number; at: Pt; ready: boolean } | null = null;

  get active() { return this.readyAt !== null; }
  reset() { this.since = this.readyAt = null; this.seen = -Infinity; this.forming = null; this.start = TOGETHER; }

  /** True once the rings are on. */
  update(hands: SignHand[], now: number): boolean {
    const right = hands.find((h) => h.side === "right"), left = hands.find((h) => h.side === "left");
    const both = !!right && !!left && closed(right) && closed(left);
    if (!both) {
      if (this.since !== null && now - this.seen > LOST_MS) this.reset();
      return false;
    }
    this.seen = now;
    const size = (handScale(right.pts) + handScale(left.pts)) / 2;
    const a = palmCenter(right.pts), b = palmCenter(left.pts), gap = dist(a, b) / size;
    const crossed = a.x < b.x - size * 0.5;
    if (crossed) { this.reset(); return false; }
    if (this.readyAt === null) {
      if (gap > TOGETHER) { this.since = null; return false; }
      this.since ??= now;
      if (now - this.since < TOGETHER_MS) return false;
      this.readyAt = now;
      this.start = Math.max(gap, 0.8);
    }
    if (now - this.readyAt > PULL_MS) { this.reset(); return false; }
    const progress = Math.min(1, Math.max(0, (gap - this.start) / (APART - this.start)));
    this.forming = {
      wrists: { right: right.pts[0], left: left.pts[0] }, sizes: { right: handScale(right.pts), left: handScale(left.pts) },
      progress, at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ready: true,
    };
    if (progress < 1) return false;
    this.reset();
    return true;
  }
}

// ---- Using them ----

export type Ring = {
  side: Side; x: number; y: number; vx: number; vy: number;
  /** Flying out, hanging in the air where it stopped, or flying home. */
  state: "out" | "hover" | "home";
  spin: number; born: number; size: number;
  trail: Pt[];
};

const PUNCH_WINDOW_MS = 160;
const PUNCH_SPEED = 13; // hand sizes per second, across the screen: faster than a fist going round in circles
const PUNCH_GROW = 1.28; // or the fist grows this much, coming at the camera
const PUNCH_AGAIN_MS = 320;
const THROW_SPEED = 2300; // pixels per second
const DRAG = 3.2;
const OPEN_MS = 140; // an open hand calls its rings back after this long
const SALUTE_MS = 700;
const WHIRL_MS = 3200;
const WHIRL_TURN = TAU * 1.1;

type Sample = { at: Pt; size: number; t: number };

/** Throwing, calling back and whirling the rings, for one player. */
export class TenRings {
  worn: Record<Side, number> = { left: RINGS_PER_ARM, right: RINGS_PER_ARM };
  thrown: Ring[] = [];
  /** Until when each arm's rings whirl round the fist. */
  whirl: Record<Side, number> = { left: 0, right: 0 };
  /** How far the fist-to-palm salute is held, 0 to 1. */
  salute = 0;
  /** Where the salute is being made, while it is. */
  saluteAt: Pt | null = null;
  private past: Record<Side, Sample[]> = { left: [], right: [] };
  private punchedAt: Record<Side, number> = { left: -Infinity, right: -Infinity };
  private openSince: Record<Side, number | null> = { left: null, right: null };
  private loops = { left: new Loop(), right: new Loop() };
  private saluteSince: number | null = null;
  /** Things that just happened, for sparks and sounds. Emptied by whoever reads them. */
  events: { kind: "throw" | "stop" | "catch" | "whirl"; at: Pt; side: Side }[] = [];

  reset() {
    this.worn = { left: RINGS_PER_ARM, right: RINGS_PER_ARM };
    this.thrown = [];
    this.whirl = { left: 0, right: 0 };
    this.salute = 0; this.saluteAt = null; this.saluteSince = null;
    this.past = { left: [], right: [] };
    this.openSince = { left: null, right: null };
    this.loops.left.reset(); this.loops.right.reset();
    this.events = [];
  }

  /** Call every frame. Returns true when the salute is complete: time to take the rings off. */
  update(hands: SignHand[], width: number, height: number, now: number, dt: number): boolean {
    for (const side of ["left", "right"] as const) {
      const h = hands.find((x) => x.side === side);
      if (!h) { this.past[side] = []; this.openSince[side] = null; this.loops[side].reset(); continue; }
      const size = handScale(h.pts), at = palmCenter(h.pts);
      if (closed(h)) {
        this.openSince[side] = null;
        this.punch(h, side, size, at, now);
        if (now > this.whirl[side]) this.circling(side, size, at, now);
      } else {
        this.past[side] = [];
        this.loops[side].reset();
        if (flat(h)) this.openSince[side] ??= now;
        if (this.openSince[side] !== null && now - this.openSince[side]! > OPEN_MS) this.callBack(side);
      }
    }
    this.fly(hands, width, height, now, dt);
    return this.saluting(hands, now);
  }

  /** A fist that shoots across the screen, or at the camera, throws a ring that way. */
  private punch(h: SignHand, side: Side, size: number, at: Pt, now: number) {
    const past = (this.past[side] = [...this.past[side].filter((s) => now - s.t <= PUNCH_WINDOW_MS), { at, size, t: now }]);
    if (past.length < 3 || now - this.punchedAt[side] < PUNCH_AGAIN_MS || !this.worn[side] || now < this.whirl[side]) return;
    const first = past[0], secs = (now - first.t) / 1000;
    if (secs < 0.05) return;
    const moved = dist(at, first.at), speed = moved / secs / first.size, grew = size / first.size;
    if (speed < PUNCH_SPEED && grew < PUNCH_GROW) return;
    // Across the screen it goes the way the fist went; at the camera, the way the knuckles point.
    const across = moved > first.size * 0.6;
    const dx = across ? at.x - first.at.x : h.pts[9].x - h.pts[0].x, dy = across ? at.y - first.at.y : h.pts[9].y - h.pts[0].y;
    const len = Math.hypot(dx, dy) || 1;
    this.worn[side]--;
    this.punchedAt[side] = now;
    this.past[side] = [];
    const from = h.pts[0];
    this.thrown.push({ side, x: from.x, y: from.y, vx: (dx / len) * THROW_SPEED, vy: (dy / len) * THROW_SPEED, state: "out", spin: Math.random() * TAU, born: now, size, trail: [] });
    this.events.push({ kind: "throw", at: { x: from.x, y: from.y }, side });
  }

  /** A fist going round in circles sends that arm's rings whirling round it. */
  private circling(side: Side, size: number, at: Pt, now: number) {
    const loop = this.loops[side];
    loop.add(at, size, now);
    if (Math.abs(loop.turn) < WHIRL_TURN || !loop.circle(size)) return;
    loop.reset();
    if (!this.worn[side]) return;
    this.whirl[side] = now + WHIRL_MS;
    this.past[side] = [];
    this.events.push({ kind: "whirl", at, side });
  }

  private callBack(side: Side) {
    for (const r of this.thrown) if (r.side === side && r.state !== "home") r.state = "home";
  }

  private fly(hands: SignHand[], width: number, height: number, now: number, dt: number) {
    for (const r of this.thrown) {
      r.spin += dt * (r.state === "hover" ? 2 : 14);
      if (r.state === "out") {
        const k = Math.exp(-dt * DRAG);
        r.vx *= k; r.vy *= k;
        r.x += r.vx * dt; r.y += r.vy * dt;
        // Bounce off the edges, so it stays on screen.
        const m = r.size * 0.8;
        if ((r.x < m && r.vx < 0) || (r.x > width - m && r.vx > 0)) r.vx = -r.vx;
        if ((r.y < m + 80 && r.vy < 0) || (r.y > height - m && r.vy > 0)) r.vy = -r.vy;
        if (Math.hypot(r.vx, r.vy) < 140) { r.state = "hover"; this.events.push({ kind: "stop", at: { x: r.x, y: r.y }, side: r.side }); }
      } else if (r.state === "hover") {
        r.vx = r.vy = 0;
        r.y += Math.sin(now / 420 + r.born) * 6 * dt; // hangs in the air, bobbing
      } else {
        const h = hands.find((x) => x.side === r.side);
        if (!h) { r.state = "hover"; continue; } // no arm to go back to
        const home = h.pts[0], d = dist(r, home) || 1, pace = Math.max(1800, Math.hypot(r.vx, r.vy));
        if (d < pace * dt + r.size * 0.4) { r.state = "out"; r.born = -1; continue; } // caught, removed below
        const pull = Math.min(1, dt * 9);
        r.vx += ((home.x - r.x) / d * pace - r.vx) * pull;
        r.vy += ((home.y - r.y) / d * pace - r.vy) * pull;
        r.x += r.vx * dt; r.y += r.vy * dt;
      }
      r.trail.push({ x: r.x, y: r.y });
      if (r.trail.length > (r.state === "hover" ? 1 : 14)) r.trail.shift();
    }
    for (const r of this.thrown.filter((x) => x.born === -1)) {
      this.worn[r.side] = Math.min(RINGS_PER_ARM, this.worn[r.side] + 1);
      this.events.push({ kind: "catch", at: { x: r.x, y: r.y }, side: r.side });
    }
    this.thrown = this.thrown.filter((x) => x.born !== -1);
  }

  /** One fist pressed into the other, open palm: the bow at the end of a fight. */
  private saluting(hands: SignHand[], now: number) {
    const fist = hands.find(closed), palm = hands.find(flat);
    const near = hands.length === 2 && fist && palm && dist(palmCenter(fist.pts), palmCenter(palm.pts)) < handScale(palm.pts) * 1.3;
    if (!near) { this.saluteSince = null; this.salute = 0; this.saluteAt = null; return false; }
    this.saluteSince ??= now;
    this.salute = Math.min(1, (now - this.saluteSince) / SALUTE_MS);
    this.saluteAt = palmCenter(palm.pts);
    return this.salute === 1;
  }
}
