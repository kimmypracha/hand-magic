// The one place that decides which effect a hand sign or movement sets off.
// Only one thing can happen at a time: a sign must be held while a ring fills, then the hands
// rest for a moment before the next sign counts.
import { dist, handScale, palmCenter, pinchRatio, straightness, type Hand, type Pose, type Pt, type Side } from "./gestures";
import { SlingRing, TimeDial, TimeSeal, twoFingers, wristsJoined } from "./rituals";
import { RingsSuitUp } from "./shangChi";

export type CastName = "circle" | "lightning" | "orb" | "portal" | "mirror" | "web" | "chaos" | "shield" | "clones" | "pulse" | "gauntlet" | "snap" | "blast" | "time" | "rings" | "void";
export type Cast = { spell: CastName; at: Pt; hand: Hand; radius?: number };
export type SignHand = { pts: Hand; shape: Hand; pose: Pose; side: Side };

type Sign = "circle" | "lightning" | "orb" | "web" | "chaos" | "shield" | "clones" | "pulse" | "gauntlet" | "snap";

/** How long each sign is held before it counts. */
const HOLD_MS: Record<Sign, number> = { circle: 800, lightning: 350, orb: 600, web: 550, chaos: 500, shield: 600, clones: 600, pulse: 450, gauntlet: 1000, snap: 250 };
const ONE_HAND: Partial<Record<Pose, Sign>> = { sword: "lightning", gyan: "orb", horns: "web", peace: "shield", shaka: "clones" };
export const SIGN_NAMES: Record<Sign, string> = {
  circle: "Magic circles",
  lightning: "Lightning: open your hand", orb: "Energy orb", web: "Web", chaos: "Chaos magic", shield: "Shield",
  clones: "Illusions", pulse: "Vibranium pulse", gauntlet: "Infinity Gauntlet", snap: "Snap!",
};

const GRACE_MS = 200; // a sign may be lost for this long without starting again
const REST_MS = 900; // after one effect, before the next can start
const WEB_AGAIN_MS = 750;
const RELEASE_MS = 900; // time to open the hand after the sword seal, or to snap
const PRAYER_MS = 1500; // time to pull the hands apart
const PRAYER_HIDDEN_MS = 6000; // touching hands hide each other from the camera
const PUSH_MS = 380, PUSH_STILL_MS = 300;

const middle = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const closed = (p: Pose) => p === "fist" || p === "thumbsUp";
const thumbToMiddle = (h: SignHand) => dist(h.pts[4], h.pts[12]) / handScale(h.pts);

/** Thumb pressed on the tip of the middle finger. In a fist the middle finger is curled up instead. */
export const aboutToSnap = (h: SignHand) =>
  thumbToMiddle(h) < 0.4 && thumbToMiddle(h) < pinchRatio(h.pts) * 0.85 && straightness(h.shape, 1) > 0.62;

export class CastDetector {
  private focus: { sign: Sign; side: Side | null; since: number; seen: number; done: boolean; again: number } | null = null;
  private armed: { sign: "lightning" | "snap"; side: Side; until: number } | null = null;
  private restUntil = -Infinity;
  private lastNear = -Infinity;
  private prayerSince: number | null = null;
  private palms: Partial<Record<Side, { size: number; at: Pt; t: number }[]>> = {};
  /** A sign still held from before the stage was free. It must be let go before it counts again. */
  private stale: Sign | null = null;
  /** The sign being held: how far along it is, and what it will do. */
  charge: { progress: number; at: Pt; label: string; above?: number } | null = null;
  /** Both hands with two fingers up: a portal in the making. */
  readonly sling = new SlingRing();
  /** Wrists together: the green circle in the making. */
  readonly seal = new TimeSeal();
  /** Fists together, then pulled apart: Shang-Chi's rings in the making. */
  readonly suitUp = new RingsSuitUp();
  /** While time is in your hand: how far back it goes, and where the circle is. */
  time: TimeDial | null = null;

