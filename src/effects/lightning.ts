// Lightning that behaves like lightning: separate strikes that fork, taper, flicker and are gone.
// One hand throws them out in every direction. Two hands close the circuit between them.
import { dist, handScale, palmCenter, type Hand, type Pt } from "../lib/gestures";

const TAU = Math.PI * 2;
const TIPS = [4, 8, 12, 16, 20];

/** One line of a strike. `width` is where it leaves; it narrows to `end` times that. */
export type Branch = { pts: Pt[]; width: number; end: number };
type Strike = { branches: Branch[]; born: number; life: number; power: number; hand: number; at: Pt; seed: number };

/** A jagged path from a to b: each pass splits every segment and pushes its middle sideways. */
export function boltPath(a: Pt, b: Pt, rough = 0.22, passes = 5, rnd: () => number = Math.random): Pt[] {
  let pts = [a, b];
  for (let pass = 0; pass < passes; pass++) {
    const next: Pt[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i];
      const push = (rnd() - 0.5) * 2 * rough;
      next.push({ x: (p.x + q.x) / 2 - (q.y - p.y) * push, y: (p.y + q.y) / 2 + (q.x - p.x) * push }, q);
    }
    pts = next;
  }
  return pts;
}

/** A bolt with forks, and forks on its forks. `end`: 1 keeps its width, 0 runs out to a point. */
export function strike(a: Pt, b: Pt, width: number, end: number, forks: number, rnd: () => number = Math.random): Branch[] {
  const len = dist(a, b);
  const pts = boltPath(a, b, 0.26, len > 700 && width > 8 ? 7 : len > 320 ? 6 : len > 110 ? 5 : 4, rnd);
  const out: Branch[] = [{ pts, width, end }];
  if (len < 40 || width < 0.7) return out;
  for (let i = 0; i < forks; i++) {
    const at = 0.12 + rnd() * 0.75, k = Math.floor(at * (pts.length - 1)), from = pts[k];
    const way = Math.atan2(b.y - a.y, b.x - a.x) + (rnd() < 0.5 ? -1 : 1) * (0.35 + rnd() * 0.75);
    const reach = len * (0.14 + rnd() * 0.34) * (1.15 - at * 0.6);
    const to = { x: from.x + Math.cos(way) * reach, y: from.y + Math.sin(way) * reach };
    out.push(...strike(from, to, width * (1 - at * (1 - end)) * (0.35 + rnd() * 0.25), 0, forks > 2 ? 2 : forks - 1, rnd));
  }
  return out;
}

export class Lightning {
  private strikes: Strike[] = [];
  private nextAt = [0, 0];
  private bigAt = 0;
  private hugeAt = 0;
  /** The same bolt finds its way again a moment later, like real lightning. */
  private again: { at: number; from: Pt; to: Pt; width: number; power: number; palm: Pt }[] = [];
  /** How brightly the strikes light the room now, 0 to 1. */
  flash = 0;
  /** How hard the last strike shook the camera, 0 to 1. */
  shake = 0;

  constructor(private ctx: CanvasRenderingContext2D, private calm: boolean, private spark: (x: number, y: number, vx: number, vy: number) => void) {}

  clear() { this.strikes = []; this.again = []; this.flash = this.shake = 0; }

  draw(hands: Hand[], width: number, height: number, rgb: string, zoom: number, now: number, dt: number) {
    const palms = hands.map(palmCenter);
    if (hands.length === 2) this.connect(hands, palms, zoom, now);
    else if (hands.length === 1) this.discharge(hands[0], palms[0], width, height, zoom, now);
    // Falls fast after each strike, but never flickers hard: the room only flashes for the biggest, about once a second.
    this.flash += ((hands.length ? 0.3 : 0) - this.flash) * (1 - Math.exp(-dt * 7));
    this.shake *= Math.exp(-dt * 9);
    if (!hands.length) this.again = [];
    this.again = this.again.filter((r) => {
      if (now < r.at) return true;
      this.add(strike(r.from, r.to, r.width, 0.16, 4), r.power, 120 + Math.random() * 130, 0, r.palm, now);
      return false;
    });
    this.strikes = this.strikes.filter((s) => now - s.born < s.life && s.hand < hands.length);
    for (const s of this.strikes) this.paint(s, palms[s.hand], rgb, now);
    hands.forEach((h, i) => this.source(palms[i], handScale(h) * zoom, rgb, hands.length === 2, now));
  }

