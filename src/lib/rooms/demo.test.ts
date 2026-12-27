import { describe, expect, it } from "vitest";
import { DEMO_PEOPLE, demoCrowd, listingWithDemo, onlineWithDemo, roomWithDemo } from "./demo";
import { isDemo } from "./demo-id";
import { cheersFor, commonPeople, news, togetherSeconds } from "./lively";
import type { RoomListing, StudyRoom } from "./types";

const NOW = Date.parse("2026-12-27T13:00:00Z");
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const names = (now: number) => demoCrowd(now).members.map((m) => m.name);
const timer = { phase: "focus" as const, round: 1, startedAt: null, pausedAt: null, version: 0, focusMinutes: 25, breakMinutes: 5 };
const room: StudyRoom = {
  id: "r", name: "The Common Room", privacy: "public", capacity: 20, ownerId: null, inviteCode: "x", timer,
  members: [{ id: "me", name: "Me", avatarUrl: null, subject: null, note: null, joinedAt: new Date(NOW).toISOString() }],
  events: [{ id: 7, kind: "joined", at: new Date(NOW - 1000).toISOString(), value: null, actor: { id: "me", name: "Me" }, target: null }],
  today: 60, readAt: NOW - 20_000,
};

describe("the demo people", () => {
  it("are 16 to 22, another number than the day before, and nobody comes two days in a row", () => {
    const counts = new Set<number>();
    for (let d = 0; d < 60; d++) {
      const today = names(NOW + d * DAY);
      expect(new Set(today).size).toBe(today.length);
      expect(today.length).toBeGreaterThanOrEqual(DEMO_PEOPLE.min);
      expect(today.length).toBeLessThanOrEqual(DEMO_PEOPLE.max);
      expect(today.length).not.toBe(names(NOW + (d + 1) * DAY).length);
      counts.add(today.length);
      expect(today.filter((n) => names(NOW + (d + 1) * DAY).includes(n))).toEqual([]);
    }
    expect(counts.size).toBe(7);
  });
  it("keep their names all day, which is a day in India", () => {
    expect(names(Date.parse("2026-12-26T18:31:00Z"))).toEqual(names(Date.parse("2026-12-27T18:28:00Z")));
    expect(names(Date.parse("2026-12-26T18:29:00Z"))).not.toEqual(names(NOW));
  });
  it("are the same on every screen at the same moment", () => {
    expect(demoCrowd(NOW)).toEqual(demoCrowd(NOW));
  });
  it("mostly focus, some rest, and it keeps changing", () => {
    let changes = 0;
    /** Of the day, spent focusing. */
    let share = 0;
    let before = "";
    for (let m = 0; m < 24 * 60; m++) {
      const { members, focusing } = demoCrowd(NOW + m * MINUTE);
      expect(focusing).toBeGreaterThan(members.length / 3);
      share += focusing / members.length / (24 * 60);
      const now = members.map((p) => p.own?.phase ?? "-").join();
      if (now !== before) changes++;
      before = now;
      for (const p of members) {
        expect(Date.parse(p.joinedAt)).toBeLessThanOrEqual(NOW + m * MINUTE);
        if (p.own) expect(Date.parse(p.own.until)).toBeGreaterThan(NOW + m * MINUTE);
        expect(p.todaySeconds).toBeLessThan(6 * 3600);
      }
    }
    expect(changes).toBeGreaterThan(600);
    expect(share).toBeGreaterThan(0.5);
    expect(share).toBeLessThan(0.85);
  });
  it("say things within the last hour, in order, each once", () => {
    const { events } = demoCrowd(NOW, { id: "me", name: "Me", since: NOW - 40 * MINUTE });
    expect(events.length).toBeGreaterThan(60);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    expect(events.map((e) => e.id)).toEqual(events.map((e) => e.id).sort((a, b) => a - b));
    expect(events.every((e) => Date.parse(e.at) <= NOW && Date.parse(e.at) > NOW - 60 * MINUTE)).toBe(true);
    const mine = events.filter((e) => e.target?.id === "me");
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((e) => Date.parse(e.at) > NOW - 40 * MINUTE)).toBe(true);
  });
});

describe("the room with them", () => {
  const crowd = demoCrowd(NOW, { id: "me", name: "Me", since: NOW - 60 * MINUTE });
  const shown = roomWithDemo(room, crowd, NOW);
  const listing: RoomListing = { id: "r", name: "The Common Room", privacy: "public", capacity: 20, timer, mine: false, hall: true, known: true, count: 1, focusing: 1, faces: [{ id: "me", name: "Me", avatarUrl: null }] };
  it("has everyone at the tiles and in its numbers, and leaves the real room alone", () => {
    expect(shown.members.filter((m) => isDemo(m.id))).toHaveLength(crowd.members.length);
    expect(shown.capacity - shown.members.length).toBe(room.capacity - 1);
    const sum = crowd.members.reduce((n, m) => n + (m.todaySeconds ?? 0), 0);
    expect(togetherSeconds(shown, crowd.focusing, NOW)).toBe(60 + sum);
    expect(room).toMatchObject({ capacity: 20, today: 60 });
    expect(room.members).toHaveLength(1);
    expect(room.events).toHaveLength(1);
  });
  it("keeps real news in its place, and marks theirs", () => {
    const all = news(shown, "me", NOW, 300, 300);
    expect(all.find((n) => n.text === "You sat down")).toMatchObject({ demo: undefined });
    expect(all.filter((n) => n.demo).length).toBe(all.length - 1);
  });
  it("doesn't count their cheers for real people", () => {
    expect(crowd.events.some((e) => e.target?.id === "me")).toBe(true);
    expect(cheersFor(shown.events).has("me")).toBe(false);
  });
  it("comes after the real people in the directory, and is part of the count", () => {
    const all = commonPeople(listingWithDemo(listing, crowd), 8);
    expect(all).toMatchObject({ count: 1 + crowd.members.length, focusing: 1 + crowd.focusing, demo: crowd.members.length, more: 1 + crowd.members.length - 7 });
    expect(all.people.map((p) => isDemo(p.face.id))).toEqual([false, true, true, true, true, true, true]);
    expect(onlineWithDemo(new Map([["me", "auto"]]), crowd).size).toBe(crowd.members.length + 1);
  });
});