  /** No sign is being made and nothing has just happened, so a plain movement may count. */
  idle(now: number) { return (!this.focus || this.focus.sign === "gauntlet") && !this.armed && !this.sling.ready && !this.seal.active && !this.suitUp.active && now >= this.restUntil; }

  /**
   * `only`: the magic that is playing. Nothing but that one can go on casting; null allows nothing.
   * Leave it out when the stage is free.
   */
  update(hands: SignHand[], now: number, only?: Sign | "blast" | "time" | "rings" | null): Cast | null {
    this.charge = null;
    if (only !== "time") this.time = null;
    if (only !== undefined) {
      this.stale = this.read(hands, now, only)?.sign ?? null;
      if (this.focus && this.focus.sign !== only && !(only === "web" && this.focus.sign === "chaos")) this.focus = null;
      if (only !== "snap") this.armed = null;
      this.sling.reset();
      this.seal.reset();
      this.suitUp.reset();
      this.prayerSince = null;
      this.lastNear = -Infinity;
      if (only === "rings") { this.focus = null; return null; } // the rings have their own moves
      if (only === "blast") return this.push(hands, now);
      this.palms = {};
      if (only === "time") {
        // Started with a button, time waits for the first open hand.
        const open = hands.find((h) => h.pose === "open");
        if (!this.time && open) this.time = new TimeDial(palmCenter(open.pts), handScale(open.pts));
        this.time?.update(hands, now);
        return null;
      }
      // The snap only works while the gauntlet is worn.
      if (only === "snap") return this.release(hands, now) ?? this.sign(hands, now, only);
      // Webs may turn into chaos magic: one hand often goes up a little before the other.
      return only === "web" ? this.sign(hands, now, only) : null;
    }
    const ritual = now >= this.restUntil ? this.ritual(hands, now) : null;
    if (ritual) return ritual === "busy" ? null : ritual;
    // These follow movements, so they need to see every frame.
    const moves = [this.parting(hands, now), this.push(hands, now)];
    const cast = this.release(hands, now) ?? this.sign(hands, now) ?? (this.idle(now) ? moves.find(Boolean) : null) ?? null;
    if (cast && cast.spell !== "web") this.rest(now);
    return cast;
  }

  /** The portal and the green circle need both hands, so nothing else counts while they are being made. */
  private ritual(hands: SignHand[], now: number): Cast | "busy" | null {
    const sealed = this.seal.update(hands, now), { forming } = this.seal;
    if (this.seal.active) {
      this.quiet();
      if (forming) this.charge = { progress: forming.progress, at: forming.at, label: "Turn your hands", above: forming.size * 2.8 };
      if (!sealed || !forming) return "busy";
      this.rest(now);
      this.seal.reset();
      this.charge = null;
      this.time = new TimeDial(forming.at, forming.size);
      const hand = (hands.find((h) => h.side === "right") ?? hands[0]).pts;
      return { spell: "time", at: forming.at, hand };
    }
    const suited = this.suitUp.update(hands, now), { forming: rings } = this.suitUp;
    if (suited || this.suitUp.active) {
      this.quiet();
      if (rings) this.charge = { progress: rings.progress, at: rings.at, label: "Pull your fists apart", above: 140 };
      if (!suited) return "busy";
      this.rest(now);
      this.charge = null;
      return { spell: "rings", at: rings?.at ?? palmCenter(hands[0].pts), hand: (hands.find((h) => h.side === "right") ?? hands[0]).pts };
    }
    const opened = this.sling.update(hands, now), { trace } = this.sling;
    if (!this.sling.ready) return null;
    this.quiet();
    const left = hands.find((h) => h.side === "left"), right = hands.find((h) => h.side === "right");
    if (left && !trace) this.charge = { progress: 0, at: left.pts[12], label: "Now swirl your right hand" };
    if (!opened || !trace) return "busy";
    const cast: Cast = { spell: "portal", at: trace.at, radius: trace.radius, hand: (right ?? hands[0]).pts };
    this.rest(now); // the sling ring is reset when the stage is taken, so its last circle can be drawn on
    return cast;
  }

