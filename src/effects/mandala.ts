// The sorcerer's mandala: a burning rim, a band of runes, interlaced squares and a star in the middle.
// The rim is live fire. Each of the other layers is painted once, large, with its glow, and then spun and tilted as a picture. That keeps
// hundreds of fine lines sharp without drawing them again on every frame.
import { dist, handScale, type Hand } from "../lib/gestures";

const TAU = Math.PI * 2;
const SIZE = 1000; // pixels of each layer
const R = SIZE * 0.41; // radius 1 in the drawing; the rest is room for glow and flames

/** The same numbers every time, so the runes do not change between visits. */
function seeded(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

type Pen = { ring: (r: number, w?: number) => void; line: (points: [number, number][], w?: number, close?: boolean) => void };
const polar = (r: number, a: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];

/** A star or polygon: `sides` corners, joining every `step`th one. */
function star(pen: Pen, sides: number, step: number, r: number, turn: number, w?: number) {
  for (let i = 0; i < sides; i++) pen.line([polar(r, turn + (i / sides) * TAU), polar(r, turn + ((i + step) / sides) * TAU)], w);
}

function runes(pen: Pen, rnd: () => number) {
  const inner = 0.8, outer = 0.925;
  pen.ring(inner - 0.012, 1.8);
  pen.ring(outer + 0.006, 1.1);
  const slots = 48;
  for (let i = 0; i < slots; i++) {
    const at = (i / slots) * TAU, wide = TAU / slots;
    if (i % 8 === 0) {
      // A seal divides the words.
      for (const k of [0.28, 0.72]) pen.line([polar(inner, at + wide * k), polar(outer, at + wide * k)], 1.6);
      pen.line([0, 1, 2, 3].map((c) => { const [x, y] = polar(1, (c / 4) * TAU); return polar((inner + outer) / 2 + x * 0.03, at + wide * 0.5 + y * 0.032); }), 1.4, true);
      continue;
    }
    // One rune: a few straight strokes between points of a small grid, like cut in stone.
    const p = (x: number, y: number) => polar(inner + 0.016 + y * (outer - inner - 0.032), at + wide * (0.14 + x * 0.72));
    const pick = () => [Math.floor(rnd() * 3) / 2, Math.floor(rnd() * 4) / 3] as const;
    if (rnd() < 0.75) { const x = rnd() < 0.5 ? 0 : 1; pen.line([p(x, 0), p(x, 1)], 1.6); }
    let last = pick();
    for (let s = 0, n = 2 + Math.floor(rnd() * 3); s < n; s++) {
      const next = pick();
      if (next[0] !== last[0] || next[1] !== last[1]) pen.line([p(...last), p(...next)], 1.5);
      last = next;
    }
    if (rnd() < 0.3) { const [x, y] = pick(); pen.line([p(x, y), p(x + 0.12, y)], 2.6); }
  }
}

function weave(pen: Pen) {
  pen.ring(0.755, 2);
  pen.ring(0.725, 1);
  // Small marks between the rings.
  for (let i = 0; i < 96; i++) if (i % 4) pen.line([polar(0.73, (i / 96) * TAU), polar(0.75, (i / 96) * TAU)], 0.9);
  // Three squares, each a double band, laid over each other.
  for (let s = 0; s < 3; s++) {
    const turn = (s / 12) * TAU;
    star(pen, 4, 1, 0.72, turn, 1.9);
    star(pen, 4, 1, 0.655, turn, 1);
    for (let c = 0; c < 4; c++) { const a = turn + (c / 4) * TAU; pen.line([polar(0.655, a), polar(0.72, a)], 1); }
  }
  star(pen, 12, 5, 0.7, 0, 0.7);
  // A ring of battlements facing the middle.
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU, w = TAU / 12;
    pen.line([polar(0.4, a - w * 0.5), polar(0.46, a - w * 0.3), polar(0.46, a - w * 0.16), polar(0.415, a), polar(0.46, a + w * 0.16), polar(0.46, a + w * 0.3), polar(0.4, a + w * 0.5)], 1.4);
  }
  pen.ring(0.375, 1.6);
}

function heart(pen: Pen) {
  pen.ring(0.345, 1.1);
  star(pen, 8, 3, 0.34, 0, 1.5);
  pen.ring(0.215, 1.6);
  star(pen, 4, 1, 0.21, 0.2, 1.2);
  star(pen, 4, 1, 0.21, 0.2 + TAU / 8, 1.2);
  pen.ring(0.145, 1);
  star(pen, 4, 1, 0.14, 0.45, 1.2);
  pen.ring(0.05, 1.6);
  for (let i = 0; i < 8; i++) pen.line([polar(0.06, (i / 8) * TAU), polar(0.095, (i / 8) * TAU)], 1.2);
}

