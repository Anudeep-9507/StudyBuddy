import { describe, expect, it } from "vitest";
import { aimWords } from "@/lib/aim-words";
import { goodbyeWords, signName, type Together } from "./goodbye-lines";

const today = "2026-12-25";
const words = aimWords("exam");
const nothing: Together = { today, exam: null, mastered: 0 };
const exam = (date: string | null): Together => ({ today, mastered: 34, exam: { kind: "exam", name: "UPSC Prelims", date, startsOn: "2026-11-01" } });

describe("Buddy's goodbye", () => {
  it("uses their first name, goal and work", () => {
    const w = goodbyeWords("Maya Rao", words, exam("2027-01-22"), { streak: 12, totalDays: 40 });
    expect(w.title).toBe("Maya, please don\u2019t go");
    expect(w.plea).toContain("UPSC Prelims is only 28 days away");
    expect(w.sob).toContain("12 day streak");
    expect(w.done.map((d) => d.text)).toEqual(["12 day streak", "40 days studied", "34 topics mastered"]);
  });
  it("counts one day as one day, and knows the day itself", () => {
    expect(goodbyeWords("Maya", words, exam("2026-12-26"), null).plea).toContain("1 day away");
    expect(goodbyeWords("Maya", words, exam(today), null).plea).toContain("is today");
  });
  it("doesn't count down to a day that has passed", () => {
    expect(goodbyeWords("Maya", words, exam("2026-12-01"), null).plea).not.toContain("UPSC");
  });
  it("speaks of a goal without a date, in that goal's words", () => {
    const skill: Together = { today, mastered: 1, exam: { kind: "skill", name: "Hold a chat in Spanish", date: null, startsOn: today } };
    const w = goodbyeWords("Maya", aimWords("skill"), skill, null);
    expect(w.plea).toContain("\u201cHold a chat in Spanish\u201d");
    expect(w.done).toEqual([{ icon: "circle-check", text: "1 lesson learned" }]);
  });
  it("claims nothing for someone new", () => {
    const w = goodbyeWords("  ", words, nothing, { streak: 0, totalDays: 0 });
    expect(w).toMatchObject({ name: "", title: "Please don\u2019t go", done: [] });
    expect(w.sob).toContain("only just met");
  });
  it("leaves a name that is too long off the sign", () => {
    expect(signName("Anudeep")).toBe("Anudeep");
    expect(signName("Venkatanarasimha")).toBe("");
  });
});
