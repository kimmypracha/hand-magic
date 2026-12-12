// A sling ring portal: a spinning ring of fire that throws sparks, with another place behind it
// (the place itself is drawn in the shader).
import type { Pt } from "../lib/gestures";
import type { Swirling } from "../lib/rituals";

const TAU = Math.PI * 2;
const TRACE_MS = 650; // sparks draw the circle
const OPEN_MS = 1050; // then it opens
const STAY_MS = 12000;
const CLOSE_MS = 700;
const MAX_EMBERS = 1400;
/** From white-hot to dark red as a spark cools. */
const HEAT = [["255,246,214", 2.4], ["255,206,96", 2.1], ["255,138,34", 1.8], ["214,58,10", 1.4]] as const;

type Ember = { x: number; y: number; vx: number; vy: number; life: number; fade: number };
type Ring = { x: number; y: number; r: number; born: number; closeAt: number; spin: number; way: 1 | -1; traced: boolean };

const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/** How far the circle has been traced, how wide the ring is and how open the middle is, each 0 to 1. */
export function portalPhase(age: number, left: number) {
  const shut = Math.min(1, Math.max(0, left / CLOSE_MS));
  return { trace: Math.min(1, Math.max(0, age) / TRACE_MS), size: (0.72 + 0.28 * ease(age / OPEN_MS)) * ease(shut), open: ease((age - TRACE_MS * 0.6) / (OPEN_MS - TRACE_MS * 0.6)) * shut };
}

export class FirePortal {
  private ring: Ring | null = null;
  private embers: Ember[] = [];
  private owed = 0;

  constructor(private ctx: CanvasRenderingContext2D, private calm: boolean) {}

  /** `way`: a hand has already drawn the circle, turning this way (1 is clockwise), so it only has to open. */
  open(at: Pt, radius: number, now: number, way?: 1 | -1) {
    this.ring = { x: at.x, y: at.y, r: Math.max(70, radius), born: now - (way ? TRACE_MS * 0.6 : 0), closeAt: now + STAY_MS, spin: Math.random() * TAU, way: way ?? 1, traced: !!way };
  }

  clear() { this.ring = null; this.embers = []; }

  close(now: number) { if (this.ring) this.ring.closeAt = Math.min(this.ring.closeAt, now + CLOSE_MS); }

  /** Draws it, and returns the opening for the shader to fill. */
  draw(trace: Swirling | null, zoom: number, now: number, dt: number): { x: number; y: number; r: number; open: number } | null {
    const p = this.ring;
    let hole = null;
    if (p) {
      const phase = portalPhase(now - p.born, p.closeAt - now), { size, open } = phase, drawn = p.traced ? 1 : phase.trace;
      if (p.closeAt <= now) this.ring = null;
      else {
        const r = p.r * size * zoom;
        p.spin += dt * 7 * p.way;
        const head = -Math.PI / 2 + drawn * TAU;
        this.throwSparks(p, r, drawn, head, dt);
        this.fire(p, r, drawn, head, now);
        hole = { x: p.x, y: p.y, r, open };
      }
    } else if (trace) {
      // The fire follows the finger round, and closes up as the circle nears its end.
      const ring = { ...trace.at, r: trace.radius, born: now, closeAt: now, spin: 0, way: trace.way, traced: false };
      this.throwSparks(ring, trace.radius, Math.min(0.99, trace.progress), trace.angle, dt);
      this.fire(ring, trace.radius, Math.min(0.99, trace.progress), trace.angle, now);
    }
    this.drawEmbers(dt);
    return hole;
  }

