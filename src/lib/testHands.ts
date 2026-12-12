// Realistic fake hands for tests: every joint in 3D, pointing up, about 100 px from wrist to knuckles.
import type { Hand, Pt } from "./gestures";

type Options = { at?: Pt; size?: number; thumb?: "out" | "up" | "folded" | "index" | "middle"; spread?: number; yaw?: number; roll?: number };

/** `bend` is one digit per finger (index to little): 1 straight, 0 curled, 5 half bent. */
export function makeHand(bend: string, { at = { x: 0, y: 0 }, size = 1, thumb = "out", spread = 1, yaw = 0, roll = 0 }: Options = {}): Hand {
  const h: Required<Pt>[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  const bases = [[-26, -94], [0, -100], [22, -94], [42, -82]];
  bases.forEach(([x, y], f) => {
    const k = 5 + f * 4, lean = (f - 1) * 0.12 * spread, turn = { "1": 0.04, "0": 1.5, "5": 0.75 }[bend[f]]!;
    let p = { x, y, z: 0 }, angle = bend[f] === "0" ? 1.1 : turn;
    h[k] = p;
    [42, 27, 22].forEach((len, j) => {
      // Curling folds the finger towards the palm, which faces the camera.
      p = { x: p.x + Math.sin(lean) * len * Math.cos(angle), y: p.y - Math.cos(lean) * len * Math.cos(angle), z: p.z - Math.sin(angle) * len };
      h[k + j + 1] = p;
      angle += turn;
    });
  });
  const tip = { out: { x: -100, y: -70, z: 0 }, up: { x: -45, y: -175, z: 0 }, folded: { x: 14, y: -70, z: -30 },
    index: { x: h[8].x + 5, y: h[8].y + 8, z: h[8].z }, middle: { x: h[12].x - 6, y: h[12].y + 8, z: h[12].z } }[thumb];
  h[1] = { x: -28, y: -22, z: 0 };
  [2, 3, 4].forEach((i, k) => { const t = (k + 1) / 3; h[i] = { x: -28 + (tip.x + 28) * t, y: -22 + (tip.y + 22) * t, z: tip.z * t }; });
  return h.map(({ x, y, z }) => {
    const x1 = x * Math.cos(yaw) + z * Math.sin(yaw), z1 = z * Math.cos(yaw) - x * Math.sin(yaw);
    return { x: at.x + size * (x1 * Math.cos(roll) - y * Math.sin(roll)), y: at.y + size * (x1 * Math.sin(roll) + y * Math.cos(roll)), z: size * z1 };
  });
}
