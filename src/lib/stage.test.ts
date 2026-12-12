import { describe, expect, it } from "vitest";
import { Stage, TIMES } from "./stage";

describe("the stage", () => {
  it("shows one magic at a time, with a pause between two", () => {
    const s = new Stage();
    expect(s.free(0)).toBe(true);
    s.start("chaos", 0);
    s.update(60_000, 2);
    expect(s.show).toBe("chaos"); // lasts until it is put away
    expect(s.strength("chaos", 60_000)).toBe(1);
    expect(s.strength("mirror", 60_000)).toBe(0);
    s.finish(60_000);
    expect(s.free(60_100)).toBe(false);
    expect(s.leaving(60_100)).toBe(true);
    s.update(60_000 + TIMES.chaos.fall, 2);
    expect(s.show).toBeNull();
    expect(s.free(61_000)).toBe(false);
    expect(s.free(61_500)).toBe(true);
  });

  it("ends timed magic by itself, and tells how far it is on its way out", () => {
    const s = new Stage();
    s.start("mirror", 0);
    expect(s.exit("mirror", 5000)).toBe(0);
    expect(s.exit("mirror", 9500 - 950)).toBeCloseTo(0.5);
    s.update(9500, 0);
    expect(s.show).toBeNull();
  });

  it("puts magic away when the hands have gone, but waits for them after a button", () => {
    const s = new Stage();
    s.start("orb", 0);
    s.update(20_000, 0);
    expect(s.leaving(20_000)).toBe(false);
    s.update(21_000, 1);
    s.update(22_000, 0);
    expect(s.leaving(22_000)).toBe(false);
    s.update(24_000, 0);
    expect(s.leaving(24_000)).toBe(true);
  });

  it("does not jump to full strength when it is stopped early", () => {
    const s = new Stage();
    s.start("snap", 0);
    const before = s.strength("snap", 1000);
    s.finish(1000);
    expect(s.strength("snap", 1001)).toBeCloseTo(before, 1);
  });
});
