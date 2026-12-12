// Hero powers inspired by the Marvel films, drawn with the same glowing brush as the spells.
import { dist, handScale, palmCenter, type Hand, type Pt } from "../lib/gestures";
import { Mandala } from "./mandala";
import type { SpellCanvas, SpellHand } from "./spells";

const TAU = Math.PI * 2;
/** The green circle: `grow` 0 to 1 while it is being made, `turn` how far the hands turned it. */
export type TimeCircle = { back: number; seconds: number; at: Pt; size: number; hand: Hand | null; grow: number; turn: number };
const TIPS = [4, 8, 12, 16, 20];
const WEB_FLY_MS = 160, WEB_STAY_MS = 4000, WEB_LINE_MS = 650;
const BLAST_MS = 750, PULSE_MS = 1300, STONES_MS = 1100;
const SILK = "205,225,255", GREEN = "60,255,130", VIBRANIUM = "170,70,255", STEEL = "120,190,255";
const STONES = ["255,60,60", "60,130,255", "190,70,255", "255,210,60", "255,140,40", "60,255,120"];

type Web = { from: Pt; to: Pt; size: number; born: number; spokes: number[] };
type Ember = { x: number; y: number; vx: number; vy: number; life: number; fade: number; size: number };
type Shield = { x: number; y: number; vx: number; vy: number; size: number; spin: number; flying: number | null; trail: Pt[] };

/** Where a web lands: the way the hand points, but always on the screen. */
export function webTarget(h: Hand, width: number, height: number): Pt {
  const size = handScale(h), dx = (h[9].x - h[0].x) / size, dy = (h[9].y - h[0].y) / size;
  const keep = (v: number, max: number, from = 60) => Math.min(max - 60, Math.max(from, v));
  return { x: keep(h[9].x + dx * size * 4.5, width), y: keep(h[9].y + dy * size * 4.5, height, 150) }; // clear of the top bar
}

/** Moves a thrown shield. It bounces off the edges of the screen, then flies back to the hand. */
export function flyShield(s: Shield, home: Pt | null, width: number, height: number, dt: number, now: number): "flying" | "bounced" | "caught" {
  const speed = Math.hypot(s.vx, s.vy);
  const age = now - (s.flying ?? now);
  if (age > 900) {
    const to = home ?? { x: width / 2, y: height + s.size * 2 }; // no hand: it leaves
    const d = dist(s, to) || 1, pace = Math.max(speed, 1500);
    if (d < pace * dt + s.size * 0.5) return "caught";
    // Curve round towards the hand, harder the longer it has been away.
    const pull = Math.min(1, dt * (4 + (age - 900) / 120));
    s.vx += ((to.x - s.x) / d * pace - s.vx) * pull;
    s.vy += ((to.y - s.y) / d * pace - s.vy) * pull;
  }
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  if (age > 900) return "flying";
  const r = s.size * 0.6;
  let bounced = false;
  if ((s.x < r && s.vx < 0) || (s.x > width - r && s.vx > 0)) { s.vx = -s.vx; bounced = true; }
  if ((s.y < r && s.vy < 0) || (s.y > height - r && s.vy > 0)) { s.vy = -s.vy; bounced = true; }
  return bounced ? "bounced" : "flying";
}

export class Heroes {
  private webs: Web[] = [];
  private embers: Ember[] = [];
  private blasts: { at: Pt; size: number; born: number }[] = [];
  private pulses: { at: Pt; size: number; born: number }[] = [];
  private stones: { hand: Pt[]; size: number; born: number }[] = [];
  private shield: Shield | null = null;
  private palm: (Pt & { t: number }) | null = null;
  private seenAt = -Infinity;
  private reactor = [0, 0];
  private timeGrow = 0;
  private timeAt: TimeCircle | null = null;
  private arm = 0;
  private eye = new Mandala("205,255,215");

  constructor(private brush: SpellCanvas, private ctx: CanvasRenderingContext2D, private calm: boolean) {
    setTimeout(() => this.eye.prepare(GREEN), 1500); // after the orange one, so neither holds up the picture
  }

