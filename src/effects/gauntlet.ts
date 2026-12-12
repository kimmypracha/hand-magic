// The Infinity Gauntlet, worn over the tracked hand. It forms from the cuff to the fingertips,
// then the six stones light up one by one.
import { dist, handScale, type Hand, type Pt } from "../lib/gestures";

const TAU = Math.PI * 2;
/** Where each stone sits, its colour, and its name in the films. */
const STONES: { at: number | "back"; rgb: string }[] = [
  { at: 5, rgb: "176,60,255" }, // power
  { at: 9, rgb: "40,120,255" }, // space
  { at: 13, rgb: "255,40,50" }, // reality
  { at: 17, rgb: "255,130,20" }, // soul
  { at: 2, rgb: "30,235,110" }, // time
  { at: "back", rgb: "255,214,40" }, // mind
];
const FINGERS = [[1, 2, 3, 4], [17, 18, 19, 20], [13, 14, 15, 16], [9, 10, 11, 12], [5, 6, 7, 8]];

const part = (grow: number, from: number, to: number) => Math.min(1, Math.max(0, (grow - from) / (to - from)));
const mix = (a: Pt, b: Pt, k: number): Pt => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

export class Gauntlet {
  private hand: Pt[] | null = null;
  private grow = 0;

  constructor(private ctx: CanvasRenderingContext2D, private calm: boolean) {}

  clear() { this.grow = 0; this.hand = null; }

  /** `on`: worn now. `surge` 0 to 1: the stones burn brighter as the fingers press together. */
  draw(hand: Hand | null, on: boolean, surge: number, now: number, dt: number) {
    this.grow = on ? Math.min(1, this.grow + dt / 1.1) : Math.max(0, this.grow - dt / 0.6);
    if (!this.grow) { this.hand = null; return; }
    if (hand) {
      // Metal must not tremble, so follow the hand a little more smoothly than the camera does.
      const k = 1 - Math.exp(-dt * 26);
      this.hand = this.hand ? this.hand.map((p, i) => mix(p, hand[i], k)) : hand.map((p) => ({ x: p.x, y: p.y }));
    }
    const h = this.hand;
    if (!h) return;
    const { ctx, grow } = this, z = handScale(h);
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    this.cuff(h, z, part(grow, 0, 0.25));
    this.palm(h, z, part(grow, 0.15, 0.4));
    FINGERS.forEach((f, i) => this.finger(h, f, z * (i ? 0.25 : 0.29), part(grow, 0.3 + i * 0.03, 0.55 + i * 0.03)));
    ctx.restore();
    STONES.forEach((s, i) => {
      const at = s.at === "back" ? mix(mix(h[5], h[17], 0.5), h[0], 0.38) : h[s.at];
      this.stone(at, z * (s.at === "back" ? 0.17 : 0.105), s.rgb, part(grow, 0.62 + i * 0.05, 0.72 + i * 0.05), surge, now + i * 300);
    });
  }

  /** Gold lit from the upper left: bright edge, warm body, dark far side. */
  private gold(a: Pt, b: Pt) {
    const g = this.ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    for (const [k, c] of [[0, "#5c3708"], [0.18, "#c98f28"], [0.36, "#ffe9a0"], [0.5, "#d9a036"], [0.78, "#8a5710"], [1, "#3d2405"]] as const) g.addColorStop(k, c);
    return g;
  }

  private outline(path: () => void, fill: CanvasGradient, width: number) {
    const { ctx } = this;
    ctx.beginPath(); path(); ctx.closePath();
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#2a1803"; ctx.lineWidth = width; ctx.stroke();
    ctx.fillStyle = fill; ctx.fill();
  }