  /** Forget every half-made sign. */
  private quiet() {
    this.focus = this.armed = this.prayerSince = null;
    this.lastNear = -Infinity;
    this.palms = {};
  }

  private rest(now: number) {
    this.restUntil = now + REST_MS;
    this.palms = {};
    this.prayerSince = null;
    this.lastNear = -Infinity;
  }

  /** What the hands are showing. Signs for two hands come first, and two different signs mean nothing. */
  private read(hands: SignHand[], now: number, only?: Sign | "blast" | "time" | "rings" | null): { sign: Sign; hand: SignHand; at: Pt } | null {
    if (only === "snap") {
      const h = hands.find(aboutToSnap);
      return h ? { sign: "snap", hand: h, at: h.pts[12] } : null;
    }
    const right = hands.find((h) => h.side === "right"), left = hands.find((h) => h.side === "left");
    if (right && left) {
      const a = palmCenter(right.pts), b = palmCenter(left.pts), at = middle(a, b);
      if (closed(right.pose) && closed(left.pose) && a.x < b.x - handScale(right.pts) * 0.5) return { sign: "pulse", hand: right, at };
      const apart = dist(a, b) / handScale(right.pts);
      // Hands just pulled out of a prayer are a portal or the mirror dimension.
      if (right.pose === "open" && left.pose === "open") return apart > 2.4 && now - this.lastNear > PRAYER_MS ? { sign: "circle", hand: right, at } : null;
      if (right.pose === "horns" && left.pose === "horns") return { sign: "chaos", hand: right, at };
    }
    // Two fingers on the left hand wear the sling ring: that is the start of a portal, never a shield or lightning.
    if (left && twoFingers(left)) return null;
    const found = hands.flatMap((h) => {
      // A right fist held up, knuckles above the wrist, calls the gauntlet.
      const raised = h.side === "right" && h.pose === "fist" && !(left && closed(left.pose)) && h.pts[0].y - h.pts[9].y > handScale(h.pts) * 0.6;
      const sign = raised ? "gauntlet" as const : ONE_HAND[h.pose];
      return sign ? [{ sign, hand: h, at: raised ? palmCenter(h.pts) : h.pts[8] }] : [];
    });
    return found.find((f) => f.hand.side === this.focus?.side && f.sign === this.focus.sign) ?? (found.length === 1 ? found[0] : null);
  }

  private sign(hands: SignHand[], now: number, only?: Sign): Cast | null {
    let seen = this.read(hands, now, only);
    if (only && seen?.sign !== only && !(only === "web" && seen?.sign === "chaos")) seen = null;
    if (!only && this.stale) {
      if (seen?.sign === this.stale) return null;
      this.stale = null;
    }
    const f = this.focus;
    if (f && seen?.sign === f.sign) f.seen = now;
    else if (f && now - f.seen <= GRACE_MS && !(seen && seen.sign === "chaos")) return null;
    else {
      this.focus = null;
      if (!seen || this.armed || (!only && now < this.restUntil)) return null;
      this.focus = { sign: seen.sign, side: seen.hand.side, since: now, seen: now, done: false, again: 0 };
    }
    const { sign, hand, at } = seen!, focus = this.focus!;
    const progress = Math.min(1, (now - focus.since) / HOLD_MS[sign]);

    if (sign === "lightning" || sign === "snap") {
      // Charged by holding, set off by letting go.
      this.charge = { progress, at, label: SIGN_NAMES[sign] };
      if (progress === 1) this.armed = { sign, side: hand.side, until: now + RELEASE_MS };
      return null;
    }
    if (sign === "web" && focus.done && now >= focus.again) focus.done = false; // keeps shooting
    // A fist is often just a hand between two signs, so the gauntlet waits a moment before it shows.
    else if (progress < 1 && (sign !== "gauntlet" || progress > 0.25)) this.charge = { progress, at, label: SIGN_NAMES[sign] };
    if (progress < 1 || focus.done) return null;
    focus.done = true;
    focus.again = now + WEB_AGAIN_MS;
    return { spell: sign, at, hand: hand.pts };
  }

