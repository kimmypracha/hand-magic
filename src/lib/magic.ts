// Hand signs: open right palm starts magic, left fist stops it, and other signs cast spells.
import { useCallback, useRef, useState } from "react";
import type { ScreenHand } from "../components/HandLayer";
import { POSES } from "./cheatSheet";
import { BurstDetector, HandSides, handPose, handScale, HoldDetector, palmCenter, SteadyPose, type Pose, type Side } from "./gestures";

// A new name, because the old default was the wrong way round and some players swapped to fix it.
const SWAP_KEY = "magic.handsSwapped";

export type MagicFrame = {
  on: boolean;
  /** The sign each hand is making, in the same order as the hands. */
  poses: Pose[];
  /** Which of the user's hands each one is. */
  sides: Side[];
  /** The left fist was just held long enough to stop everything. */
  stopped: boolean;
  /** A thumbs up was just held long enough to count. Fires once per hold. */
  thumbsUp: boolean;
  /** The right hand just sprang from a fist to an open palm. */
  burst: boolean;
};

export type Magic = {
  on: boolean;
  setOn: (on: boolean) => void;
  swap: boolean;
  setSwap: (swap: boolean) => void;
  /** What the camera sees, e.g. "Right hand: open palm", so signs are easy to learn. */
  seen: string;
  /** Call every frame. `busy`: an open palm does not start magic. */
  update: (hands: ScreenHand[], busy?: boolean) => MagicFrame;
};

export function useMagic(): Magic {
  const [on, setOnState] = useState(false);
  const [swap, setSwapState] = useState(() => localStorage.getItem(SWAP_KEY) === "1");
  const [seen, setSeen] = useState("");
  // Refs, because update() runs in a render loop between React renders.
  const onRef = useRef(on);
  const swapRef = useRef(swap);
  const start = useRef(new HoldDetector(650));
  const stop = useRef(new HoldDetector(550));
  const thumb = useRef(new HoldDetector(550));
  const steady = useRef({ left: new SteadyPose(), right: new SteadyPose() });
  const burst = useRef(new BurstDetector());
  const placer = useRef(new HandSides());

  const setOn = useCallback((v: boolean) => { onRef.current = v; setOnState(v); }, []);
  const setSwap = useCallback((v: boolean) => {
    swapRef.current = v;
    setSwapState(v);
    localStorage.setItem(SWAP_KEY, v ? "1" : "0");
  }, []);

  const update = useCallback((hands: ScreenHand[], busy = false) => {
    const now = performance.now();
    // Placed by where they are on screen; the tracker's own left and right labels are not reliable.
    const placed = placer.current.update(hands.map((h) => ({ at: palmCenter(h.pts), size: handScale(h.pts) })), window.innerWidth, now);
    const sides: Side[] = swapRef.current ? placed.map((s) => (s === "right" ? "left" : "right")) : placed;
    const signs = hands.map((h, i) => ({ side: sides[i], pose: steady.current[sides[i]].update(handPose(h.shape, h.pts), now) }));
    for (const side of ["left", "right"] as const) if (!sides.includes(side)) steady.current[side].update(null, now);
    if (start.current.update(!busy && signs.some((s) => s.side === "right" && s.pose === "open"), now)) setOn(true);
    // Both fists together are the vibranium pulse, not stop.
    const stopped = stop.current.update(signs.some((s) => s.side === "left" && s.pose === "fist") && !signs.some((s) => s.side === "right" && s.pose === "fist"), now);
    if (stopped) setOn(false);
    setSeen(signs.map((s) => `${s.side === "right" ? "Right" : "Left"} hand: ${POSES[s.pose].name.toLowerCase()}`).sort().join(" · "));
    const thumbsUp = thumb.current.update(signs.some((s) => s.pose === "thumbsUp"), now);
    const burstNow = burst.current.update(signs.find((s) => s.side === "right")?.pose ?? null, now);
    const isOn = onRef.current;
    return { on: isOn, stopped, poses: signs.map((s) => s.pose), sides, thumbsUp, burst: burstNow };
  }, [setOn]);

  return { on, setOn, swap, setSwap, seen, update };
}
