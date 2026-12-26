import { describe, expect, it } from "vitest";
import { milestoneLine, nextPoke, POKES, REMEMBERED, zoneOf } from "./pokes";

describe("poking Buddy", () => {
  it("knows where he was poked", () => {
    expect([0.1, 0.55, 0.75, 0.95].map(zoneOf)).toEqual(["pages", "eyes", "tummy", "feet"]);
  });
  it("mostly answers with something for that spot", () => {
    expect(nextPoke("feet", [], () => 0).zones).toContain("feet");
    expect(nextPoke("feet", [], () => 0.99).zones).toBeUndefined();
  });
  it("always has an answer, and never one of the last few", () => {
    const recent: (typeof POKES)[number]["act"][] = [];
    for (let i = 0; i < 300; i++) {
      const poke = nextPoke((["pages", "eyes", "tummy", "feet", null] as const)[i % 5], recent);
      expect(recent).not.toContain(poke.act);
      recent.push(poke.act);
      if (recent.length > REMEMBERED) recent.shift();
    }
  });
  it("notices round numbers only", () => {
    expect([1, 11, 99].map(milestoneLine)).toEqual([null, null, null]);
    expect(milestoneLine(10)).toBeTruthy();
    expect(milestoneLine(300)).toContain("300");
  });
});