/** Each layer, how fast it turns (radians a second), and when it unfolds (0 to 1). */
const LAYERS: { paint: (pen: Pen, rnd: () => number) => void; spin: number; from: number; seed: number }[] = [
  { paint: runes, spin: -0.28, from: 0.25, seed: 5 },
  { paint: weave, spin: 0.42, from: 0.1, seed: 1 },
  { paint: heart, spin: -0.8, from: 0, seed: 1 },
];

function paintLayer(layer: (typeof LAYERS)[number], rgb: string, hot: string) {
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const ctx = c.getContext("2d")!;
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.globalCompositeOperation = "lighter";
  const pass = (color: string, grow: number, plus: number) => {
    ctx.strokeStyle = color;
    const stroke = (w: number) => { ctx.lineWidth = w * grow + plus; ctx.stroke(); };
    layer.paint({
      ring: (r, w = 1.5) => { ctx.beginPath(); ctx.arc(0, 0, r * R, 0, TAU); stroke(w); },
      line: (points, w = 1.5, close = false) => {
        ctx.beginPath();
        points.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x * R, y * R));
        if (close) ctx.closePath();
        stroke(w);
      },
    }, seeded(layer.seed));
  };
  // A little darker than the spell colour: light on light adds up, and ember would turn yellow.
  const deep = rgb.split(",").map((v, _, all) => Math.round(+v === Math.max(...all.map(Number)) ? +v : +v * 0.72)).join(",");
  pass(`rgba(${deep},.8)`, 1.6, 1.4);
  pass(`rgba(${hot},.42)`, 0.55, 0); // the hot middle of each line
  // Glow: shrink the picture and blow it up again. Blurring every stroke took two seconds.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingQuality = "high";
  for (const [shrink, alpha] of [[6, 0.32], [18, 0.45]]) {
    const small = document.createElement("canvas");
    small.width = small.height = Math.round(SIZE / shrink);
    const sctx = small.getContext("2d")!;
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(c, 0, 0, small.width, small.width);
    ctx.globalAlpha = alpha;
    ctx.drawImage(small, 0, 0, SIZE, SIZE);
  }
  return c;
}

export type Tilt = { angle: number; x: number; y: number };

/** How a flat disc on the palm looks from here: turned with the hand, and squashed as the palm turns away. */
export function palmTilt(h: Hand): Tilt & { size: number } {
  const up = handScale(h), across = dist(h[5], h[17]) / 0.75; // a palm is about 0.75 as wide as it is long, measured in photos
  const size = Math.max(up, across, 1);
  return { angle: Math.atan2(h[9].y - h[0].y, h[9].x - h[0].x) + Math.PI / 2, x: Math.max(0.4, across / size), y: Math.max(0.4, up / size), size };
}

type Ember = { x: number; y: number; vx: number; vy: number; life: number; fade: number; curl: number };

/**
 * The burning rim: sparks thrown off a spinning ring, like from a grinding wheel. Positions are on the
 * disc (the rim is at 1), so the fire moves and tilts with the hand.
 */
export class RimFire {
  private embers: Ember[] = [];
  private owed = 0;
  private spin = 0;

  clear() { this.embers = []; }
  get count() { return this.embers.length; }

