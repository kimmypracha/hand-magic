// Webcam + MediaPipe hand tracking, shared by every mode that needs hands.
import { useEffect, useRef, useState } from "react";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import type { Hand } from "./gestures";

export const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export type TrackerStatus = "off" | "starting" | "on" | "error";

export type HandsFrame = {
  hands: Hand[];
  /** "Left"/"Right" as MediaPipe reports it for each hand. */
  sides: string[];
  /** The same hands in 3D, in metres. */
  world?: Hand[];
  time: number;
};

let landmarkerPromise: Promise<HandLandmarker> | null = null;
function getLandmarker() {
  landmarkerPromise ??= FilesetResolver.forVisionTasks(WASM).then((fs) =>
    HandLandmarker.createFromOptions(fs, {
      baseOptions: { modelAssetPath: MODEL, delegate: "GPU" },
      runningMode: "VIDEO",
      numHands: 2,
      // Stricter than the default 0.5: no hand is better than a guessed one.
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
    }),
  );
  return landmarkerPromise;
}

/**
 * Turns the camera on while `enabled` is true. Returns the video element (for drawing it)
 * and a ref that always holds the latest hands, so render loops can read it every frame
 * without re-rendering React.
 */
export function useHandTracking(enabled: boolean) {
  const [status, setStatus] = useState<TrackerStatus>("off");
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement | null>(null);
  const latest = useRef<HandsFrame>({ hands: [], sides: [], time: 0 });

  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    const v = document.createElement("video");
    v.playsInline = true;
    v.muted = true;
    video.current = v;

    (async () => {
      setStatus("starting");
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } });
        v.srcObject = stream;
        await v.play();
        const marker = await getLandmarker();
        if (stop) return;
        setStatus("on");
        let lastTime = -1;
        const loop = () => {
          if (stop) return;
          if (v.readyState >= 2 && v.currentTime !== lastTime) {
            lastTime = v.currentTime;
            const now = performance.now();
            const r = marker.detectForVideo(v, now);
            latest.current = {
              hands: (r.landmarks ?? []) as Hand[],
              sides: (r.handedness ?? []).map((h) => h[0]?.categoryName ?? ""),
              world: (r.worldLandmarks ?? []) as Hand[],
              time: now,
            };
          }
          raf = requestAnimationFrame(loop);
        };
        loop();
      } catch (e) {
        setStatus("error");
        // MediaPipe rejects with a bare Event when its model or WASM cannot be downloaded.
        setError(
          e instanceof Error
            ? e.name === "NotAllowedError"
              ? "camera permission denied"
              : e.message
            : "could not load the hand tracking model (check your internet connection)",
        );
      }
    })();

    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      latest.current = { hands: [], sides: [], time: 0 };
      video.current = null;
      setStatus("off");
    };
  }, [enabled]);

  return { status, error, video, latest };
}
