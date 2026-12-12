// Draws the Ten Rings: stacked on the forearms, spinning through the air, or whirling round a fist.
import { handScale, palmCenter, type Hand, type Pt, type Side } from "../lib/gestures";
import { RINGS_PER_ARM, type Ring, type RingsSuitUp, type TenRings } from "../lib/shangChi";
import type { SpellCanvas } from "./spells";

const TAU = Math.PI * 2;
const BLUE = "70,165,255";
const GOLD = "255,196,110";

export type RingsFrame = {
  rings: TenRings | null;
  forming: RingsSuitUp["forming"];
  hands: Partial<Record<Side, Hand>>;
  /** How strongly they show, 0 to 1, while they come on or go. */
  strength: number;
};

export class TenRingsArt {
  constructor(private brush: SpellCanvas, private ctx: CanvasRenderingContext2D, private calm: boolean) {}

  draw(f: RingsFrame, now: number) {
    const { rings, forming, hands, strength: k } = f;
    if (forming) {
      // While the fists pull apart the rings appear one by one, from the wrist up the arm.
      for (const side of ["left", "right"] as const) {
        const h = hands[side];
        if (h) this.arm(h, forming.progress * RINGS_PER_ARM, 1, now);
      }
    }
    if (!rings || k <= 0.01) return;
    for (const e of rings.events.splice(0)) this.burst(e.kind, e.at);
    for (const side of ["left", "right"] as const) {
      const h = hands[side];
      if (!h) continue;
      const whirl = rings.whirl[side] - now;
      if (whirl > 0) this.whirl(h, rings.worn[side], k * Math.min(1, whirl / 400), now);
      else this.arm(h, rings.worn[side], k, now);
    }
    for (const r of rings.thrown) this.flying(r, k, now);
  }

  /** Rings stacked along the forearm, the first at the wrist. `count` may be fractional while they appear. */
  private arm(h: Hand, count: number, k: number, now: number) {
    const s = handScale(h), w = h[0];
    const ax = (h[0].x - h[9].x) / s, ay = (h[0].y - h[9].y) / s; // towards the elbow
    const across = Math.atan2(ay, ax) + Math.PI / 2;
    for (let i = 0; i < Math.ceil(count); i++) {
      const fade = Math.min(1, count - i) * k;
      const c = { x: w.x + ax * s * (0.3 + i * 0.34), y: w.y + ay * s * (0.3 + i * 0.34) };
      this.ring(c, s * 0.6 * (1 + i * 0.07), 0.3, across, now / 260 + i * 1.3, fade);
    }
  }

  /** The rings fly round the fist in a wide circle, tumbling as they go. */
  private whirl(h: Hand, count: number, k: number, now: number) {
    const s = handScale(h), c = palmCenter(h), orbit = s * 2.7, t = now / 1000;
    const { ctx } = this;
    for (let j = 0; j < count; j++) {
      const a = t * 6.5 + (j / count) * TAU;
      const p = { x: c.x + Math.cos(a) * orbit, y: c.y + Math.sin(a) * orbit * 0.8 };
      // A streak of light behind each ring.
      this.brush.glow(1.4, k * 0.5, () => { ctx.ellipse(c.x, c.y, orbit, orbit * 0.8, 0, a - 0.9, a); }, BLUE);
      this.ring(p, s * 0.55, 0.25 + 0.75 * Math.abs(Math.sin(t * 4 + j)), a + Math.PI / 2, t * 9 + j, k);
      if (!this.calm && Math.random() < 0.3) this.brush.spark(p.x, p.y, -Math.sin(a) * 300, Math.cos(a) * 300, BLUE);
    }
  }

  private flying(r: Ring, k: number, now: number) {
    const { ctx } = this;
    if (r.trail.length > 1) this.brush.glow(r.size * 0.05, k * 0.55, () => r.trail.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](p.x, p.y)), BLUE);
    // Thrown, a ring tumbles; hanging in the air it slowly turns on its edge.
    const open = r.state === "hover" ? 0.55 + 0.35 * Math.sin(now / 600 + r.born) : 0.3 + 0.7 * Math.abs(Math.sin(r.spin * 0.6));
    this.ring(r, r.size * 0.7, open, r.spin * 0.25, r.spin, k);
    if (!this.calm && r.state !== "hover" && Math.random() < 0.5) this.brush.spark(r.x, r.y, (Math.random() - 0.5) * 200, (Math.random() - 0.5) * 200, BLUE);
  }

  /** One ring seen at an angle: a metal band with blue light running round it. */
  private ring(c: Pt, r: number, open: number, angle: number, spin: number, k: number) {
    if (k <= 0.01 || r <= 1) return;
    const { ctx } = this, minor = Math.max(1, r * open);
    const band = (w: number, alpha: number, rgb: string) => this.brush.glow(w, alpha, () => {
      ctx.moveTo(c.x + Math.cos(angle) * r, c.y + Math.sin(angle) * r);
      ctx.ellipse(c.x, c.y, r, minor, angle, 0, TAU);
    }, rgb);
    band(Math.max(1.2, r * 0.05), k * 0.85, BLUE);
    band(Math.max(0.6, r * 0.018), k * 0.6, GOLD);
    // A bright patch of energy runs round the ring.
    this.brush.glow(Math.max(1.4, r * 0.06), k, () => {
      const from = spin % TAU;
      ctx.ellipse(c.x, c.y, r, minor, angle, from, from + 0.9);
    }, BLUE);
  }

  private burst(kind: "throw" | "stop" | "catch" | "whirl", at: Pt) {
    if (kind === "stop" || kind === "whirl") this.brush.ringAt(at, kind === "whirl" ? 260 : 120);
    const n = this.calm ? 4 : kind === "throw" ? 34 : 20;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = 150 + Math.random() * (kind === "throw" ? 650 : 380);
      this.brush.spark(at.x, at.y, Math.cos(a) * v, Math.sin(a) * v, BLUE);
    }
  }
}