  private add(branches: Branch[], power: number, life: number, hand: number, at: Pt, now: number) {
    this.strikes.push({ branches, born: now, life, power, hand, at, seed: Math.random() * 100 });
  }

  /** One hand: strike after strike, from the fingers and the palm, at uneven moments. */
  private discharge(h: Hand, palm: Pt, width: number, height: number, zoom: number, now: number) {
    const size = handScale(h) * zoom;
    if (now >= this.nextAt[0]) {
      // Three sizes: crackle all the time, big bolts often, and now and then one as thick as a tree.
      const huge = now >= this.hugeAt, big = huge || now >= this.bigAt;
      this.nextAt[0] = now + (this.calm ? 450 : Math.random() < 0.08 ? 80 + Math.random() * 90 : 12 + Math.random() * 38);
      for (let i = 0, n = big && !this.calm ? 2 : 1; i < n; i++) {
        const giant = huge && i === 0, tip = h[TIPS[Math.floor(Math.random() * 5)]], fromFinger = !giant && Math.random() < 0.5;
        const from = fromFinger ? tip : palm;
        const way = fromFinger ? Math.atan2(tip.y - palm.y, tip.x - palm.x) + (Math.random() - 0.5) * 1.5 : Math.random() * TAU;
        const reach = big ? Math.hypot(width, height) * (0.5 + Math.random() * 0.45) : size * (2 + Math.random() ** 1.3 * 6);
        const to = { x: from.x + Math.cos(way) * reach, y: from.y + Math.sin(way) * reach };
        const w = (giant ? 19 + Math.random() * 9 : big ? 9 + Math.random() * 5 : 3 + Math.random() ** 2 * 5) * Math.sqrt(zoom);
        this.add(strike(from, to, w, giant ? 0.28 : 0.12, big ? 7 : 3), big ? 1 : 0.85, big ? 240 + Math.random() * 160 : 110 + Math.random() * 200, 0, palm, now);
        if (big && !this.calm) for (let k = 1; k <= (giant ? 2 : 1); k++) this.again.push({ at: now + k * (70 + Math.random() * 60), from, to, width: w * (0.75 - k * 0.15), power: 1, palm });
        for (let k = 0; k < (giant ? 45 : big ? 18 : 3); k++) { const v = 200 + Math.random() * (giant ? 1100 : 650), a = way + (Math.random() - 0.5) * (giant ? 2.6 : 1.6); this.spark(from.x, from.y, Math.cos(a) * v, Math.sin(a) * v); }
      }
      if (big) this.bigAt = now + (this.calm ? 2500 : 260 + Math.random() * 420);
      if (huge) { this.hugeAt = now + (this.calm ? 5000 : 950 + Math.random() * 1100); this.flash = this.calm ? 0.5 : 1; if (!this.calm) this.shake = 1; }
    }
  }

  /** Two hands: several strands from palm to palm that break and strike again, so it is never still. */
  private connect(hands: Hand[], [a, b]: Pt[], zoom: number, now: number) {
    const far = dist(a, b);
    const strands = this.strikes.filter((s) => s.hand === 0 && s.power >= 0.9).length;
    for (let i = strands; i < (this.calm ? 2 : 5); i++) {
      const main = i === 0, sag = { x: 0, y: 0 };
      // The strands bow apart in the middle and meet in both palms.
      const bow = (Math.random() - 0.5) * far * (main ? 0.12 : 0.34);
      sag.x = (a.x + b.x) / 2 - ((b.y - a.y) / (far || 1)) * bow;
      sag.y = (a.y + b.y) / 2 + ((b.x - a.x) / (far || 1)) * bow;
      // Every second or so a surge goes through, several times as thick.
      const surge = main && now >= this.hugeAt;
      if (surge) { this.hugeAt = now + (this.calm ? 4000 : 900 + Math.random() * 900); this.flash = this.calm ? 0.5 : 1; if (!this.calm) this.shake = 0.8; }
      const w = (surge ? 20 + Math.random() * 8 : main ? 9 + Math.random() * 3 : 3 + Math.random() * 3.5) * Math.sqrt(zoom);
      this.add([...strike(a, sag, w, 1, main ? 4 : 2), ...strike(sag, b, w, 1, main ? 4 : 2)], main ? 1 : 0.9, (this.calm ? 500 : 70) + Math.random() * 130, 0, a, now);
    }
    // Thin ones jump from finger to finger.
    if (now >= this.nextAt[1]) {
      this.nextAt[1] = now + (this.calm ? 600 : 40 + Math.random() * 90);
      const tip = TIPS[Math.floor(Math.random() * 5)];
      this.add(strike(hands[0][tip], hands[1][TIPS[Math.floor(Math.random() * 5)]], 1.6, 1, 2), 0.6, 60 + Math.random() * 90, 0, a, now);
    }
  }

