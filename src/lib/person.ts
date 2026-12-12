// Finds the person in the camera picture and remembers the room behind them, so the snap can
// turn people to dust and leave the room. Runs on this Mac, like the hand tracking.
import { FilesetResolver, ImageSegmenter } from "@mediapipe/tasks-vision";
import { WASM } from "./hands";

const MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";
export const CUT_W = 256, CUT_H = 144;
const LEARN_EVERY_MS = 900;

/**
 * Guess the parts of the room that were never seen (`known` = 0) from their surroundings,
 * working inwards from the edges. `rgba` is changed in place.
 */
export function fillUnknown(rgba: Uint8Array, known: Uint8Array, w: number, h: number) {
  const done = known.slice();
  let edge: number[] = [];
  for (let i = 0; i < done.length; i++) if (!done[i]) edge.push(i);
  while (edge.length) {
    const later: number[] = [], now: number[] = [], colors: number[] = [];
    for (const i of edge) {
      const x = i % w, y = (i - x) / w;
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, j = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || !done[j]) continue;
        r += rgba[j * 4]; g += rgba[j * 4 + 1]; b += rgba[j * 4 + 2]; n++;
      }
      if (n) { now.push(i); colors.push(r / n, g / n, b / n); } else later.push(i);
    }
    if (!now.length) return; // nothing known at all
    now.forEach((i, k) => { done[i] = 1; for (let c = 0; c < 3; c++) rgba[i * 4 + c] = colors[k * 3 + c]; });
    edge = later;
  }
  // Working inwards leaves streaks, so let the colours flow into each other.
  for (let pass = 0; pass < 80; pass++) for (let n = 0; n < done.length; n++) {
    const i = pass % 2 ? done.length - 1 - n : n, x = i % w;
    if (known[i]) continue;
    const l = x ? i - 1 : i, r = x < w - 1 ? i + 1 : i, u = i >= w ? i - w : i, d = i < w * (h - 1) ? i + w : i;
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = (rgba[l * 4 + c] + rgba[r * 4 + c] + rgba[u * 4 + c] + rgba[d * 4 + c] + 2) >> 2;
  }
}

export class PersonCutter {
  private segmenter: ImageSegmenter | null = null;
  private canvas = document.createElement("canvas");
  private ctx: CanvasRenderingContext2D;
  /** The room without people, as far as it has been seen. */
  private room = new Uint8Array(CUT_W * CUT_H * 4);
  private known = new Uint8Array(CUT_W * CUT_H);
  private learnedAt = -Infinity;
  /** The model breaks for good if time ever goes backwards, so it gets a clock of its own. */
  private clock = 0;
  private closed = false;
  /** Red, green and blue are the room behind the person; alpha is where the person is now. */
  readonly data = new Uint8Array(CUT_W * CUT_H * 4);
  ready = false;
  /** A person was found in the latest picture. */
  seesPerson = false;

  constructor() {
    this.canvas.width = CUT_W;
    this.canvas.height = CUT_H;
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true })!;
  }

  async load() {
    const files = await FilesetResolver.forVisionTasks(WASM);
    const s = await ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate: "GPU" }, runningMode: "VIDEO", outputConfidenceMasks: true, outputCategoryMask: false,
    });
    if (this.closed) s.close(); else this.segmenter = s;
  }

  /** Where the person is, 0 to 1 for every pixel of the small picture. */
  private mask(v: HTMLVideoElement, now: number): Float32Array | null {
    if (!this.segmenter || v.readyState < 2) return null;
    this.ctx.drawImage(v, 0, 0, CUT_W, CUT_H);
    let out: Float32Array | null = null;
    this.clock = Math.max(this.clock + 1, now);
    try {
      this.segmenter.segmentForVideo(this.canvas, this.clock, (r) => {
        const m = r.confidenceMasks?.[0];
        if (m && m.width === CUT_W && m.height === CUT_H) out = m.getAsFloat32Array().slice();
      });
    } catch (e) {
      // Do without it from here on, rather than failing on every frame.
      console.warn("The person cut-out stopped:", e);
      this.segmenter = null;
      this.ready = false;
    }
    return out;
  }

  /** Now and then, remember the parts of the room nobody is in front of. */
  learn(v: HTMLVideoElement | null, now: number) {
    if (!v || now - this.learnedAt < LEARN_EVERY_MS) return;
    this.learnedAt = now;
    const mask = this.mask(v, now);
    if (!mask) return;
    const picture = this.ctx.getImageData(0, 0, CUT_W, CUT_H).data;
    for (let i = 0; i < mask.length; i++) {
      // Keep clear of the outline, where person and room are mixed.
      const x = i % CUT_W;
      let near = mask[i];
      for (const d of [4, 9]) near = Math.max(near, x >= d ? mask[i - d] : 0, x < CUT_W - d ? mask[i + d] : 0, mask[i - d * CUT_W] ?? 0, mask[i + d * CUT_W] ?? 0);
      if (near > 0.08) continue;
      const k = this.known[i] ? 0.4 : 1;
      for (let c = 0; c < 3; c++) this.room[i * 4 + c] += (picture[i * 4 + c] - this.room[i * 4 + c]) * k;
      this.known[i] = 1;
    }
  }

  /** Get the room behind ready. Call once when the snap begins. */
  begin(v: HTMLVideoElement | null, now: number) {
    this.learnedAt = -Infinity;
    this.learn(v, now);
    this.ready = this.known.some(Boolean);
    this.data.set(this.room);
    fillUnknown(this.data, this.known, CUT_W, CUT_H);
    this.follow(v, now);
  }

  /** Keep up with the person while the effect runs. */
  follow(v: HTMLVideoElement | null, now: number) {
    const mask = v && this.mask(v, now);
    if (!mask) return;
    let found = 0;
    for (let i = 0; i < mask.length; i++) { this.data[i * 4 + 3] = mask[i] * 255; if (mask[i] > 0.5) found++; }
    this.seesPerson = found > mask.length * 0.01;
  }

  close() { this.closed = true; this.segmenter?.close(); this.segmenter = null; }
}
