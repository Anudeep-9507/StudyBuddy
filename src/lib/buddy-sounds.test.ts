import { describe, expect, it } from "vitest";
import { babble } from "./buddy-sounds";

describe("Buddy's babble", () => {
  it("says the same words the same way", () => {
    expect(babble("High five!", "happy")).toEqual(babble("High five!", "happy"));
  });
  it("stays short, however long the line", () => {
    const long = babble("a".repeat(400), "sad");
    const end = long[long.length - 1];
    expect(long).toHaveLength(9);
    expect(end.at + end.length).toBeLessThan(1.5);
    expect(babble("Hm")).toHaveLength(2);
    expect(babble("\u2026").every((b) => b.hz > 0)).toBe(true);
  });
  it("goes up at the end of a question and down when he is sad", () => {
    const q = babble("Ready to start?");
    expect(q[q.length - 1].hz).toBeGreaterThan(440);
    const sad = babble("My corners", "sad");
    expect(sad[sad.length - 1].hz).toBeLessThan(349);
  });
});
