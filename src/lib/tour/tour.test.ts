import { describe, expect, it } from "vitest";
import { placeTour, scrollFor } from "./place";
import { parseTour, stepTour } from "./state";
import { STOPS } from "./stops";

const card = { w: 340, h: 380 };
const desk = { w: 1440, h: 900 };
const phone = { w: 390, h: 844 };

describe("tour stops", () => {
  it("keeps Buddy's lines short", () => {
    for (const s of STOPS) expect(s.text.split(" ").length, s.id).toBeLessThanOrEqual(12);
  });
  it("moves on, back, and finishes after the last stop", () => {
    const s = { phase: "run", step: 0, from: "welcome" } as const;
    expect(stepTour(s, 1).step).toBe(1);
    expect(stepTour(s, -1).step).toBe(0);
    expect(stepTour({ ...s, step: STOPS.length - 1 }, 1).phase).toBe("done");
  });
  it("ignores damaged storage", () => {
    expect(parseTour(null)).toBeNull();
    expect(parseTour("{nope")).toBeNull();
    expect(parseTour('{"phase":"x"}')).toBeNull();
    expect(parseTour('{"phase":"run","step":99}')).toEqual({ phase: "run", step: STOPS.length - 1, from: "welcome" });
  });
});

describe("placing the card", () => {
  const apart = (p: ReturnType<typeof placeTour>, size: typeof card) =>
    p.hole!.x + p.hole!.w <= p.x || p.x + size.w <= p.hole!.x || p.hole!.y + p.hole!.h <= p.y || p.y + size.h <= p.hole!.y;

  it("goes beside a part with room next to it", () => {
    const p = placeTour({ x: 80, y: 200, w: 600, h: 400 }, desk, card, 80);
    expect(p.x).toBeGreaterThan(680);
    expect(apart(p, card)).toBe(true);
  });
  it("goes to the left of a part on the right", () => {
    const p = placeTour({ x: 700, y: 200, w: 660, h: 400 }, desk, card, 80);
    expect(p.buddy).toBe("right");
    expect(apart(p, card)).toBe(true);
  });
  it("stops the light above the card on a phone", () => {
    const p = placeTour({ x: 16, y: 20, w: 358, h: 1600 }, phone, { w: 366, h: 330 }, 70);
    expect(p.hole!.y + p.hole!.h).toBeLessThan(p.y + 70);
    expect(p.y + 330).toBeLessThanOrEqual(phone.h);
  });
  it("goes over a part low on a phone's screen", () => {
    const p = placeTour({ x: 16, y: 526, w: 358, h: 260 }, phone, { w: 340, h: 386 }, 76);
    expect(p.hole!.h).toBeGreaterThan(200);
    expect(apart(p, { w: 340, h: 386 })).toBe(true);
  });
  it("moves to the top when a small phone can't scroll the part clear of it", () => {
    const p = placeTour({ x: 20, y: 289, w: 320, h: 240 }, { w: 360, h: 640 }, { w: 336, h: 388 }, 76);
    expect(p.y).toBe(12);
    expect(p.hole!.h).toBeGreaterThan(110);
  });
  it("sits in the middle with nothing to light", () => {
    expect(placeTour(null, desk, card, 80)).toMatchObject({ x: 550, hole: null });
  });
  it("scrolls a tall part to its top and never past the page", () => {
    expect(scrollFor({ x: 0, y: 500, w: 300, h: 1200 }, desk, 0, 2000)).toBe(480);
    expect(scrollFor({ x: 0, y: 5000, w: 300, h: 100 }, desk, 0, 900)).toBe(900);
  });
});
