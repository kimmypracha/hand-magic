import { expect, it } from "vitest";
import { portalPhase } from "./portal";

it("traces the circle first, then opens, and shrinks shut", () => {
  expect(portalPhase(0, 9000)).toMatchObject({ trace: 0, open: 0 });
  expect(portalPhase(300, 9000).open).toBe(0);
  expect(portalPhase(1100, 9000)).toEqual({ trace: 1, size: 1, open: 1 });
  expect(portalPhase(9000, 0)).toMatchObject({ size: 0, open: 0 });
});
