// The stage: only one magic can be on it. Nothing else can start, or be drawn, until it has left.
export type Show = "orb" | "circle" | "lightning" | "chaos" | "repulsor" | "shield"
  | "web" | "gauntlet" | "snap" | "portal" | "mirror" | "time" | "pulse" | "clones" | "wave" | "rings" | "void";

/** How long each magic lasts, and how long it takes to appear and to leave. Infinity: until it is put away. */
export const TIMES: Record<Show, { total: number; rise: number; fall: number }> = {
  orb: { total: Infinity, rise: 1, fall: 700 }, circle: { total: Infinity, rise: 1, fall: 600 }, lightning: { total: Infinity, rise: 1, fall: 500 },
  chaos: { total: Infinity, rise: 700, fall: 900 }, repulsor: { total: Infinity, rise: 1, fall: 600 }, shield: { total: Infinity, rise: 1, fall: 350 },
  gauntlet: { total: Infinity, rise: 1, fall: 600 }, web: { total: 4000, rise: 1, fall: 500 }, snap: { total: 8700, rise: 4200, fall: 2000 }, portal: { total: 12000, rise: 1, fall: 700 },
  mirror: { total: 9500, rise: 900, fall: 1900 }, time: { total: Infinity, rise: 450, fall: 500 }, pulse: { total: 1400, rise: 1, fall: 300 },
  clones: { total: 7000, rise: 700, fall: 900 }, wave: { total: 900, rise: 1, fall: 200 },
  rings: { total: Infinity, rise: 400, fall: 700 }, void: { total: Infinity, rise: 2800, fall: 1600 },
};
const GAP_MS = 500; // an empty stage between two magics
const HANDS_GONE_MS = 2500; // lowering your hands puts a lasting magic away

export class Stage {
  show: Show | null = null;
  private born = 0;
  private endsAt = 0;
  private freeAt = -Infinity;
  private handsAt: number | null = null;

  /** Nothing is playing, and the last magic has cleared. */
  free(now: number) { return !this.show && now >= this.freeAt; }
  /** Playing, and not on its way out. */
  playing(show: Show, now: number) { return this.show === show && now < this.endsAt - this.fall; }
  leaving(now: number) { return !!this.show && now >= this.endsAt - this.fall; }
  private get fall() { return this.show ? TIMES[this.show].fall : 0; }

  start(show: Show, now: number, total = TIMES[show].total) {
    this.show = show;
    this.born = now;
    this.endsAt = now + total;
    this.handsAt = null;
  }

  /** Keep the current magic for this much longer, without starting again. */
  extend(now: number, total: number) { if (!this.leaving(now)) this.endsAt = Math.max(this.endsAt, now + total); }

  /** Send the current magic off, from the strength it has now. */
  finish(now: number) {
    if (!this.show || this.leaving(now)) return;
    this.endsAt = now + this.fall * Math.max(0.05, Math.min(1, (now - this.born) / TIMES[this.show].rise));
  }

  /** Call every frame. */
  update(now: number, hands: number) {
    if (!this.show) return;
    if (hands) this.handsAt = now;
    // Started with a button, it waits for hands to come first.
    else if (this.endsAt === Infinity && this.handsAt !== null && now - this.handsAt > HANDS_GONE_MS) this.finish(now);
    if (now >= this.endsAt) { this.show = null; this.freeAt = now + GAP_MS; }
  }

  /** How strong this magic is now, 0 to 1. Always 0 for a magic that is not on the stage. */
  strength(show: Show, now: number) {
    if (this.show !== show) return 0;
    const { rise, fall } = TIMES[show];
    const k = Math.min(1, Math.max(0, now - this.born) / rise, Math.max(0, this.endsAt - now) / fall);
    return k * k * (3 - 2 * k);
  }
  /** How far it is on its way out: 0 while it plays, 1 when it has gone. */
  exit(show: Show, now: number) {
    return this.show === show ? Math.min(1, Math.max(0, 1 - (this.endsAt - now) / this.fall)) : 0;
  }
}
