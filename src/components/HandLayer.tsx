// Draws the camera (optionally) and tracked hands on a 2D canvas, and reports each frame
// in screen coordinates so a mode can react to pinches and positions.
import { useEffect, useRef, type MutableRefObject } from "react";
import { coverFit, HAND_BONES, PinchDetector, pinchPoint, toScreen, type Cover, type Hand, type Pt } from "../lib/gestures";
import type { HandsFrame } from "../lib/hands";

export type ScreenHand = {
  raw: Hand;
  pts: Pt[];
  /** The hand in 3D, for telling signs apart however it is turned. */
  shape: Hand;
  side: string;
  pinch: { pinching: boolean; started: boolean; ended: boolean };
  pinchAt: Pt;
};
export type FrameInfo = { hands: ScreenHand[]; cover: Cover; width: number; height: number };

type Props = {
  latest: MutableRefObject<HandsFrame>;
  video: MutableRefObject<HTMLVideoElement | null>;
  /** 0 hides the camera, 1 shows it fully. */
  videoOpacity?: number;
  skeleton?: boolean;
  onFrame?: (f: FrameInfo) => void;
};

export function HandLayer({ latest, video, videoOpacity = 0.5, skeleton = true, onFrame }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cb = useRef(onFrame);
  cb.current = onFrame;

  useEffect(() => {
    const c = canvas.current!;
    const ctx = c.getContext("2d")!;
    const pinches = [new PinchDetector(), new PinchDetector()];
    let raf = 0;

    const draw = () => {
      raf = requestAnimationFrame(draw); // first, so an error in one frame cannot stop the rest
      const dpr = Math.min(window.devicePixelRatio || 1, 2); // phones go up to 3, which costs a lot for little
      const w = c.clientWidth, h = c.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const v = video.current;
      const cover = coverFit(v?.videoWidth ?? 0, v?.videoHeight ?? 0, w, h);
      if (v && v.readyState >= 2 && videoOpacity > 0) {
        ctx.save();
        ctx.globalAlpha = videoOpacity;
        ctx.translate(cover.ox + cover.dw, cover.oy);
        ctx.scale(-1, 1); // mirror
        ctx.drawImage(v, 0, 0, cover.dw, cover.dh);
        ctx.restore();
      }

      const { hands: raw, sides, world } = latest.current;
      const hands: ScreenHand[] = raw.slice(0, 2).map((hand, i) => {
        const pinch = pinches[i].update(hand);
        const pts = hand.map((p) => toScreen(p, cover));
        return { raw: hand, pts, shape: world?.[i] ?? pts, side: sides[i] ?? "", pinch, pinchAt: toScreen(pinchPoint(hand), cover) };
      });
      for (let i = hands.length; i < 2; i++) pinches[i].update(null);

      if (skeleton) {
        for (const hd of hands) {
          ctx.strokeStyle = "rgba(76,201,255,0.9)";
          ctx.lineWidth = 3;
          ctx.lineCap = "round";
          ctx.beginPath();
          for (const [a, b] of HAND_BONES) { ctx.moveTo(hd.pts[a].x, hd.pts[a].y); ctx.lineTo(hd.pts[b].x, hd.pts[b].y); }
          ctx.stroke();
          ctx.fillStyle = "#D9F1FF";
          for (const p of hd.pts) { ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill(); }
          if (hd.pinch.pinching) {
            ctx.strokeStyle = "#FFB547";
            ctx.setLineDash([6, 5]);
            ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.arc(hd.pinchAt.x, hd.pinchAt.y, 22, 0, Math.PI * 2); ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }
      cb.current?.({ hands, cover, width: w, height: h });
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [latest, video, videoOpacity, skeleton]);

  return <canvas ref={canvas} className="fill" aria-hidden="true" />;
}
