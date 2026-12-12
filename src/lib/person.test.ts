import { expect, it } from "vitest";
import { fillUnknown } from "./person";

it("guesses the hidden part of the room from what is around it", () => {
  const w = 5, h = 5, rgba = new Uint8Array(w * h * 4).fill(100), known = new Uint8Array(w * h).fill(1);
  for (const i of [6, 7, 8, 11, 12, 13, 16, 17, 18]) { known[i] = 0; rgba.fill(0, i * 4, i * 4 + 3); }
  fillUnknown(rgba, known, w, h);
  expect([...rgba].every((v) => v === 100)).toBe(true);
  fillUnknown(rgba, new Uint8Array(w * h), w, h); // nothing known: must end
});