  /** The second half of the sword seal (open the hand) and of the snap (the finger flies away, or down into the palm). */
  private release(hands: SignHand[], now: number): Cast | null {
    const a = this.armed;
    if (!a) return null;
    if (now > a.until) { this.armed = null; return null; }
    const h = hands.find((x) => x.side === a.side);
    if (!h) return null;
    const done = a.sign === "snap" ? !aboutToSnap(h) && (thumbToMiddle(h) > 0.5 || straightness(h.shape, 1) < 0.6) : h.pose === "open";
    if (!done) return null;
    this.armed = null;
    this.focus = null;
    return { spell: a.sign, at: a.sign === "snap" ? h.pts[12] : palmCenter(h.pts), hand: h.pts };
  }

  /** Palms together, then pulled apart: up and down for the mirror dimension, sideways for the Void. */
  private parting(hands: SignHand[], now: number): Cast | null {
    if (hands.length < 2) {
      // Pressed together, the camera often sees one hand or none: keep the prayer alive for a while.
      if (this.prayerSince !== null && now - this.prayerSince < PRAYER_HIDDEN_MS) this.lastNear = now;
      return null;
    }
    const [a, b] = hands;
    const pa = palmCenter(a.pts), pb = palmCenter(b.pts);
    const gap = dist(pa, pb) / ((handScale(a.pts) + handScale(b.pts)) / 2);
    const flat = (h: SignHand) => h.pose === "open" || h.pose === "other";
    if (gap < 1.5 && !wristsJoined(hands) && flat(a) && flat(b)) {
      this.prayerSince ??= now;
      this.lastNear = now;
      return null;
    }
    const ready = now - this.lastNear < PRAYER_MS;
    if (!ready) this.prayerSince = null;
    if (!ready || gap < 2.8 || a.pose !== "open" || b.pose !== "open") return null;
    const dx = Math.abs(pa.x - pb.x), dy = Math.abs(pa.y - pb.y);
    if (dy > dx * 1.5) return { spell: "mirror", at: middle(pa, pb), hand: a.pts };
    // Arms spread wide: further apart, so magic circles (palms up, apart) are not taken for it.
    if (dx > dy * 1.4 && gap > 3.4) return { spell: "void", at: middle(pa, pb), hand: a.pts };
    return null;
  }

  /** An open palm, held still and then pushed straight at the camera. */
  private push(hands: SignHand[], now: number): Cast | null {
    let hit: Cast | null = null;
    for (const side of ["left", "right"] as const) {
      const h = hands.find((x) => x.side === side && x.pose === "open");
      if (!h || hands.length > 1) { this.palms[side] = []; continue; } // two hands are for other magic
      const size = handScale(h.pts), at = palmCenter(h.pts);
      const past = (this.palms[side] ?? []).filter((s) => now - s.t < PUSH_MS + PUSH_STILL_MS);
      this.palms[side] = [...past, { size, at, t: now }];
      const before = past.filter((s) => now - s.t >= PUSH_MS);
      if (before.length < 4) continue;
      const start = before[before.length - 1];
      const still = before.every((s) => dist(s.at, start.at) < start.size * 0.35 && Math.abs(s.size / start.size - 1) < 0.12);
      if (!still || size < start.size * 1.35 || dist(at, start.at) > start.size * 1.2) continue;
      this.palms[side] = [];
      hit = { spell: "blast", at, hand: h.pts };
    }
    return hit;
  }
}