  /** Sparks leave along the ring, the way it spins, like from a grinding wheel. */
  private throwSparks(p: Ring, r: number, trace: number, head: number, dt: number) {
    this.owed += dt * (this.calm ? 60 : 620 + r * 2.2) * (trace < 1 ? 1.3 : 1);
    for (; this.owed >= 1; this.owed--) {
      if (this.embers.length >= MAX_EMBERS) continue;
      // While the circle is traced they come from its burning end.
      const a = trace < 1 ? head - p.way * Math.random() * 0.5 : Math.random() * TAU;
      const fast = Math.random() ** 2, v = r * (1.1 + fast * 3.2) + 120, out = (Math.random() - 0.25) * r * 1.5;
      const q = r * (0.98 + Math.random() * 0.05);
      this.embers.push({
        x: p.x + Math.cos(a) * q, y: p.y + Math.sin(a) * q,
        vx: -Math.sin(a) * v * p.way + Math.cos(a) * out, vy: Math.cos(a) * v * p.way + Math.sin(a) * out,
        life: 1, fade: 1 / (0.28 + Math.random() * 0.75),
      });
    }
  }

  private fire(p: Ring, r: number, trace: number, to: number, now: number) {
    const { ctx } = this, from = to - p.way * trace * TAU, t = now / 1000;
    // Glow on the room around it.
    const g = ctx.createRadialGradient(p.x, p.y, r * 0.75, p.x, p.y, r * 1.7);
    g.addColorStop(0, "rgba(255,120,20,0)");
    g.addColorStop(0.26, `rgba(255,130,30,${0.42 * trace})`);
    g.addColorStop(1, "rgba(255,90,10,0)");
    ctx.fillStyle = g;
    ctx.fillRect(p.x - r * 1.7, p.y - r * 1.7, r * 3.4, r * 3.4);
    // The burning rim: uneven, and never the same twice.
    const steps = Math.ceil(150 * trace);
    const rim = (rough: number, shift: number) => {
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const a = from + ((to - from) * i) / steps;
        const q = r * (1 + shift + rough * (Math.sin(a * 9 - t * 17) * 0.4 + Math.sin(a * 23 + t * 31) * 0.3 + (Math.random() - 0.5) * 1.3));
        ctx[i ? "lineTo" : "moveTo"](p.x + Math.cos(a) * q, p.y + Math.sin(a) * q);
      }
    };
    for (const [rough, shift, color, width] of [
      [0.02, 0, "rgba(255,90,10,.22)", 22], [0.03, 0.008, "rgba(255,120,25,.5)", 8], [0.035, -0.008, "rgba(255,170,60,.7)", 3.5], [0.022, 0, "rgba(255,240,190,.95)", 1.8],
    ] as const) {
      rim(rough, shift);
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    }
    if (trace < 1) return;
    // Streaks of fire racing round, flung slightly outwards.
    for (const [color, width, n, off] of [["rgba(255,150,40,.55)", 3, 22, 0], ["rgba(255,235,170,.8)", 1.3, 14, 1.7]] as const) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = p.spin * (0.8 + (i % 4) * 0.18) + i * 2.399 + off, len = (0.18 + (i % 5) * 0.09) * p.way;
        for (let s = 0; s <= 8; s++) {
          const k = s / 8, b = a + len * k, q = r * (0.985 + (i % 3) * 0.014 + k * k * 0.07);
          ctx[s ? "lineTo" : "moveTo"](p.x + Math.cos(b) * q, p.y + Math.sin(b) * q);
        }
      }
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    }
  }

  private drawEmbers(dt: number) {
    const { ctx } = this;
    this.embers = this.embers.filter((e) => (e.life -= dt * e.fade) > 0);
    const drag = Math.exp(-dt * 1.5);
    // One path for each heat, so a thousand sparks cost a few strokes.
    const paths = HEAT.map(() => new Path2D());
    for (const e of this.embers) {
      e.vx *= drag;
      e.vy = e.vy * drag + 620 * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      const path = paths[Math.min(3, Math.floor((1 - e.life) * 4))];
      path.moveTo(e.x, e.y);
      path.lineTo(e.x - e.vx * 0.034, e.y - e.vy * 0.034);
    }
    HEAT.forEach(([rgb, width], i) => {
      if (i < 3) { ctx.strokeStyle = `rgba(${HEAT[Math.max(1, i)][0]},.13)`; ctx.lineWidth = 8; ctx.stroke(paths[i]); }
      ctx.strokeStyle = `rgba(${rgb},${i === 3 ? 0.7 : 0.95})`; ctx.lineWidth = width; ctx.stroke(paths[i]);
    });
  }
}