  /** Wipe everything at once, for when another magic takes over. */
  clear(keepTime = false) {
    this.webs = []; this.embers = []; this.blasts = []; this.pulses = []; this.stones = [];
    this.shield = null; this.palm = null; this.reactor = [0, 0];
    if (!keepTime) { this.timeGrow = this.arm = 0; this.timeAt = null; }
  }

  web(h: Hand, width: number, height: number) {
    const spokes = Array.from({ length: 11 }, () => 0.75 + Math.random() * 0.45);
    this.webs = [...this.webs.slice(-7), { from: { ...h[0] }, to: webTarget(h, width, height), size: handScale(h) * 1.5, born: performance.now(), spokes }];
  }

  blast(at: Pt, size: number) {
    this.blasts.push({ at, size, born: performance.now() });
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * TAU, v = 400 + Math.random() * 900;
      this.brush.spark(at.x, at.y, Math.cos(a) * v, Math.sin(a) * v);
    }
  }

  pulse(at: Pt, size: number) {
    this.pulses.push({ at, size, born: performance.now() });
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * TAU, v = 300 + Math.random() * 800;
      this.brush.spark(at.x, at.y, Math.cos(a) * v, Math.sin(a) * v, VIBRANIUM);
    }
  }

  /** The six stones light up on the hand that snapped. */
  snap(h: Hand) {
    const p = palmCenter(h);
    this.stones.push({ hand: [...[5, 9, 13, 17, 2].map((i) => ({ ...h[i] })), p], size: handScale(h), born: performance.now() });
  }

  draw(f: {
    width: number; height: number; spell: string | null; hands: SpellHand[]; holder: SpellHand | null;
    time: TimeCircle | null; zoom: number; now: number; dt: number;
  }) {
    const { spell, now, dt, zoom } = f;
    this.drawEmbers(spell === "chaos" ? f.hands.filter((h) => h.pose !== "fist") : [], zoom, now, dt);
    this.drawReactors(spell === "repulsor" ? f.hands : [], now, dt, zoom);
    this.drawShield(spell === "shield" ? f.holder : null, f.width, f.height, now, dt, zoom);
    this.drawTime(f.time, now, dt);
    this.drawWebs(now);
    this.drawBlasts(f.width, f.height, now);
    this.drawPulses(f.width, f.height, now);
    this.drawStones(now);
  }

  /** A soft round glow. */
  private halo(p: Pt, r: number, rgb: string, alpha: number, white = 0) {
    if (r <= 0 || alpha <= 0) return;
    const g = this.ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, white ? `rgba(255,255,255,${alpha * white})` : `rgba(${rgb},${alpha})`);
    g.addColorStop(0.3, `rgba(${rgb},${alpha * 0.45})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    this.ctx.fillStyle = g;
    this.ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  }

  // ---- Chaos magic: the smoke and light are in the shader, these are the embers that drift out of it ----

  private drawEmbers(hands: SpellHand[], zoom: number, now: number, dt: number) {
    const max = this.calm ? 20 : 170, t = now / 1000;
    for (const h of hands) {
      const size = handScale(h.pts) * zoom;
      for (let i = 0; i < (this.calm ? 1 : 3) && this.embers.length < max; i++) {
        const from = h.pts[Math.random() < 0.6 ? TIPS[Math.floor(Math.random() * 5)] : 9];
        const a = Math.random() * TAU, v = size * (0.2 + Math.random() ** 2 * 1.8);
        this.embers.push({ x: from.x, y: from.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: 0.5 + Math.random() * 0.9, size: 0.8 + Math.random() ** 3 * 2.6 });
      }
    }
    const { ctx } = this;
    this.embers = this.embers.filter((e) => (e.life -= dt * e.fade) > 0);
    for (const e of this.embers) {
      // Carried by slow eddies, rising a little.
      e.vx += (Math.sin(e.y * 0.017 + t * 1.7) * 260 - e.vx * 1.3) * dt;
      e.vy += (Math.cos(e.x * 0.015 - t * 1.4) * 260 - 50 - e.vy * 1.3) * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      const glow = e.life * (0.7 + 0.3 * Math.sin(t * 23 + e.size * 40));
      ctx.lineWidth = e.size * 4; ctx.strokeStyle = `rgba(${this.brush.rgb},${glow * 0.18})`;
      ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x - e.vx * 0.03, e.y - e.vy * 0.03); ctx.stroke();
      ctx.lineWidth = e.size; ctx.strokeStyle = `rgba(255,${120 + 90 * e.life},${120 + 90 * e.life},${glow})`; ctx.stroke();
    }
  }

  // ---- Repulsor ----

  private drawReactors(hands: SpellHand[], now: number, dt: number, zoom: number) {
    const { ctx } = this, ease = 1 - Math.exp(-dt * 9);
    for (let i = 0; i < 2; i++) {
      const h = hands[i];
      this.reactor[i] += ((h && h.pose !== "fist" ? 1 : 0) - this.reactor[i]) * ease;
      const k = this.reactor[i];
      if (!h || k < 0.02) continue;
      const p = palmCenter(h.pts), r = handScale(h.pts) * 0.62 * zoom * k, spin = now / 2600;
      const hum = 1 + 0.05 * Math.sin(now / 70);
      this.halo(p, r * 3.4 * hum, this.brush.rgb, 0.55 * k);
      this.halo(p, r * 0.95 * hum, this.brush.rgb, k, 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      const ring = (q: number, w: number) => this.brush.glow(w, k, () => { ctx.moveTo(r * q, 0); ctx.arc(0, 0, r * q, 0, TAU); });
      ring(1.2, 1.4); ring(0.52, 1.2);
      // Ten coils round the core.
      this.brush.glow(1.1, k * 0.9, () => {
        for (let s = 0; s < 10; s++) {
          const a = spin + (s / 10) * TAU, w = 0.2;
          ctx.moveTo(Math.cos(a - w) * r * 1.08, Math.sin(a - w) * r * 1.08);
          ctx.arc(0, 0, r * 1.08, a - w, a + w);
          ctx.lineTo(Math.cos(a + w * 0.8) * r * 0.68, Math.sin(a + w * 0.8) * r * 0.68);
          ctx.arc(0, 0, r * 0.68, a + w * 0.8, a - w * 0.8, true);
          ctx.closePath();
        }
      });
      // Targeting marks, turning the other way.
      this.brush.glow(0.9, k * 0.7, () => {
        for (let s = 0; s < 3; s++) {
          const a = -spin * 2.4 + (s / 3) * TAU;
          ctx.moveTo(Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.5);
          ctx.arc(0, 0, r * 1.5, a, a + 1.1);
        }
      });
      ctx.restore();
    }
  }

  private drawBlasts(width: number, height: number, now: number) {
    const { ctx } = this;
    this.blasts = this.blasts.filter((b) => now - b.born < BLAST_MS);
    for (const b of this.blasts) {
      const t = Math.max(0, now - b.born) / BLAST_MS, out = 1 - (1 - t) ** 3, fade = (1 - t) ** 1.6;
      if (!this.calm) this.halo(b.at, Math.hypot(width, height) * 0.75, this.brush.rgb, fade * 0.45);
      this.halo(b.at, b.size * (2 + out * 6), this.brush.rgb, fade, 1);
      // The beam comes straight at you, so it is seen as streaks racing outwards.
      this.brush.glow(2.6 * fade + 0.3, fade, () => {
        for (let i = 0; i < 26; i++) {
          const a = i * 2.399 + b.born, from = b.size * (0.8 + out * (3 + (i % 5))), to = from + b.size * (1 + (i % 3)) * fade * 1.6;
          ctx.moveTo(b.at.x + Math.cos(a) * from, b.at.y + Math.sin(a) * from);
          ctx.lineTo(b.at.x + Math.cos(a) * to, b.at.y + Math.sin(a) * to);
        }
      });
      for (const q of [1, 0.7]) this.brush.glow(5 * fade + 0.5, fade * q, () => { const r = b.size * out * 7 * q; ctx.moveTo(b.at.x + r, b.at.y); ctx.arc(b.at.x, b.at.y, r, 0, TAU); });
    }
  }

  // ---- Shield ----

  private drawShield(hand: SpellHand | null, width: number, height: number, now: number, dt: number, zoom: number) {
    const palm = hand && palmCenter(hand.pts);
    if (palm) this.seenAt = now;
    const size = (hand ? handScale(hand.pts) * 1.75 : this.shield?.size ?? 140) * (hand ? zoom : 1);
    if (!this.shield) {
      if (!palm) { this.palm = null; return; }
      this.shield = { ...palm, vx: 0, vy: 0, size: 0, spin: 0, flying: null, trail: [] };
    }
    const s = this.shield;
    s.size += (size - s.size) * Math.min(1, dt * 10);
    if (s.flying === null) {
      // The camera loses a hand for a few frames now and then: keep the shield where it was.
      if (!palm && now - this.seenAt > 300) { this.shield = null; this.palm = null; return; }
      if (!palm) { this.paintShield(s, now); return; }
      const last = this.palm;
      if (last && now > last.t) {
        // Smoothed over a few frames: the camera is slower than the screen.
        const k = Math.min(1, dt * 14), step = dist(palm, last) < size * 2.5 ? 1 : 0;
        s.vx += (((palm.x - last.x) / dt) * step - s.vx) * k;
        s.vy += (((palm.y - last.y) / dt) * step - s.vy) * k;
      }
      s.x += (palm.x - s.x) * Math.min(1, dt * 22);
      s.y += (palm.y - s.y) * Math.min(1, dt * 22);
      s.spin *= Math.exp(-dt * 5);
      const speed = Math.hypot(s.vx, s.vy);
      if (speed > handScale(hand!.pts) * 11) {
        const pace = Math.max(1500, Math.min(2600, speed)) / speed;
        s.vx *= pace; s.vy *= pace;
        s.flying = now;
      }
    } else {
      const was = flyShield(s, palm, width, height, dt, now);
      s.spin += dt * 16;
      s.trail = [...s.trail.slice(-9), { x: s.x, y: s.y }];
      if (was !== "flying") {
        for (let i = 0; i < 24; i++) { const a = Math.random() * TAU, v = 150 + Math.random() * 450; this.brush.spark(s.x, s.y, Math.cos(a) * v, Math.sin(a) * v, STEEL); }
        if (was === "caught") {
          this.brush.ringAt(s, s.size * 2.2);
          if (!palm) { this.shield = null; this.palm = null; return; }
          Object.assign(s, { flying: null, vx: 0, vy: 0, trail: [] });
        } else this.brush.ringAt(s, s.size * 1.6);
      }
    }
    this.palm = palm ? { ...palm, t: now } : null;
    if (s.trail.length > 2) {
      this.brush.glow(s.size * 0.05, 0.45, () => s.trail.forEach((p, i) => this.ctx[i ? "lineTo" : "moveTo"](p.x, p.y)), STEEL);
    }
    this.paintShield(s, now);
  }

  private paintShield(s: Shield, now: number) {
    const { ctx } = this, r = s.size;
    if (r < 4) return;
    ctx.save();
    ctx.globalCompositeOperation = "source-over"; // solid metal, not light
    ctx.translate(s.x, s.y);
    if (s.flying !== null) ctx.scale(1, 0.62 + 0.2 * Math.sin(now / 90)); // wobbles as it flies
    ctx.rotate(s.spin);
    for (const [k, color] of [[1, "#b3202c"], [0.8, "#d9dee6"], [0.6, "#b3202c"], [0.4, "#1f4fa3"]] as const) {
      ctx.beginPath(); ctx.arc(0, 0, r * k, 0, TAU);
      ctx.fillStyle = color; ctx.fill();
      ctx.lineWidth = Math.max(1, r * 0.012); ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.stroke();
    }
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, q = r * (i % 2 ? 0.148 : 0.375);
      ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q);
    }
    ctx.closePath(); ctx.fillStyle = "#eef2f7"; ctx.fill();
    // Brushed metal: the shine stays put while the shield spins under it.
    ctx.rotate(-s.spin);
    const shine = ctx.createConicGradient(0.6, 0, 0);
    for (let i = 0; i <= 8; i++) shine.addColorStop(i / 8, i % 2 ? "rgba(255,255,255,.34)" : "rgba(0,0,0,.22)");
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = shine; ctx.fill();
    ctx.restore();
    this.brush.glow(1.2, 0.6, () => { ctx.moveTo(s.x + r * 1.02, s.y); if (s.flying === null) ctx.arc(s.x, s.y, r * 1.02, 0, TAU); }, STEEL);
  }

  // ---- Time ----

  private drawTime(time: TimeCircle | null, now: number, dt: number) {
    const follow = 1 - Math.exp(-dt * 12);
    if (time) {
      // It glides, so it passes smoothly from both hands to one.
      const was = this.timeAt ?? time;
      this.timeAt = { ...time, at: { x: was.at.x + (time.at.x - was.at.x) * follow, y: was.at.y + (time.at.y - was.at.y) * follow }, size: was.size + (time.size - was.size) * follow, hand: time.hand ?? this.timeAt?.hand ?? null };
    }
    this.timeGrow += ((time?.grow ?? 0) - this.timeGrow) * (1 - Math.exp(-dt * 8));
    this.arm += ((time?.hand ? 1 : 0) - this.arm) * (1 - Math.exp(-dt * 6));
    const c = this.timeAt, k = this.timeGrow;
    if (!c || k < 0.02) { if (!time) this.timeAt = null; return; }
    const { ctx } = this, p = c.at, r = c.size * (2.5 - 0.8 * this.arm);
    this.halo(p, r * 1.3, GREEN, 0.22 * k);
    // It turns with the hands while it is made, and runs backwards as time does.
    const angle = c.turn * 1.6 - c.back * 6 + (c.hand ? Math.atan2(c.hand[9].y - c.hand[0].y, c.hand[9].x - c.hand[0].x) : 0) * this.arm;
    this.eye.draw(ctx, p, r, { angle, x: 1, y: 1 }, k, GREEN, this.calm ? 0 : now);
    this.brush.glow(1.6, k, () => { ctx.moveTo(p.x + Math.cos(angle) * r, p.y + Math.sin(angle) * r); ctx.arc(p.x, p.y, r, angle, angle + TAU * Math.min(1, k * 1.05)); }, GREEN);
    // A dial around it shows how far back you are.
    if (c.back > 0) this.brush.glow(3, k, () => { ctx.moveTo(p.x, p.y - r * 1.09); ctx.arc(p.x, p.y, r * 1.09, -Math.PI / 2, -Math.PI / 2 - TAU * c.back, true); }, GREEN);
    const h = c.hand, size = c.size;
    if (!h || this.arm < 0.03) return;
    const up = Math.atan2(h[9].y - h[0].y, h[9].x - h[0].x);
    // Bracelets of light down the forearm.
    for (let i = 0; i < 3; i++) {
      const d = size * (0.35 + i * 0.5), x = h[0].x - Math.cos(up) * d, y = h[0].y - Math.sin(up) * d, w = size * (0.62 + i * 0.06) * k * this.arm;
      const spin = now / 500 + i;
      this.brush.glow(1.3, k * 0.9 * this.arm, () => {
        ctx.moveTo(x + Math.cos(up + Math.PI / 2) * w, y + Math.sin(up + Math.PI / 2) * w);
        ctx.ellipse(x, y, w, w * 0.28, up + Math.PI / 2, 0, TAU);
        for (let s = 0; s < 4; s++) {
          const a = spin + (s / 4) * TAU, cx = Math.cos(a) * w, cy = Math.sin(a) * w * 0.28, q = up + Math.PI / 2;
          const px = x + cx * Math.cos(q) - cy * Math.sin(q), py = y + cx * Math.sin(q) + cy * Math.cos(q);
          ctx.moveTo(px + 5, py); ctx.arc(px, py, 5, 0, TAU);
        }
      }, GREEN);
    }
    if (time && time.seconds > 0) {
      ctx.font = "700 26px 'Chakra Petch', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = `rgba(190,255,215,${k})`;
      ctx.fillText(`−${time.seconds.toFixed(1)} s`, p.x, Math.max(140, p.y - r * 1.2)); // clear of the labels at the top
    }
  }

  // ---- Webs ----

  private drawWebs(now: number) {
    const { ctx } = this;
    this.webs = this.webs.filter((w) => now - w.born < WEB_STAY_MS);
    for (const w of this.webs) {
      const age = Math.max(0, now - w.born), fly = Math.min(1, age / WEB_FLY_MS), dx = w.to.x - w.from.x, dy = w.to.y - w.from.y;
      const line = Math.max(0, 1 - Math.max(0, age - WEB_LINE_MS) / 400);
      if (line > 0) {
        const len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        // Three strands twisted together, slack at first and tight when they land.
        for (const s of [0, 1, 2]) {
          this.brush.glow(s ? 0.7 : 1.5, line * 0.9, () => {
            for (let i = 0; i <= 30; i++) {
              const k = (i / 30) * fly, off = Math.sin(k * 26 + s * 2.1) * (4 + (1 - fly) * 22) * Math.sin((i / 30) * Math.PI);
              ctx[i ? "lineTo" : "moveTo"](w.from.x + dx * k + nx * off, w.from.y + dy * k + ny * off);
            }
          }, SILK);
        }
      }
      if (fly < 1) continue;
      // The splat opens quickly, hangs there, then fades.
      const open = 1 - Math.exp(-(age - WEB_FLY_MS) / 70), fade = Math.min(1, (WEB_STAY_MS - age) / 900);
      const tip = (i: number, k: number): Pt => {
        const a = (i / w.spokes.length) * TAU + w.spokes[0], r = w.size * w.spokes[i % w.spokes.length] * open * k;
        return { x: w.to.x + Math.cos(a) * r, y: w.to.y + Math.sin(a) * r + (r * r) / (w.size * 14) };
      };
      this.brush.glow(0.95, fade * 0.95, () => {
        for (let i = 0; i < w.spokes.length; i++) { const p = tip(i, 1.12); ctx.moveTo(w.to.x, w.to.y); ctx.lineTo(p.x, p.y); }
      }, SILK);
      this.brush.glow(0.65, fade * 0.9, () => {
        for (const k of [0.2, 0.38, 0.57, 0.77, 0.97]) for (let i = 0; i < w.spokes.length; i++) {
          const a = tip(i, k), b = tip(i + 1 === w.spokes.length ? 0 : i + 1, k);
          // Threads sag towards the middle between spokes.
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          ctx.moveTo(a.x, a.y);
          ctx.quadraticCurveTo(mx + (w.to.x - mx) * 0.24, my + (w.to.y - my) * 0.24, b.x, b.y);
        }
      }, SILK);
    }
  }

  // ---- Vibranium pulse ----

  private drawPulses(width: number, height: number, now: number) {
    const { ctx } = this, far = Math.hypot(width, height) * 0.7;
    this.pulses = this.pulses.filter((p) => now - p.born < PULSE_MS);
    for (const p of this.pulses) {
      const t = Math.max(0, now - p.born) / PULSE_MS, out = 1 - (1 - t) ** 2.4, fade = (1 - t) ** 1.3, r = far * out;
      this.halo(p.at, p.size * 5 * (1 - t * 0.5), VIBRANIUM, fade * 0.8, 0.7);
      for (const q of [1, 0.86, 0.7]) {
        this.brush.glow(5 * fade + 0.6, fade * q, () => { ctx.moveTo(p.at.x + r * q, p.at.y); ctx.arc(p.at.x, p.at.y, r * q, 0, TAU); }, VIBRANIUM);
      }
      // A lattice of hexagons lights up as the wave passes over it.
      const cell = 54, reach = 170;
      this.brush.glow(0.8, fade * 0.8, () => {
        for (let row = 0; row * cell * 0.87 < height + cell; row++) for (let col = 0; col * cell < width + cell; col++) {
          const x = col * cell + (row % 2 ? cell / 2 : 0), y = row * cell * 0.87, behind = r - Math.hypot(x - p.at.x, y - p.at.y);
          if (behind < 0 || behind > reach) continue;
          const s = cell * 0.5 * (1 - behind / reach);
          for (let i = 0; i <= 6; i++) { const a = Math.PI / 6 + (i / 6) * TAU; ctx[i ? "lineTo" : "moveTo"](x + Math.cos(a) * s, y + Math.sin(a) * s); }
        }
      }, VIBRANIUM);
    }
  }

  private drawStones(now: number) {
    this.stones = this.stones.filter((s) => now - s.born < STONES_MS);
    for (const s of this.stones) {
      const t = Math.max(0, now - s.born) / STONES_MS, fade = (1 - t) ** 1.2;
      if (!this.calm) this.halo(s.hand[5], s.size * (2 + t * 14), "255,225,170", fade * 0.7, 1);
      s.hand.forEach((p, i) => this.halo(p, s.size * 0.75, STONES[i], fade, 0.8));
    }
  }
}