  step(grow: number, dt: number, calm: boolean) {
    this.spin += dt * 5.5;
    this.owed += dt * (calm ? 70 : 1250) * Math.max(0, (grow - 0.3) / 0.7);
    for (; this.owed >= 1; this.owed--) {
      if (this.embers.length >= 1100) continue;
      // More of it leaves from a few hot spots that race round, so the fire is uneven and alive.
      const a = Math.random() < 0.45 ? this.spin + Math.floor(Math.random() * 5) * (TAU / 5) + Math.random() ** 2 * 0.7 : Math.random() * TAU;
      const fast = Math.random() ** 2.2, v = 0.7 + fast * 2.6, out = (Math.random() - 0.12) * (0.25 + fast * 0.75), q = 0.95 + Math.random() * 0.06;
      this.embers.push({ x: Math.cos(a) * q, y: Math.sin(a) * q, vx: -Math.sin(a) * v + Math.cos(a) * out, vy: Math.cos(a) * v + Math.sin(a) * out,
        life: 1, fade: 1 / (0.16 + Math.random() ** 2 * 0.75), curl: 0.6 + Math.random() * 0.8 });
    }
    const drag = Math.exp(-dt * 1.6);
    this.embers = this.embers.filter((e) => (e.life -= dt * e.fade) > 0);
    for (const e of this.embers) {
      // Held to the ring at first, and let go as it cools.
      const pull = e.life * e.curl * (e.vx * e.vx + e.vy * e.vy) / (Math.hypot(e.x, e.y) || 1);
      e.vx = (e.vx - e.x * pull * dt) * drag;
      e.vy = (e.vy - e.y * pull * dt) * drag;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D, toScreen: (x: number, y: number) => readonly [number, number], radius: number, grow: number, rgb: string, now: number) {
    const own = rgb.split(",").map(Number), t = now / 1000;
    const heat = (white: number, dark: number) => own.map((c) => Math.round((c + (255 - c) * white) * dark)).join(",");
    const colors = [heat(0.78, 1), heat(0.42, 1), heat(0.08, 1), heat(0, 0.75)];
    const thin = Math.max(0.6, radius / 260);
    // The ring itself never holds still either: it is torn and redrawn on every frame.
    for (const [rough, color, width] of [[0.03, `rgba(${colors[2]},${0.16 * grow})`, 16], [0.036, `rgba(${colors[2]},${0.5 * grow})`, 3.2], [0.022, `rgba(${colors[0]},${0.75 * grow})`, 1.3]] as const) {
      ctx.beginPath();
      for (let i = 0; i <= 150; i++) {
        const a = (i / 150) * TAU, wave = Math.sin(a * 7 - t * 15) * 0.35 + Math.sin(a * 19 + t * 27) * 0.3;
        const [x, y] = toScreen(Math.cos(a) * (0.975 + rough * (wave + (Math.random() - 0.5) * 1.2)), Math.sin(a) * (0.975 + rough * (wave + (Math.random() - 0.5) * 1.2)));
        ctx[i ? "lineTo" : "moveTo"](x, y);
      }
      ctx.strokeStyle = color; ctx.lineWidth = width * thin; ctx.stroke();
    }
    // One path for each heat, so a thousand sparks cost a few strokes.
    const paths = colors.map(() => new Path2D());
    for (const e of this.embers) {
      const path = paths[Math.min(3, Math.floor((1 - e.life) * 4))], tail = 0.045;
      path.moveTo(...toScreen(e.x, e.y));
      path.lineTo(...toScreen(e.x - e.vx * tail, e.y - e.vy * tail));
    }
    paths.forEach((p, i) => {
      if (i < 3) { ctx.strokeStyle = `rgba(${colors[2]},${0.12 * grow})`; ctx.lineWidth = 7 * thin; ctx.stroke(p); }
      ctx.strokeStyle = `rgba(${colors[i]},${grow * [0.95, 0.9, 0.85, 0.6][i]})`; ctx.lineWidth = [2.2, 1.9, 1.6, 1.2][i] * thin; ctx.stroke(p);
    });
  }
}

export class Mandala {
  private layers: HTMLCanvasElement[] = [];
  private rgb = "";

  /** `hot`: the colour in the middle of each line. */
  constructor(private hot = "255,200,130") {}

  /** Paint the layers ahead of time, so the first circle opens smoothly. */
  prepare(rgb: string) {
    if (this.rgb === rgb) return;
    this.rgb = rgb;
    this.layers = LAYERS.map((l) => paintLayer(l, rgb, this.hot));
  }

  /** `grow` 0 to 1 unfolds it from the middle outwards. */
  draw(ctx: CanvasRenderingContext2D, at: { x: number; y: number }, radius: number, tilt: Tilt, grow: number, rgb: string, now: number) {
    this.prepare(rgb);
    const t = now / 1000, half = (SIZE / 2 / R) * radius;
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(tilt.angle);
    ctx.scale(tilt.x, tilt.y);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.25);
    g.addColorStop(0, `rgba(${rgb},${0.2 * grow})`);
    g.addColorStop(0.75, `rgba(${rgb},${0.1 * grow})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(-radius * 1.25, -radius * 1.25, radius * 2.5, radius * 2.5);
    LAYERS.forEach((l, i) => {
      const k = Math.min(1, Math.max(0, (grow - l.from) / (0.95 - l.from)));
      if (!k) return;
      const open = 1 - (1 - k) ** 3;
      ctx.save();
      // Layers wind up into place as they open.
      ctx.rotate(t * l.spin - (1 - open) * 2.4 * Math.sign(l.spin));
      ctx.globalAlpha = open;
      const s = half * (0.55 + 0.45 * open);
      ctx.drawImage(this.layers[i], -s, -s, s * 2, s * 2);
      ctx.restore();
    });
    ctx.restore();
  }
}
