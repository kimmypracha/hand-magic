// Magic circles, lightning, air drawing and shockwaves, drawn on a transparent
// 2D canvas over the camera. Lines are drawn twice (wide and faint, then thin and bright)
// with additive blending, which glows without slow canvas shadows.
import { dist, palmCenter, type Hand, type Pose, type Pt } from "../lib/gestures";
import type { Swirling } from "../lib/rituals";
import { Heroes, type TimeCircle } from "./heroes";
import { Lightning } from "./lightning";
import { Gauntlet } from "./gauntlet";
import { Mandala, palmTilt, RimFire, type Tilt } from "./mandala";
import { FirePortal } from "./portal";
import { TenRingsArt, type RingsFrame } from "./tenRings";

export type Spell = "orb" | "circle" | "lightning" | "chaos" | "repulsor" | "shield";
export type SpellHand = { pts: Pt[]; pose: Pose };

const TAU = Math.PI * 2;
const TRAIL_MS = 2500;
const MAX_SPARKS = 500;
/** Keep an effect going when a hand sign is missed for a few frames. */
const GRACE_MS = 350;

type Spark = { x: number; y: number; vx: number; vy: number; life: number; rgb?: string };
type Wave = { x: number; y: number; born: number; size: number };

/** Whether lightning flows from this hand: closing it, pointing or forming a seal holds it back. */
export const conducts = (h: SpellHand) => h.pose === "open" || h.pose === "horns" || h.pose === "other" || h.pose === "peace";

