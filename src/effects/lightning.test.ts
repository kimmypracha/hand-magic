import { expect, it } from "vitest";
import { strike } from "./lightning";

it("joins both ends, and every fork grows out of the bolt", () => {
  const a = { x: 100, y: 100 }, b = { x: 900, y: 400 };
  const [main, ...forks] = strike(a, b, 6, 0.1, 5);
  expect(main.pts[0]).toEqual(a);
  expect(main.pts[main.pts.length - 1]).toEqual(b);
  expect(forks.length).toBeGreaterThan(4);
  const all = [main, ...forks];
  for (const f of forks) {
    expect(f.width).toBeLessThan(main.width);
    expect(all.some((o) => o !== f && o.pts.includes(f.pts[0]))).toBe(true);
  }
});
