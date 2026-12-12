// The Void: darkness pours out of you and swallows the room. Open hands push it further out;
// a fast sweep of an open hand sends a wave of shadow rolling across the screen.
import { dist, handScale, palmCenter, type Pt, type Side } from "./gestures";
import type { SignHand } from "./cast";

const SWEEP_WINDOW_MS = 180;
const SWEEP_SPEED = 11; // hand sizes per second
const SWEEP_AGAIN_MS = 700;
export const WAVE_MS = 1600;

const flat = (h: SignHand) => h.pose === "open" || h.pose === "other";

export type VoidReach = { at: Pt; size: number; strength: number };
export type VoidWave = { at: Pt; size: number; born: number };

export class VoidPowers {
  /** Where each open hand pushes the darkness out, and how strongly (it grows and fades smoothly). */
  reach: Record<Side, VoidReach> = { left: { at: { x: 0, y: 0 }, size: 80, strength: 0 }, right: { at: { x: 0, y: 0 }, size: 80, strength: 0 } };
  /** The latest wave of shadow. */
  wave: VoidWave | null = null;
  private past: Record<Side, { at: Pt; size: number; t: number }[]> = { left: [], right: [] };
  private sweptAt = -Infinity;

  reset() {
    for (const r of Object.values(this.reach)) r.strength = 0;
    this.wave = null;
    this.past = { left: [], right: [] };
    this.sweptAt = -Infinity;
  }

  /** Call every frame. Returns true when a new wave was just sent. */
  update(hands: SignHand[], now: number, dt: number): boolean {
    let sent = false;
    for (const side of ["left", "right"] as const) {
      const h = hands.find((x) => x.side === side), r = this.reach[side];
      const open = !!h && flat(h);
      if (h && open) {
        const at = palmCenter(h.pts), size = handScale(h.pts);
        // Smoothed, so a trembling hand does not make the darkness flicker.
        const k = r.strength < 0.02 ? 1 : Math.min(1, dt * 10);
        r.at = { x: r.at.x + (at.x - r.at.x) * k, y: r.at.y + (at.y - r.at.y) * k };
        r.size += (size - r.size) * k;
        sent = this.sweep(side, at, size, now) || sent;
      } else this.past[side] = [];
      r.strength += ((open ? 1 : 0) - r.strength) * Math.min(1, dt * 3);
    }
    if (this.wave && now - this.wave.born > WAVE_MS) this.wave = null;
    return sent;
  }

  /** An open hand that sweeps fast sends the darkness rolling out from it. */
  private sweep(side: Side, at: Pt, size: number, now: number) {
    const past = (this.past[side] = [...this.past[side].filter((s) => now - s.t <= SWEEP_WINDOW_MS), { at, size, t: now }]);
    if (past.length < 3 || now - this.sweptAt < SWEEP_AGAIN_MS) return false;
    const first = past[0], secs = (now - first.t) / 1000;
    if (secs < 0.05 || dist(at, first.at) / secs / first.size < SWEEP_SPEED) return false;
    this.sweptAt = now;
    this.past[side] = [];
    this.wave = { at, size, born: now };
    return true;
  }
}