export class SpellCanvas {
  private ctx: CanvasRenderingContext2D;
  private last = performance.now();
  private grow = [0, 0];
  private mandala = new Mandala();
  private rims = [new RimFire(), new RimFire()];
  private tilts: (Tilt & { size: number } | null)[] = [null, null];
  private sparks: Spark[] = [];
  private waves: Wave[] = [];
  private openAt = [-Infinity, -Infinity];
  private trails: { x: number; y: number; t: number; start: boolean }[][] = [[], []];
  private calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** The colour of the current spell. */
  rgb = "255,120,40";
  readonly lightning: Lightning;
  readonly heroes: Heroes;
  readonly portal: FirePortal;
  readonly gauntlet: Gauntlet;
  readonly rings: TenRingsArt;
  /** The opening of the portal, for the shader to fill. */
  hole: ReturnType<FirePortal["draw"]> = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.lightning = new Lightning(this.ctx, this.calm, (x, y, vx, vy) => this.spark(x, y, vx, vy));
    this.heroes = new Heroes(this, this.ctx, this.calm);
    this.portal = new FirePortal(this.ctx, this.calm);
    this.gauntlet = new Gauntlet(this.ctx, this.calm);
    this.rings = new TenRingsArt(this, this.ctx, this.calm);
    setTimeout(() => this.mandala.prepare("255,107,20"), 600); // the usual colour, ember
  }

  /** `way`: a hand has just drawn the circle, turning this way. */
  openPortal(at: Pt, radius: number, way?: 1 | -1) {
    this.portal.open(at, radius, performance.now(), way);
    this.trails = [[], []];
  }

  /** Wipe everything at once, for when another magic takes over. */
  clear(keep?: "gauntlet" | "time" | "portal") {
    this.sparks = []; this.waves = []; this.trails = [[], []]; this.lightning.clear(); this.grow = [0, 0]; this.hole = null;
    if (keep !== "portal") this.portal.clear();
    if (keep !== "gauntlet") this.gauntlet.clear();
    for (const r of this.rims) r.clear();
    this.heroes.clear(keep === "time");
  }

  shockwave(p: Pt, size: number) {
    this.ringAt(p, size);
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * TAU, v = 200 + Math.random() * 500;
      this.spark(p.x, p.y, Math.cos(a) * v, Math.sin(a) * v);
    }
  }

  /** Just the ring of a shockwave. */
  ringAt(p: Pt, size: number) { this.waves.push({ x: p.x, y: p.y, born: performance.now(), size }); }

  /**
   * Draw one frame. `spell` is the one that is playing, if any. `hands` should be empty while it fades out.
   * `pointing` hands draw in the air, and should be empty while any magic is playing.
   */
  draw(f: {
    width: number; height: number; spell: Spell | null; hands: SpellHand[]; pointing: SpellHand[];
    gauntlet: { hand: Hand | null; on: boolean; surge: number };
    /** The circle of fire a hand is drawing. */
    swirl: Swirling | null;
    string: [Pt, Pt] | null; charge: { progress: number; at: Pt; label: string; above?: number } | null; color: readonly number[]; zoom: number;
    /** The hand that carries the shield. */
    holder: SpellHand | null;
    time: TimeCircle | null;
    /** Shang-Chi's rings, while they are on or being put on. */
    rings: RingsFrame | null;
  }) {
    const { width: w, height: h, spell, hands, zoom, color } = f;
    const now = performance.now();
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    this.rgb = color.map((c) => Math.round(c * 255)).join(",");
    const { ctx, canvas } = this;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = ctx.lineJoin = "round";

    if (spell === "circle") this.circles(hands, now, dt, zoom);
    else this.grow = [0, 0];
    this.lightning.draw(spell === "lightning" ? hands.filter(conducts).map((h) => h.pts) : [], w, h, this.rgb, zoom, now, dt);
    this.hole = this.portal.draw(f.swirl, zoom, now, dt);
    this.airDrawing(f.pointing, now);
    this.gauntlet.draw(f.gauntlet.hand, f.gauntlet.on, f.gauntlet.surge, now, dt);
    if (f.rings) this.rings.draw(f.rings, now);
    this.heroes.draw({ width: w, height: h, spell, hands, holder: f.holder, time: f.time, zoom, now, dt });
    if (f.string) this.string(f.string, now);
    if (f.charge) this.charging(f.charge, now);
    this.drawWaves(now);
    this.drawSparks(dt);
  }

  /** Stroke a path as light: wide and faint, then thin and bright. */
  glow(width: number, alpha: number, path: () => void, rgb = this.rgb) {
    const { ctx } = this;
    ctx.beginPath();
    path();
    ctx.strokeStyle = `rgba(${rgb},${alpha * 0.16})`; ctx.lineWidth = width * 7; ctx.stroke();
    ctx.strokeStyle = `rgba(${rgb},${alpha * 0.75})`; ctx.lineWidth = width * 2; ctx.stroke();
    ctx.strokeStyle = `rgba(255,245,225,${alpha * 0.8})`; ctx.lineWidth = width * 0.7; ctx.stroke();
  }

  spark(x: number, y: number, vx: number, vy: number, rgb?: string) {
    if (this.sparks.length < MAX_SPARKS) this.sparks.push({ x, y, vx, vy, life: 1, rgb });
  }

  private circles(hands: SpellHand[], now: number, dt: number, zoom: number) {
    hands.forEach((h, i) => { if (h.pose === "open") this.openAt[i] = now; });
    const open = hands.map((h, i) => h.pose !== "fist" && h.pose !== "point" && now - this.openAt[i] < GRACE_MS);
    const ease = 1 - Math.exp(-dt * 4.5), follow = 1 - Math.exp(-dt * 14);
    for (let i = 0; i < 2; i++) {
      this.grow[i] += ((open[i] ? 1 : 0) - this.grow[i]) * ease;
      if (!hands[i] || this.grow[i] < 0.02) { this.tilts[i] = null; this.rims[i].clear(); continue; }
      const now3 = palmTilt(hands[i].pts), was = this.tilts[i] ?? now3;
      // Smoothed, because a spinning disc shows every wobble. Angles go the short way round.
      const turn = Math.atan2(Math.sin(now3.angle - was.angle), Math.cos(now3.angle - was.angle));
      const tilt = { angle: was.angle + turn * follow, x: was.x + (now3.x - was.x) * follow, y: was.y + (now3.y - was.y) * follow, size: was.size + (now3.size - was.size) * follow };
      this.tilts[i] = tilt;
      this.circle(palmCenter(hands[i].pts), tilt.size * 2.1 * zoom, tilt, this.grow[i], this.rims[i], now, dt);
    }
  }

  private circle(c: Pt, r: number, tilt: Tilt, grow: number, rim: RimFire, now: number, dt: number) {
    this.mandala.draw(this.ctx, c, r, tilt, grow, this.rgb, now);
    const cos = Math.cos(tilt.angle), sin = Math.sin(tilt.angle);
    const turned = (x: number, y: number) => [(x * tilt.x * cos - y * tilt.y * sin) * r, (x * tilt.x * sin + y * tilt.y * cos) * r] as const;
    rim.step(grow, dt, this.calm);
    rim.draw(this.ctx, (x, y) => { const [a, b] = turned(x, y); return [c.x + a, c.y + b]; }, r, grow, this.rgb, now);
    // A few break free and fall.
    for (let i = 0; grow > 0.5 && i < (this.calm ? 0 : 2); i++) {
      const a = Math.random() * TAU, v = 0.4 + Math.random() * 1.2, [x, y] = turned(Math.cos(a), Math.sin(a));
      const [vx, vy] = turned((-Math.sin(a) + Math.cos(a) * 0.5) * v, (Math.cos(a) + Math.sin(a) * 0.5) * v);
      this.spark(c.x + x, c.y + y, vx, vy);
    }
  }

  /** A string of light between two pinches. */
  private string([a, b]: [Pt, Pt], now: number) {
    const { ctx } = this;
    const len = dist(a, b) || 1, nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len, t = now / 1000;
    for (const phase of [0, 2.1, 4.2]) {
      this.glow(phase ? 0.8 : 1.8, phase ? 0.5 : 1, () => {
        for (let i = 0; i <= 48; i++) {
          const k = i / 48, off = Math.sin(k * Math.PI) * Math.sin(k * Math.PI * 4 + t * 14 + phase) * 10;
          ctx[i ? "lineTo" : "moveTo"](a.x + (b.x - a.x) * k + nx * off, a.y + (b.y - a.y) * k + ny * off);
        }
      });
    }
    for (const p of [a, b]) this.spark(p.x, p.y, (Math.random() - 0.5) * 220, (Math.random() - 0.5) * 220);
  }

  /** Energy gathering on the fingertips while a seal or mudra is held. */
  private charging({ progress, at, label, above }: { progress: number; at: Pt; label: string; above?: number }, now: number) {
    const { ctx } = this, spin = now / 160;
    // The time circle shows its own progress, so it only needs the words, above it.
    if (!above) this.glow(2, 0.4 + progress * 0.6, () => {
      ctx.moveTo(at.x + Math.cos(spin) * 34, at.y + Math.sin(spin) * 34);
      ctx.arc(at.x, at.y, 34, spin, spin + progress * TAU);
    });
    // Say what is coming, so a wrong sign can be dropped in time.
    ctx.font = "700 20px 'Chakra Petch', sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = `rgba(255,245,225,${0.45 + progress * 0.55})`;
    ctx.fillText(label, at.x, above ? Math.max(140, at.y - above) : at.y - 52);
    if (above) return;
    // Sparks rush inwards.
    const a = Math.random() * TAU, d = 110;
    this.spark(at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, -Math.cos(a) * d * 2.2, -Math.sin(a) * d * 2.2);
  }

  private airDrawing(hands: SpellHand[], now: number) {
    const { ctx } = this;
    this.trails.forEach((trail, i) => {
      const h = hands[i];
      if (h?.pose === "point") {
        const tip = h.pts[8], prev = trail[trail.length - 1];
        // A gap in time, or a jump, starts a new stroke.
        const start = !prev || now - prev.t > 250 || dist(prev, tip) > 200;
        if (start || dist(prev, tip) > 2) {
          trail.push({ x: tip.x, y: tip.y, t: now, start });
          this.spark(tip.x, tip.y, (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120);
        } else prev.t = now;
      }
      while (trail.length && now - trail[0].t > TRAIL_MS) trail.shift();
      // Draw in short runs so the line fades along its length.
      for (let k = 1; k < trail.length; k += 4) {
        const age = (now - trail[k].t) / TRAIL_MS;
        this.glow(3, 1 - age, () => {
          ctx.moveTo(trail[k - 1].x, trail[k - 1].y);
          for (let j = k; j < Math.min(k + 4, trail.length); j++) ctx[trail[j].start ? "moveTo" : "lineTo"](trail[j].x, trail[j].y);
        });
      }
    });
  }

  private drawWaves(now: number) {
    const { ctx } = this;
    this.waves = this.waves.filter((v) => now - v.born < 900);
    for (const v of this.waves) {
      const t = Math.max(0, now - v.born) / 900, r = v.size * (1 - (1 - t) ** 3);
      for (const k of [1, 0.82]) this.glow(5 * (1 - t) + 1, (1 - t) * k, () => { ctx.moveTo(v.x + r * k, v.y); ctx.arc(v.x, v.y, r * k, 0, TAU); });
    }
  }

  private drawSparks(dt: number) {
    const { ctx } = this;
    this.sparks = this.sparks.filter((s) => (s.life -= dt * 1.5) > 0);
    for (const s of this.sparks) {
      s.vy += 260 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      ctx.strokeStyle = `rgba(${s.rgb ?? this.rgb},${s.life})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.025, s.y - s.vy * 0.025); ctx.stroke();
    }
  }
}
