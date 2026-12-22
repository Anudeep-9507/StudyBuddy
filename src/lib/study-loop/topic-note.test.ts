import { describe, expect, it } from "vitest";
import { cleanNote, NOTE_BODY_MAX, NOTE_TITLE_MAX, noteProblem } from "./topic-note";

describe("topic note", () => {
  it("needs a title, not a description", () => {
    expect(noteProblem({ title: "  ", body: "text" })).toBe("Give the note a title.");
    expect(noteProblem({ title: "Aldol", body: "" })).toBeNull();
  });

  it("keeps to the database's limits, counted after trimming", () => {
    expect(noteProblem({ title: ` ${"a".repeat(NOTE_TITLE_MAX)} `, body: "b".repeat(NOTE_BODY_MAX) })).toBeNull();
    expect(noteProblem({ title: "a".repeat(NOTE_TITLE_MAX + 1), body: "" })).toMatch(/title/);
    expect(noteProblem({ title: "a", body: "b".repeat(NOTE_BODY_MAX + 1) })).toMatch(/description/);
  });

  it("trims the ends and keeps line breaks inside", () => {
    expect(cleanNote({ title: " a ", body: "\none\n\ntwo\n" })).toEqual({ title: "a", body: "one\n\ntwo" });
  });
});
