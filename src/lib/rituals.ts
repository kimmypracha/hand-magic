// The two sorcerer gestures that are movements of both hands: the sling ring (two fingers on each hand,
// swirling) and the Eye of Agamotto (wrists together, turned, then time follows one hand).
import { dist, handScale, palmCenter, straightness, type Hand, type Pt, type Side } from "./gestures";
import type { SignHand } from "./cast";

const TAU = Math.PI * 2;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const middle = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const direction = (h: Hand) => Math.atan2(h[9].y - h[0].y, h[9].x - h[0].x);
const closed = (h: SignHand) => h.pose === "fist" || h.pose === "thumbsUp";

/** Index and middle finger up, the others down. Together or apart does not matter. */
export const twoFingers = (h: SignHand) =>
  straightness(h.shape, 0) > 0.8 && straightness(h.shape, 1) > 0.8 && straightness(h.shape, 2) < 0.79 && straightness(h.shape, 3) < 0.79;

/** The circle that fits these points best, and how far off they are, as a part of its radius. */
export function fitCircle(pts: Pt[]): { at: Pt; radius: number; error: number } | null {
  const n = pts.length;
  if (n < 5) return null;
  const mx = pts.reduce((t, p) => t + p.x, 0) / n, my = pts.reduce((t, p) => t + p.y, 0) / n;
  let uu = 0, vv = 0, uv = 0, uz = 0, vz = 0;
  for (const p of pts) {
    const u = p.x - mx, v = p.y - my, z = u * u + v * v;
    uu += u * u; vv += v * v; uv += u * v; uz += u * z; vz += v * z;
  }
  const det = uu * vv - uv * uv;
  if (det < 1e-3 * uu * vv || !det) return null; // a straight line
  const at = { x: mx + (uz * vv - vz * uv) / (2 * det), y: my + (vz * uu - uz * uv) / (2 * det) };
  const radius = pts.reduce((t, p) => t + dist(p, at), 0) / n;
  return { at, radius, error: pts.reduce((t, p) => t + Math.abs(dist(p, at) - radius), 0) / n / radius };
}

/** Adds up how far a point has gone round, by how its direction of travel turns. */
export class Loop {
  turn = 0;
  private path: (Pt & { turn: number })[] = [];
  private heading: number | null = null;
  private movedAt = -Infinity;

  reset() { this.turn = 0; this.path = []; this.heading = null; this.movedAt = -Infinity; }

  add(p: Pt, size: number, now: number): void {
    const last = this.path[this.path.length - 1];
    if (last && now - this.movedAt > 700) { this.reset(); return this.add(p, size, now); } // stopped: start again
    if (!last) { this.path.push({ x: p.x, y: p.y, turn: 0 }); this.movedAt = now; return; }
    if (dist(last, p) < size * 0.1) return; // trembling
    const heading = Math.atan2(p.y - last.y, p.x - last.x);
    if (this.heading !== null) {
      const d = wrap(heading - this.heading);
      this.turn = Math.abs(d) > 2 ? this.turn * 0.4 : this.turn + d; // going back is not going round
    }
    this.heading = heading;
    this.movedAt = now;
    this.path.push({ x: p.x, y: p.y, turn: this.turn });
    while (this.path.length > 60) this.path.shift();
  }

  /** The circle of the last time round, or null while it is not round or too small. */
  circle(size: number) {
    const found = fitCircle(this.path.filter((p) => Math.abs(this.turn - p.turn) < TAU));
    return found && found.error < 0.22 && found.radius > size * 0.28 ? found : null;
  }
}

export type Swirling = { at: Pt; radius: number; angle: number; way: 1 | -1; progress: number };

/** Two fingers up on both hands, one of them drawing circles in the air. */
export class SlingRing {
  private loops = { left: new Loop(), right: new Loop() };
  private seen = -Infinity;
  private at: Pt | null = null;
  private radius = 0;
  /** The sign is there, whether or not a hand is moving yet. */
  ready = false;
  /** The circle so far. */
  trace: Swirling | null = null;

  reset() { this.loops.left.reset(); this.loops.right.reset(); this.seen = -Infinity; this.ready = false; this.trace = this.at = null; }

  /** True when the circle is complete. */
  update(hands: SignHand[], now: number): boolean {
    const both = hands.length === 2;
    if (both && hands.every(twoFingers)) this.seen = now;
    // Moving fingers blur, so once it has begun only a clearly different hand ends it at once.
    else if (now - this.seen > 450 || hands.some((h) => h.pose === "open" || closed(h))) { this.reset(); return false; }
    this.ready = true;
    // A blurred hand has its fingertips in the wrong place, so leave those frames out.
    for (const h of hands) if (twoFingers(h)) this.loops[h.side].add(middle(h.pts[8], h.pts[12]), handScale(h.pts), now);
    // The right hand does it in the films, but the tracker may swap the names.
    const side: Side = Math.abs(this.loops.left.turn) > Math.abs(this.loops.right.turn) + 1 ? "left" : "right";
    const hand = hands.find((h) => h.side === side), loop = this.loops[side];
    if (!hand) return false;
    const found = Math.abs(loop.turn) > 2 ? loop.circle(handScale(hand.pts)) : null;
    if (!found) { if (Math.abs(loop.turn) < 1.5) this.trace = this.at = null; return false; }
    const k = this.at ? 0.15 : 1, was = this.at ?? found.at;
    this.at = { x: was.x + (found.at.x - was.x) * k, y: was.y + (found.at.y - was.y) * k };
    this.radius += (found.radius - this.radius) * k;
    const tip = middle(hand.pts[8], hand.pts[12]), progress = Math.min(1, Math.abs(loop.turn) / (TAU * 1.5));
    this.trace = { at: this.at, radius: this.radius, angle: Math.atan2(tip.y - this.at.y, tip.x - this.at.x), way: loop.turn > 0 ? 1 : -1, progress };
    return progress === 1;
  }
}

