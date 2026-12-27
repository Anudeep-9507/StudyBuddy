import { describe, expect, it } from "vitest";
import { cleanUsername, usernameProblem } from "./api";
import { lobbyQuiet } from "./lobby";
import { canRunTimer, choiceOf, ownPhase, readChoice, seatStatus } from "./seats";
import { newerTimer, roomClock, type RoomTimer } from "./timer";
import { inviteCodeFrom, roomProblem, type RoomMember } from "./types";

const T0 = Date.parse("2026-12-22T10:00:00Z");
const min = (n: number) => T0 + n * 60_000;
const timer: RoomTimer = { phase: "focus", round: 1, startedAt: new Date(T0).toISOString(), pausedAt: null, version: 3, focusMinutes: 25, breakMinutes: 5 };

describe("room timer", () => {
  it("waits at the full focus length until it is started", () => {
    expect(roomClock({ ...timer, startedAt: null }, min(90))).toMatchObject({ state: "idle", phase: "focus", left: 1500, progress: 0 });
  });
  it("moves from focus to break and on to the next round by itself", () => {
    expect(roomClock(timer, min(10))).toMatchObject({ phase: "focus", round: 1, left: 900 });
    expect(roomClock(timer, min(25))).toMatchObject({ phase: "break", round: 1, left: 300 });
    expect(roomClock(timer, min(30))).toMatchObject({ phase: "focus", round: 2, left: 1500 });
    expect(roomClock(timer, min(62))).toMatchObject({ phase: "focus", round: 3, left: 1380 });
  });
  it("counts a round on after a break that was skipped to", () => {
    const onBreak = { ...timer, phase: "break" as const, round: 2 };
    expect(roomClock(onBreak, min(4))).toMatchObject({ phase: "break", round: 2 });
    expect(roomClock(onBreak, min(5))).toMatchObject({ phase: "focus", round: 3 });
    expect(roomClock(onBreak, min(30))).toMatchObject({ phase: "break", round: 3 });
  });
  it("stands still while paused", () => {
    const paused = { ...timer, pausedAt: new Date(min(10)).toISOString() };
    expect(roomClock(paused, min(500))).toMatchObject({ state: "paused", phase: "focus", left: 900 });
  });
  it("doesn't run backwards when a clock is behind", () => {
    expect(roomClock(timer, min(-1)).left).toBe(1500);
  });
  it("keeps the newer of two timers", () => {
    const late = { ...timer, version: 2 };
    expect(newerTimer(timer, late)).toBe(timer);
    expect(newerTimer(late, timer)).toBe(timer);
  });
});

describe("seats", () => {
  const running = roomClock(timer, min(1));
  it("follows the room unless the person says otherwise", () => {
    expect(seatStatus("auto", running)).toBe("focus");
    expect(seatStatus("auto", roomClock(timer, min(26)))).toBe("break");
    expect(seatStatus("break", running)).toBe("break");
    expect(seatStatus("away", running)).toBe("away");
    expect(seatStatus(undefined, running)).toBe("offline");
  });
  it("puts their own timer before the room's, and before a lost connection", () => {
    const own = { phase: "focus" as const, until: new Date(min(30)).toISOString() };
    expect(ownPhase(own, min(29))).toBe("focus");
    expect(ownPhase(own, min(30))).toBeNull();
    expect(ownPhase(undefined, min(1))).toBeNull();
    expect(seatStatus(undefined, running, "focus")).toBe("focus");
    expect(seatStatus("auto", roomClock(timer, min(26)), "focus")).toBe("focus");
    expect(seatStatus("away", running, "focus")).toBe("away");
  });
  it("has no room timer to wait for in a common room", () => {
    const idle = roomClock({ ...timer, startedAt: null }, min(1));
    expect(seatStatus("auto", idle, null, true)).toBe("here");
    expect(seatStatus("auto", idle, "break", true)).toBe("break");
    expect(seatStatus(undefined, idle, null, true)).toBe("offline");
  });
  it("keeps a locked phone with the room until its round is over", () => {
    const quiet = { id: "a", hereUntil: new Date(min(25)).toISOString() };
    expect(choiceOf(quiet, new Map(), min(24))).toBe("auto");
    expect(choiceOf(quiet, new Map(), min(25))).toBeUndefined();
    expect(choiceOf(quiet, new Map([["a", "away" as const]]), min(24))).toBe("away");
    expect(choiceOf({ id: "a", hereUntil: null }, new Map(), min(1))).toBeUndefined();
  });
  it("reads only the statuses it knows", () => {
    expect(readChoice("away")).toBe("away");
    expect(readChoice({ nested: true })).toBe("auto");
  });
  it("hands the timer to the room while the host is out", () => {
    const member = (id: string) => ({ id }) as RoomMember;
    expect(canRunTimer({ ownerId: "host", members: [member("host"), member("me")] }, "me")).toBe(false);
    expect(canRunTimer({ ownerId: "host", members: [member("me")] }, "me")).toBe(true);
    expect(canRunTimer({ ownerId: "host", members: [{ ...member("host"), quiet: true }, member("me")] }, "me")).toBe(true);
    expect(canRunTimer({ ownerId: "me", members: [member("me")] }, "me")).toBe(true);
  });
});

describe("room settings", () => {
  const ok = { name: "Hall", privacy: "public" as const, capacity: 8, focusMinutes: 50, breakMinutes: 10 };
  it("names what is wrong", () => {
    expect(roomProblem(ok)).toBeNull();
    expect(roomProblem({ ...ok, name: "  " })).toMatch(/name/);
    expect(roomProblem({ ...ok, capacity: 21 })).toMatch(/seats/);
    expect(roomProblem({ ...ok, focusMinutes: NaN })).toMatch(/Focus/);
    expect(roomProblem({ ...ok, breakMinutes: 0 })).toMatch(/Breaks/);
  });
  it("finds the code in a link", () => {
    expect(inviteCodeFrom(" ABC123 ")).toBe("abc123");
    expect(inviteCodeFrom("https://x.test/rooms?invite=abc123&a=1")).toBe("abc123");
  });
});

describe("usernames", () => {
  it("takes one as people paste it", () => {
    expect(cleanUsername(" @Maya4821 ")).toBe("maya4821");
    expect(usernameProblem(cleanUsername("@maya4821"))).toBeNull();
    expect(usernameProblem("a b")).toMatch(/3 to 24/);
  });
});

describe("reading the room list again", () => {
  it("is quick for a few people and spread out for many", () => {
    expect(lobbyQuiet(0)).toBe(2000);
    expect(lobbyQuiet(20)).toBe(2000);
    expect(lobbyQuiet(100, 0)).toBe(6960);
    expect(lobbyQuiet(100, 1)).toBe(11600);
    expect(lobbyQuiet(5000, 1)).toBe(20000);
  });
});
