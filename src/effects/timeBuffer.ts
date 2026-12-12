// Remembers the last few seconds of camera, small and at a low frame rate, so time can be turned back.
const FPS = 15;
const SECONDS = 12; // about 95 MB of pictures
const WIDTH = 480;

export class TimeBuffer {
  private frames: HTMLCanvasElement[] = [];
  private lastAt = -Infinity;

  record(v: HTMLVideoElement | null, now: number) {
    if (!v || v.readyState < 2 || !v.videoWidth || now - this.lastAt < 1000 / FPS) return;
    this.lastAt = now;
    // Reuse the oldest canvas once the buffer is full.
    const c = this.frames.length >= FPS * SECONDS ? this.frames.shift()! : document.createElement("canvas");
    const height = Math.round((WIDTH * v.videoHeight) / v.videoWidth);
    if (c.width !== WIDTH || c.height !== height) { c.width = WIDTH; c.height = height; }
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    this.frames.push(c);
  }

  /** The picture from `back` (0 is now, 1 is as far as it goes), and how many seconds ago that was. */
  at(back: number): { frame: HTMLCanvasElement; seconds: number } | null {
    if (!this.frames.length) return null;
    const ago = Math.round(back * (this.frames.length - 1));
    return { frame: this.frames[this.frames.length - 1 - ago], seconds: ago / FPS };
  }
}
