import { expect, it } from "vitest";
import { makeHand } from "../lib/testHands";
import { palmTilt, RimFire } from "./mandala";

it("lies flat on the palm: round from the front, narrow from the side, turned with the hand", () => {
  const front = palmTilt(makeHand("1111"));
  expect(front.x / front.y).toBeGreaterThan(0.9);
  expect(front.x / front.y).toBeLessThan(1.25);
  expect(front.angle).toBeCloseTo(0, 1);
  expect(palmTilt(makeHand("1111", { yaw: 1 })).x).toBeLessThan(0.75);
  expect(palmTilt(makeHand("1111", { roll: 0.6 })).angle).toBeCloseTo(0.6, 1);
});

it("keeps the rim alive with sparks that stay near the ring", () => {
  const rim = new RimFire();
  for (let i = 0; i < 120; i++) rim.step(1, 1 / 60, false);
  expect(rim.count).toBeGreaterThan(200);
  const far: number[] = [], path = { beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} };
  Object.assign(globalThis, { Path2D: class { moveTo() {} lineTo() {} } });
  rim.draw(path as unknown as CanvasRenderingContext2D, (x, y) => { far.push(Math.hypot(x, y)); return [x, y]; }, 200, 1, "255,107,20", 0);
  expect(Math.max(...far)).toBeLessThan(2.2);
  far.sort((a, b) => a - b);
  expect(far[Math.floor(far.length * 0.9)]).toBeLessThan(1.35);
  rim.clear();
  expect(rim.count).toBe(0);
});