  /** The bright point the lightning leaves from. */
  private source(p: Pt, size: number, rgb: string, joined: boolean, now: number) {
    const { ctx } = this, r = size * (joined ? 1.15 : 0.85) * (0.8 + Math.random() * 0.35 + 0.1 * Math.sin(now / 60));
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, "rgba(240,250,255,.95)");
    g.addColorStop(0.1, "rgba(190,232,255,.6)");
    g.addColorStop(0.3, `rgba(${rgb},.28)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  }

  private paint(s: Strike, palm: Pt, rgb: string, now: number) {
    const { ctx } = this, t = Math.max(0, now - s.born) / s.life;
    // Full at once, then fading with a stutter, like the strike finding its way again.
    const glow = s.power * (1 - t ** 2.2) * (0.72 + 0.28 * Math.sin(now * 0.09 + s.seed));
    if (glow <= 0.01) return;
    ctx.save();
    ctx.translate(palm.x - s.at.x, palm.y - s.at.y); // stays on a moving hand
    const line = (grow: number, plus: number, color: string) => {
      ctx.strokeStyle = color;
      // Branches of about the same width share a path, so crossings do not add up to white blobs.
      for (const [from, to] of [[12, 99], [4, 12], [1.6, 4], [0, 1.6]]) {
        const some = s.branches.filter((b) => b.width > from && b.width <= to);
        if (!some.length) continue;
        ctx.lineWidth = Math.max(...some.map((b) => b.width)) * grow + plus;
        ctx.beginPath();
        for (const b of some) b.pts.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](p.x, p.y));
        ctx.stroke();
      }
    };
    if (s.branches[0].width > 5) line(12, 44, `rgba(${rgb},${0.05 * glow})`);
    line(8, 20, `rgba(${rgb},${0.09 * glow})`);
    line(4, 7, `rgba(${rgb},${0.2 * glow})`);
    // Many thin steps from blue to white, so a thick bolt looks round and hot, not like a flat band. Thin ones need only two.
    const thick = s.branches.filter((b) => b.width > 5), thin = s.branches.filter((b) => b.width <= 5);
    const white = (alpha: number) => `rgba(232,248,255,${Math.min(1, alpha * glow * 1.15)})`;
    if (thick.length) {
      for (const [grow, plus, alpha] of [[2.9, 2.6, 0.13], [2.3, 2, 0.18], [1.8, 1.5, 0.26], [1.4, 1, 0.36]]) this.ribbon(thick, grow, plus, `rgba(${rgb},${alpha * glow})`);
      for (const [grow, alpha] of [[1.05, 0.3], [0.78, 0.45], [0.5, 0.8]]) this.ribbon(thick, grow, 0.5, white(alpha));
    }
    this.ribbon(thin, 2.1, 1.4, `rgba(${rgb},${0.8 * glow})`);
    this.ribbon(thin, 1, 0.5, white(1));
    ctx.restore();
  }

  /** The bolt itself, as a shape that narrows along its length. */
  private ribbon(branches: Branch[], grow: number, plus: number, color: string) {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const { pts, width, end } of branches) {
      const side = pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], len = dist(a, b) || 1;
        const w = ((width * (1 - (i / (pts.length - 1)) * (1 - end))) * grow + plus) / 2;
        return { p, x: (-(b.y - a.y) / len) * w, y: ((b.x - a.x) / len) * w };
      });
      side.forEach(({ p, x, y }, i) => ctx[i ? "lineTo" : "moveTo"](p.x + x, p.y + y));
      for (let i = side.length - 1; i >= 0; i--) ctx.lineTo(side[i].p.x - side[i].x, side[i].p.y - side[i].y);
      ctx.closePath();
    }
    ctx.fill();
  }
}
