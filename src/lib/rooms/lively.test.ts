import { describe, expect, it } from "vitest";
import { nextBadge, readBadge } from "./badges";
import { ago, atDesk, cheersFor, commonRoom, focusProgress, formatTotal, greeting, milestone, minutesIn, news, peopleNames, reactionsTo, roundCompany, seatOrder, sprintNames, sprintNow, sprintResult, togetherSeconds, whatTheyDo, whatToSay } from "./lively";
import { allows, cleanDisplayName, displayNameProblem, PRIVACY_DEFAULTS, seenBy } from "./privacy";
import type { RoomEvent, RoomFace, RoomListing, RoomMember, RoomSprint, StudyRoom } from "./types";

const NOW = Date.parse("2026-12-25T10:00:00Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();
const person = (id: string, more: Partial<RoomMember> = {}): RoomMember => ({ id, name: id[0].toUpperCase() + id.slice(1), avatarUrl: null, subject: null, note: null, joinedAt: at(-60), canCheer: true, ...more });
const event = (id: number, kind: RoomEvent["kind"], actor: string, target: string | null = null, minutes = -1, value: number | null = null): RoomEvent => {
  const who = (x: string) => ({ id: x, name: person(x).name });
  return { id, kind, at: at(minutes), value, actor: who(actor), target: target ? who(target) : null };
};
const room = (more: Partial<StudyRoom> = {}): StudyRoom => ({
  id: "r",
  name: "The Common Room",
  privacy: "public",
  capacity: 20,
  ownerId: null,
  inviteCode: "x",
  timer: { phase: "focus", round: 1, startedAt: null, pausedAt: null, version: 0, focusMinutes: 25, breakMinutes: 5 },
  members: [person("me"), person("asha"), person("ravi")],
  events: [],
  today: 0,
  readAt: NOW,
  ...more,
});

describe("the shared total", () => {
  it("counts up with everyone who focuses", () => {
    expect(togetherSeconds(room({ today: 100 }), 3, NOW + 10_000)).toBe(130);
    expect(togetherSeconds(room({ today: 100 }), 0, NOW + 10_000)).toBe(100);
  });
  it("reads as time", () => {
    expect(formatTotal(249)).toBe("4m 09s");
    expect(formatTotal(3 * 3600 + 249)).toBe("3h 04m 09s");
  });
  it("has marks ahead, also after the last named one", () => {
    expect(milestone(0)).toMatchObject({ reached: 0, next: 1, progress: 0 });
    expect(milestone(3600)).toMatchObject({ reached: 1, next: 2, progress: 0 });
    expect(milestone(3.5 * 3600)).toMatchObject({ reached: 2, next: 5, progress: 50 });
    expect(milestone(100 * 3600)).toMatchObject({ reached: 100, next: 200 });
    expect(milestone(250 * 3600)).toMatchObject({ reached: 200, next: 300, progress: 50 });
  });
});

describe("people", () => {
  it("names a few and counts the rest", () => {
    expect(peopleNames([{ name: "Asha" }])).toBe("Asha");
    expect(peopleNames([{ name: "Asha" }, { name: "Ravi" }])).toBe("Asha and Ravi");
    expect(peopleNames([{ name: "Asha" }, { name: "Ravi" }, { name: "Kai" }])).toBe("Asha, Ravi and 1 other");
    expect(peopleNames([{ name: "Asha" }, { name: "Someone", named: false }])).toBe("Asha and 1 other");
    expect(peopleNames([{ name: "Someone", named: false }])).toBe("Someone");
    expect(peopleNames([{ name: "Someone", named: false }, { name: "Someone", named: false }])).toBe("2 people");
  });
  it("greets by what is true", () => {
    expect(greeting(room({ members: [person("me")] }), "me", new Set())).toMatch(/first one here/);
    expect(greeting(room({ members: [person("me")], today: 600 }), "me", new Set())).toMatch(/left for now/);
    expect(greeting(room(), "me", new Set(["asha"]))).toBe("Asha is focusing right now. Join in?");
    expect(greeting(room(), "me", new Set(["asha", "ravi", "me"]))).toBe("Asha and Ravi are focusing along with you.");
    expect(greeting(room({ members: [person("me"), person("asha", { daysTogether: 4 })] }), "me", new Set())).toMatch(/Asha is here too.*4 days/);
    expect(greeting(room({ members: [person("me"), person("asha")] }), "me", new Set())).toBe("Asha is here. Someone has to start.");
    expect(greeting(room({ members: [person("me"), person("asha")] }), "me", new Set(["me"]))).not.toMatch(/has to start/);
  });
  it("tells how long ago something was in hours once it is that long", () => {
    expect([0, 4, 59, 125].map((m) => ago(NOW - m * 60_000, NOW))).toEqual(["now", "4 min", "59 min", "2h 05m"]);
  });
  it("shows what someone just did at their own desk, and a cheer at the desk it is for", () => {
    expect(atDesk(event(1, "focus", "asha", null, 0, 25))).toMatchObject({ at: "asha", text: "Started 25 min" });
    expect(atDesk(event(2, "break", "asha"))).toMatchObject({ at: "asha", text: "Taking a break" });
    expect(atDesk(event(3, "clap", "asha", "ravi"))).toMatchObject({ at: "ravi", text: "Nice work, Asha" });
    expect(atDesk(event(4, "joined", "asha"))).toBeNull();
  });
  it("seats you first, then your pair, then study mates", () => {
    const r = room({ members: [person("asha"), person("kai", { friend: "friends" }), person("ravi"), person("me")], pair: { id: "p", with: "ravi", seconds: 0 } });
    expect(seatOrder(r, "me").map((m) => m.id)).toEqual(["me", "ravi", "kai", "asha"]);
  });
  it("shows how far they are only when they show their time", () => {
    const open = person("asha", { own: { phase: "focus", since: at(-10), until: at(30) } });
    expect(focusProgress(open, NOW)).toBe(25);
    expect(minutesIn(open, "focus", NOW)).toBe(10);
    expect(minutesIn(open, "away", NOW)).toBeNull();
    const hidden = person("asha", { own: { phase: "focus", until: at(5) } });
    expect(focusProgress(hidden, NOW)).toBeNull();
    expect(minutesIn(hidden, "focus", NOW)).toBeNull();
  });
});

describe("the room's news", () => {
  it("puts sitting down and starting in one line", () => {
    const items = news(room({ events: [event(1, "joined", "asha", null, -2), event(2, "focus", "asha", null, -1, 25)] }), "me", NOW);
    expect(items.map((i) => i.text)).toEqual(["Asha sat down and started 25 min"]);
    expect(items[0].reply).toMatchObject({ kind: "strong", to: "asha" });
  });
  it("puts repeated cheers in one line", () => {
    const items = news(room({ events: [event(1, "clap", "asha", "ravi"), event(2, "clap", "asha", "ravi"), event(3, "clap", "asha", "me")] }), "me", NOW);
    expect(items.map((i) => i.text)).toEqual(["Asha to you: Nice work", "Asha to Ravi: Nice work \u00d72"]);
    expect(items[0].reply?.label).toBe("Cheer back");
    expect(items[1].reply).toBeNull();
  });
  it("offers an answer once, while it is fresh, to who is there and takes it", () => {
    const done = event(1, "done", "asha", null, -1, 25);
    expect(news(room({ events: [done] }), "me", NOW)[0].reply?.kind).toBe("clap");
    expect(news(room({ events: [done, event(2, "clap", "me", "asha")] }), "me", NOW)[1].reply).toBeNull();
    expect(news(room({ events: [event(1, "done", "asha", null, -20, 25)] }), "me", NOW)[0].reply).toBeNull();
    expect(news(room({ events: [done], members: [person("me")] }), "me", NOW)[0].reply).toBeNull();
    expect(news(room({ events: [done], members: [person("me"), person("asha", { canCheer: false })] }), "me", NOW)[0].reply).toBeNull();
  });

  it("counts who reacted to the student since they last looked", () => {
    const r = room({
      events: [
        event(1, "clap", "ravi", "me"),
        event(2, "clap", "asha", "me"),
        event(3, "fire", "asha", "me"),
        event(4, "nudge", "ravi", "me"),
        event(5, "wave", "asha", "ravi"),
        event(6, "wave", "me", "asha"),
        event(7, "clap", "demo-1", "me"),
        event(8, "focus", "ravi"),
      ],
    });
    expect(reactionsTo(r, "me", 0)).toBe(2);
    expect(reactionsTo(r, "me", 3)).toBe(1);
    expect(reactionsTo(r, "me", 4)).toBe(0);
    expect(reactionsTo({}, "me", 0)).toBe(0);
  });
  it("counts the cheers each person got, by kind", () => {
    const cheer = (kind: RoomEvent["kind"], to: string | null) => event(1, kind, "ravi", to);
    const got = cheersFor([cheer("clap", "me"), cheer("clap", "me"), cheer("fire", "me"), cheer("wave", "asha"), cheer("wave", null), cheer("nudge", "me")]);
    expect(got.get("me")).toEqual({ clap: 2, fire: 1 });
    expect(got.get("asha")).toEqual({ wave: 1 });
    expect(cheersFor(undefined).size).toBe(0);
  });
  it("speaks to you", () => {
    const said = (e: RoomEvent) => news(room({ events: [e] }), "me", NOW)[0].text;
    expect(said(event(1, "back", "me"))).toBe("You are back at it");
    expect(said(event(1, "day", "me", null, -1, 1))).toBe("You kept your streak: 1 day");
    expect(said(event(1, "focus", "asha"))).toBe("Asha started focusing");
    expect(said(event(1, "fire", "asha"))).toBe("Asha to everyone: On fire");
  });
});

describe("what is told", () => {
  it("only what is new, the most personal first", () => {
    const r = room({ events: [event(1, "clap", "asha", "me", 0), event(2, "nudge", "ravi", "me", 0)] });
    expect(whatToSay(r, "me", 0, NOW)).toEqual(["Ravi nudged you. Ready for another round?", "Asha: Nice work"]);
    expect(whatToSay(r, "me", 2, NOW)).toEqual([]);
    expect(whatToSay(r, "asha", 0, NOW)).toEqual([]);
  });
  it("sums up what came during a focus", () => {
    const r = room({ events: [event(1, "clap", "asha", "me", -20), event(2, "fire", "ravi", "me", -10), event(3, "clap", "asha", "me", -5)] });
    expect(whatToSay(r, "me", 0, NOW)).toEqual(["While you were focusing, Asha and Ravi cheered you on."]);
  });
  it("leaves out what the Rooms screen shows, and old nudges", () => {
    const r = room({ events: [event(1, "clap", "asha", "me", 0)] });
    expect(whatToSay(r, "me", 0, NOW)).toEqual(["Asha: Nice work"]);
    expect(whatToSay(r, "me", 0, NOW, true)).toEqual([]);
    expect(whatToSay(room({ events: [event(1, "nudge", "asha", "me", -9)] }), "me", 0, NOW)).toEqual([]);
  });
  it("names who sat through a round", () => {
    const r = room({ members: [person("me"), person("asha"), person("ravi", { joinedAt: at(-5) }), person("kai")] });
    expect(roundCompany(r, "me", (id) => id !== "kai", NOW).map((m) => m.name)).toEqual(["Asha"]);
  });
});

describe("sprints", () => {
  const sprint = (more: Partial<RoomSprint> = {}): RoomSprint => ({ id: "s", minutes: 25, startsAt: at(1), endsAt: at(26), finished: false, people: [{ id: "asha", name: "Asha", avatarUrl: null, madeIt: null }], ...more });
  it("start soon, run and end", () => {
    expect(sprintNow(sprint(), "me", NOW)).toMatchObject({ state: "soon", left: 60, joined: false, canJoin: true });
    expect(sprintNow(sprint(), "me", NOW + 4 * 60_000)).toMatchObject({ state: "on", canJoin: false });
    expect(sprintNow(sprint(), "asha", NOW + 26 * 60_000)).toMatchObject({ state: "done", joined: true, left: 0 });
  });
  it("say how it went", () => {
    const people = [
      { id: "asha", name: "Asha", avatarUrl: null, madeIt: true },
      { id: "me", name: "Me", avatarUrl: null, madeIt: true },
    ];
    expect(sprintNames(people, "me")).toBe("You and Asha");
    expect(sprintResult(sprint({ people }), "me")).toEqual({ made: true, text: "Sprint done. You and Asha made it." });
    expect(sprintResult(sprint({ people: [people[0], { ...people[1], madeIt: false }] }), "me")).toEqual({ made: false, text: "Sprint over. Asha made it. Catch the next one." });
  });
});

describe("badges and privacy", () => {
  it("reads badges, and passes over ones it doesn't know", () => {
    expect(readBadge("streak-30")?.name).toBe("30-day streak");
    expect(readBadge("moon-1")).toBeNull();
  });
  it("heads for the closest badge", () => {
    expect(nextBadge({ streak: 6, hours: 2, sprints: 1 })).toMatchObject({ id: "streak-7", left: "1 more day in a row" });
    expect(nextBadge({ streak: 100, hours: 500, sprints: 50 })).toBeNull();
  });
  it("agrees with the database on who is let in", () => {
    const who = ["stranger", "private", "mate"] as const;
    expect(who.map((w) => allows("everyone", w))).toEqual([true, true, true]);
    expect(who.map((w) => allows("known", w))).toEqual([false, true, true]);
    expect(who.map((w) => allows("friends", w))).toEqual([false, false, true]);
    expect(who.map((w) => allows("nobody", w))).toEqual([false, false, false]);
    expect(seenBy(PRIVACY_DEFAULTS, "stranger", "Maya")).toBe("Maya, focusing for 24 min, your streak");
  });
});

describe("the common room", () => {
  const listing = (over: Partial<RoomListing>): RoomListing => ({ ...room(), mine: false, known: false, count: 0, faces: [], ...over }) as RoomListing;
  it("is the one they moved from, else the fullest, and never another room", () => {
    const moved = (count: number, you = false) => ({ count, focusing: 0, you, faces: [] });
    const rooms = [listing({ id: "s", count: 6 }), listing({ id: "a", hall: true, count: 2, moved: moved(2) }), listing({ id: "b", hall: true, count: 3 })];
    expect(commonRoom(rooms)?.id).toBe("a");
    expect(commonRoom([...rooms, listing({ id: "mine", hall: true, moved: moved(1, true) })])?.id).toBe("mine");
    expect(commonRoom([listing({ id: "empty", hall: true })])?.id).toBe("empty");
    expect(commonRoom(rooms.slice(0, 1))).toBeNull();
  });
  it("says what people do, with their time only when they show it", () => {
    const now = Date.parse("2026-12-25T10:30:00Z");
    const face = (own?: RoomFace["own"]): RoomFace => ({ id: "x", name: "Asha", avatarUrl: null, own });
    const until = "2026-12-25T11:00:00Z";
    expect(whatTheyDo(face({ phase: "focus", since: "2026-12-25T10:06:00Z", until }), now).text).toBe("Focusing \u00b7 24 min");
    expect(whatTheyDo(face({ phase: "break", until }), now).text).toBe("On break");
    expect(whatTheyDo(face(null), now).text).toBe("Not started yet");
    expect(whatTheyDo(face(undefined), now).text).toBeNull();
  });
});

describe("the display name in rooms", () => {
  it("is saved clean, whatever was pasted", () => {
    expect(cleanDisplayName("  Night\n  Owl\u202E ")).toBe("Night Owl");
    expect(cleanDisplayName("\u200B ")).toBe("");
  });
  it("needs a letter or number, and fits on a desk", () => {
    expect(["", "Maya 2", "\u0905\u0928\u0941", "Owl \u{1F989}"].map(displayNameProblem)).toEqual([null, null, null, null]);
    expect(displayNameProblem("...")).toMatch(/letter/);
    expect(displayNameProblem("a".repeat(25))).toMatch(/24/);
  });
});
