import { describe, expect, it } from "vitest";
import { answersProblem, cleanSubjects, nextStroke, padNotes, project, suggestedGoal, type OnboardingAnswers } from "./plan";

const TODAY = "2026-12-22";
const good: OnboardingAnswers = {
  name: "Asha",
  aim: "exam",
  target: "UPSC CSE",
  by: "2027-05-23",
  subjects: ["Polity"],
  nowMinutes: 210,
  goalMinutes: 240,
  streakGoal: 7,
};

describe("onboarding plan", () => {
  it("adds the goal up to the date", () => {
    expect(project(good, TODAY)).toEqual({ days: 152, goalHours: 608, nowHours: 532, dated: true });
  });

  it("looks 90 days ahead without a date, or when it is today", () => {
    expect(project({ ...good, by: null }, TODAY)).toMatchObject({ days: 90, goalHours: 360, dated: false });
    expect(project({ ...good, by: TODAY }, TODAY)).toMatchObject({ days: 90, dated: false });
  });

  it("suggests one step up", () => {
    expect([0, 30, 90, 210, 300].map(suggestedGoal)).toEqual([30, 60, 120, 240, 360]);
  });

  it("tidies subjects", () => {
    expect(cleanSubjects([" Maths ", "maths", "", "Physics"])).toEqual(["Maths", "Physics"]);
    expect(cleanSubjects(["a", "b", "c", "d", "e", "f", "g"])).toHaveLength(6);
  });

  it("accepts good answers, and a target and date left empty", () => {
    expect(answersProblem(good, TODAY)).toBeNull();
    expect(answersProblem({ ...good, target: "", by: null, subjects: [] }, TODAY)).toBeNull();
  });

  it("refuses bad ones", () => {
    expect(answersProblem({ ...good, name: "  " }, TODAY)).not.toBeNull();
    expect(answersProblem({ ...good, by: "2026-12-21" }, TODAY)).not.toBeNull();
    expect(answersProblem({ ...good, by: "2027-02-31" }, TODAY)).not.toBeNull();
    expect(answersProblem({ ...good, goalMinutes: 7 }, TODAY)).not.toBeNull();
    expect(answersProblem({ ...good, streakGoal: 8 }, TODAY)).not.toBeNull();
    expect(answersProblem({ ...good, aim: "x" as never }, TODAY)).not.toBeNull();
  });

  it("writes the pad from the answers so far", () => {
    expect(padNotes({ name: "Asha", aim: "habit" }, TODAY)).toEqual({ name: "Asha", target: "a daily habit" });
    expect(padNotes(good, TODAY)).toMatchObject({ target: "UPSC CSE", by: "23 May 2027 (152 days)", now: "3 to 4 hours a day" });
    expect(padNotes({ subjects: ["Maths", "Physics", "Art"] }, TODAY).subjects).toBe("Maths, Physics +1");
  });

  it("rubs out before it rewrites", () => {
    const seen = ["cat"];
    while (seen.at(-1) !== "cow") seen.push(nextStroke(seen.at(-1)!, "cow"));
    expect(seen).toEqual(["cat", "ca", "c", "co", "cow"]);
  });
});