  private cuff(h: Pt[], z: number, k: number) {
    if (!k) return;
    const { ctx } = this, len = dist(h[0], h[9]) || 1;
    const u = { x: (h[0].x - h[9].x) / len, y: (h[0].y - h[9].y) / len }, v = { x: -u.y, y: u.x };
    const at = (along: number, side: number): Pt => ({ x: h[0].x + u.x * along * z + v.x * side * z, y: h[0].y + u.y * along * z + v.y * side * z });
    ctx.globalAlpha = k;
    const far = -0.1 + 1.15 * k, wide = (t: number) => 0.36 + 0.17 * t;
    const [a, b, c, d] = [at(-0.1, -wide(0)), at(-0.1, wide(0)), at(far, wide(1)), at(far, -wide(1))];
    this.outline(() => { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); }, this.gold(at(0.4, -0.5), at(0.4, 0.5)), z * 0.05);
    // Raised bands round the cuff.
    for (const t of [0.02, 0.2, 0.86, 1]) {
      const s = -0.1 + (far + 0.1) * t, w = wide(t) * 1.05, p = at(s, -w), q = at(s, w);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
      ctx.strokeStyle = "#2a1803"; ctx.lineWidth = z * 0.095; ctx.stroke();
      ctx.strokeStyle = this.gold(p, q); ctx.lineWidth = z * 0.065; ctx.stroke();
    }
    // A pattern pressed into the middle.
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) { const p = at(-0.1 + (far + 0.1) * (i % 2 ? 0.34 : 0.72), -0.34 + i * 0.085); ctx[i ? "lineTo" : "moveTo"](p.x, p.y); }
    ctx.strokeStyle = "rgba(60,34,4,.75)"; ctx.lineWidth = z * 0.025; ctx.stroke();
  }

  private palm(h: Pt[], z: number, k: number) {
    if (!k) return;
    const { ctx } = this;
    ctx.globalAlpha = k;
    const middle = mix(h[0], h[9], 0.55);
    const rim = [h[0], h[1], h[5], h[9], h[13], h[17]].map((p) => { const d = dist(p, middle) || 1; return mix(middle, p, 1 + (z * 0.13) / d); });
    const across = { x: (h[17].x - h[5].x) * 0.65, y: (h[17].y - h[5].y) * 0.65 };
    const gold = this.gold({ x: middle.x - across.x, y: middle.y - across.y }, { x: middle.x + across.x, y: middle.y + across.y });
    this.outline(() => {
      const last = mix(rim[5], rim[0], 0.5);
      ctx.moveTo(last.x, last.y);
      rim.forEach((p, i) => { const to = mix(p, rim[(i + 1) % 6], 0.5); ctx.quadraticCurveTo(p.x, p.y, to.x, to.y); });
    }, gold, z * 0.05);
    // Seams between the plates.
    ctx.strokeStyle = "rgba(50,28,3,.6)"; ctx.lineWidth = z * 0.022;
    for (const i of [5, 9, 13, 17]) { const a = mix(h[i], h[0], 0.2), b = mix(h[i], h[0], 0.62); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }

  private finger(h: Pt[], joints: number[], width: number, k: number) {
    if (!k) return;
    const { ctx } = this;
    ctx.globalAlpha = Math.min(1, k * 2);
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const seen = part(k, i / 3, (i + 1) / 3);
      if (!seen) return;
      const a = h[joints[i]], b = mix(a, h[joints[i + 1]], seen), w = width * (1 - i * 0.09), len = dist(a, b);
      const line = (color: string | CanvasGradient, lw: number, dx = 0, dy = 0) => {
        ctx.beginPath(); ctx.moveTo(a.x + dx, a.y + dy); ctx.lineTo(b.x + dx + 0.01, b.y + dy);
        ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
      };
      line("#2a1803", w * 1.16);
      // Shaded across the finger, so each plate looks round.
      const nx = len > 1 ? -(b.y - a.y) / len : 1, ny = len > 1 ? (b.x - a.x) / len : 0, lit = nx + ny < 0 ? 1 : -1;
      const o = (w / 2) * lit, m = mix(a, b, 0.5);
      line(this.gold({ x: m.x + nx * o, y: m.y + ny * o }, { x: m.x - nx * o, y: m.y - ny * o }), w);
      line("rgba(255,248,214,.55)", w * 0.1, nx * o * 0.45, ny * o * 0.45);
      // The joint: a ridge where two plates meet.
      ctx.beginPath(); ctx.arc(b.x, b.y, w * 0.4, 0, TAU);
      ctx.strokeStyle = "rgba(50,28,3,.55)"; ctx.lineWidth = w * 0.09; ctx.stroke();
    }
  }

  private stone(p: Pt, r: number, rgb: string, k: number, surge: number, now: number) {
    if (!k) return;
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = Math.min(1, k * 3);
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.38, 0, TAU); ctx.fillStyle = "#2a1803"; ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.26, 0, TAU); ctx.fillStyle = this.gold({ x: p.x - r, y: p.y - r }, { x: p.x + r, y: p.y + r }); ctx.fill();
    const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.35, r * 0.05, p.x, p.y, r);
    g.addColorStop(0, "#fff"); g.addColorStop(0.3, `rgb(${rgb})`); g.addColorStop(1, `rgba(${rgb},.75)`);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.86, 0, 0, TAU); ctx.fillStyle = g; ctx.fill();
    // Light: a flash as it wakes, a slow pulse after that, and a blaze before the snap.
    ctx.globalCompositeOperation = "lighter";
    const wake = k < 1 ? 1 - k : 0, pulse = this.calm ? 0.5 : 0.45 + 0.12 * Math.sin(now / 260);
    const size = r * (3.4 + wake * 7 + surge * 4.5), glow = Math.min(1, (pulse + wake + surge * 0.6) * Math.min(1, k * 2));
    const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size);
    halo.addColorStop(0, `rgba(${rgb},${glow})`); halo.addColorStop(0.35, `rgba(${rgb},${glow * 0.32})`); halo.addColorStop(1, `rgba(${rgb},0)`);
    ctx.globalAlpha = 1; ctx.fillStyle = halo;
    ctx.fillRect(p.x - size, p.y - size, size * 2, size * 2);
    ctx.restore();
  }
}
