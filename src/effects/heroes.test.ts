import { describe, expect, it } from "vitest";
import { flyShield, webTarget } from "./heroes";

describe("hero powers", () => {
  it("shoots webs where the hand points, and keeps them on the screen", () => {
    const hand = (dx: number, dy: number) => { const h = Array.from({ length: 21 }, () => ({ x: 500, y: 400 })); h[9] = { x: 500 + dx, y: 400 + dy }; return h; };
    expect(webTarget(hand(40, 0), 1400, 900)).toEqual({ x: 720, y: 400 });
    expect(webTarget(hand(0, -90), 1400, 900)).toEqual({ x: 500, y: 150 });
  });

  it("throws the shield, bounces it off the edge and brings it back", () => {
    const s = { x: 700, y: 400, vx: 2000, vy: 100, size: 100, spin: 0, flying: 0, trail: [] };
    const seen: string[] = [];
    for (let t = 0; t < 6000 && seen[seen.length - 1] !== "caught"; t += 16) {
      seen.push(flyShield(s, { x: 300, y: 500 }, 1400, 900, 0.016, t));
      expect(s.x).toBeGreaterThan(-200);
      expect(s.x).toBeLessThan(1600);
    }
    expect(seen).toContain("bounced");
    expect(seen[seen.length - 1]).toBe("caught");
    expect(seen.length * 16).toBeLessThan(4000);
  });
});