/** Wrists touching while the hands point different ways, like a flower. Praying hands point the same way. */
export function wristsJoined(hands: SignHand[]): boolean {
  if (hands.length < 2 || hands.some(closed)) return false;
  const [a, b] = hands.map((h) => h.pts);
  return dist(a[0], b[0]) < ((handScale(a) + handScale(b)) / 2) * 0.95 && Math.abs(wrap(direction(a) - direction(b))) > 0.85;
}

/** How far the joined hands turn to make the circle, or once round if the arms move in a circle instead. */
const SEAL_TURN = 1.3;

/** Wrists together and turned: a green circle grows around them. */
export class TimeSeal {
  private since: number | null = null;
  private seen = -Infinity;
  private last: { angle: number; hands: number } | null = null;
  private turned = 0;
  private loop = new Loop();
  /** `turn` is how far the hands have turned, `progress` how complete the circle is. */
  forming: { at: Pt; size: number; turn: number; progress: number } | null = null;

  get active() { return this.since !== null; }
  reset() { this.since = null; this.seen = -Infinity; this.last = null; this.turned = 0; this.loop.reset(); this.forming = null; }

  /** True when the circle is complete. */
  update(hands: SignHand[], now: number): boolean {
    const joined = wristsJoined(hands), was = this.forming;
    if (joined) { this.since ??= now; this.seen = now; }
    else if (this.since === null) return false;
    // Touching hands hide each other: go on with the one that can still be seen, or wait for a moment.
    else if (now - this.seen > 1200 || (hands.length === 2 && now - this.seen > 250) || hands.some(closed)) { this.reset(); return false; }
    if (!hands.length || (!joined && hands.length === 2)) return false;

    const size = hands.reduce((t, h) => t + handScale(h.pts), 0) / hands.length;
    const at = joined ? middle(hands[0].pts[0], hands[1].pts[0]) : { x: hands[0].pts[0].x, y: hands[0].pts[0].y };
    if (!joined && was && dist(at, was.at) > size * 1.6) return false;
    const a = palmCenter(hands[0].pts), angle = joined ? Math.atan2(a.y - palmCenter(hands[1].pts).y, a.x - palmCenter(hands[1].pts).x) : direction(hands[0].pts);
    if (this.last?.hands === hands.length) {
      // As a line without a front or back, so it does not matter when the tracker swaps the hands.
      let d = wrap(angle - this.last.angle);
      if (d > Math.PI / 2) d -= Math.PI; else if (d < -Math.PI / 2) d += Math.PI;
      if (Math.abs(d) < 0.7) this.turned += d;
    }
    this.last = { angle, hands: hands.length };
    this.loop.add(at, size, now);
    const round = Math.abs(this.loop.turn) > 2 && this.loop.circle(size) ? Math.abs(this.loop.turn) / (TAU * 0.95) : 0;
    const progress = Math.min(1, Math.max(was?.progress ?? 0, Math.abs(this.turned) / SEAL_TURN, round));
    this.forming = { at, size, turn: this.turned, progress };
    return progress === 1 && now - this.since! > 350;
  }
}

const FULL_TURN = 1.2; // radians the hand turns to go all the way back
const STILL = 0.1; // holding still stays where you are

/** Time follows one open hand, like a dial. Closing or lowering it leaves time where it is. */
export class TimeDial {
  back = 0;
  private side: Side | null = null;
  private from = 0;
  private way = 1;
  private seen = -Infinity;
  private apartAt = -Infinity;
  hand: Hand | null = null;

  constructor(public at: Pt, public size: number) {}

  update(hands: SignHand[], now: number) {
    // Until the hands part, the circle stays around both.
    if (this.side === null && (wristsJoined(hands) || this.apartAt === -Infinity)) {
      this.apartAt = now;
      if (hands.length === 2) this.at = middle(hands[0].pts[0], hands[1].pts[0]);
    }
    if (now - this.apartAt < 300) return;
    const usable = hands.filter((h) => (h.side === this.side ? !closed(h) : h.pose === "open"));
    const h = usable.find((x) => x.side === this.side) ?? (now - this.seen > 300 ? usable.find((x) => x.side === "right") ?? usable[0] : undefined);
    if (!h) return;
    const angle = direction(h.pts);
    // A hand that comes back takes over from where time stands, so nothing jumps.
    if (h.side !== this.side || now - this.seen > 300) this.from = angle - this.way * (this.back ? this.back * FULL_TURN + STILL : 0);
    this.side = h.side;
    this.seen = now;
    const turn = wrap(angle - this.from);
    if (Math.abs(turn) > STILL) this.way = Math.sign(turn);
    this.back = Math.min(1, Math.max(0, Math.abs(turn) - STILL) / FULL_TURN);
    this.hand = h.pts;
    this.at = palmCenter(h.pts);
    this.size = handScale(h.pts);
  }
}
