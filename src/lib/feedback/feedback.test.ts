import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { aimWords } from "@/lib/aim-words";
import { FEEDBACK_COMMENT_MAX, FEEDBACK_KINDS, FEEDBACK_PLACES, isFeedback, placeNames, placeOf, type Feedback } from "./feedback";

describe("feedback", () => {
  it("knows which part of the app an address is", () => {
    expect(placeOf("/today")).toBe("today");
    expect(placeOf("/revision/notes")).toBe("revision");
    expect(placeOf("/")).toBe("app");
    expect(placeOf("/something-new")).toBe("app");
  });

  it("names the parts in the person's own words", () => {
    const label = (aim: "exam" | "skill") => placeNames(aimWords(aim)).find((p) => p.value === "syllabus")?.label;
    expect(label("exam")).toBe("Syllabus");
    expect(label("skill")).toBe("Learning plan");
  });

  it("takes feedback without a comment, and nothing made up", () => {
    const fine: Feedback = { kind: "idea", place: "today", comment: "", share: false };
    expect(isFeedback(fine)).toBe(true);
    expect(isFeedback({ ...fine, kind: "spam" as Feedback["kind"] })).toBe(false);
    expect(isFeedback({ ...fine, place: "/today" as Feedback["place"] })).toBe(false);
    expect(isFeedback({ ...fine, comment: "x".repeat(FEEDBACK_COMMENT_MAX + 1) })).toBe(false);
  });

  it("matches what the database accepts", () => {
    const dir = "supabase/migrations";
    const sql = readFileSync(`${dir}/${readdirSync(dir).find((f) => f.endsWith("_feedback.sql"))}`, "utf8");
    const list = (column: string) => [...sql.match(new RegExp(`${column} in \\(([^)]*)\\)`))![1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
    expect(list("kind")).toEqual([...FEEDBACK_KINDS]);
    expect(list("place")).toEqual([...FEEDBACK_PLACES]);
    expect(sql).toContain(`between 1 and ${FEEDBACK_COMMENT_MAX}`);
  });
});
