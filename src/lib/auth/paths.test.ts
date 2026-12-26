import { describe, expect, it } from "vitest";
import { isAuthPath, isLanding, isLegalPage, isRoomInvite, safeNext, withNext } from "./paths";

describe("safeNext", () => {
  it("keeps same-site paths with their query", () => {
    expect(safeNext("/syllabus?x=1")).toBe("/syllabus?x=1");
  });

  it("falls back to Today for missing values and auth screens", () => {
    expect(safeNext(null)).toBe("/today");
    expect(safeNext("/login?next=/rooms")).toBe("/today");
  });

  it("never leaves the site", () => {
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/\r\n/evil.com"]) {
      expect(safeNext(bad)).toBe("/today");
    }
  });
});

describe("withNext", () => {
  it("carries an invite through the screens before it", () => {
    const to = withNext("/welcome", "/rooms?invite=abc123");
    expect(to).toBe("/welcome?next=%2Frooms%3Finvite%3Dabc123");
    expect(new URL(to, "https://x.test").searchParams.get("next")).toBe("/rooms?invite=abc123");
  });

  it("adds nothing for Today, and never an address off the site", () => {
    expect(withNext("/signup", undefined)).toBe("/signup");
    expect(withNext("/signup", "/today")).toBe("/signup");
    expect(withNext("/signup", "//evil.com")).toBe("/signup");
  });

  it("knows an invite from other screens", () => {
    expect(isRoomInvite("/rooms?invite=abc123")).toBe(true);
    expect(isRoomInvite("/rooms")).toBe(false);
    expect(isRoomInvite(null)).toBe(false);
  });
});

describe("isLanding", () => {
  it("opens only the home page, and isn't treated as an auth screen", () => {
    expect(isLanding("/")).toBe(true);
    expect(isLanding("/today")).toBe(false);
    expect(isAuthPath("/")).toBe(false);
  });
});

describe("isLegalPage", () => {
  it("opens the two legal pages and nothing under or beside them", () => {
    expect(isLegalPage("/privacy")).toBe(true);
    expect(isLegalPage("/terms")).toBe(true);
    for (const closed of ["/today", "/settings", "/terms/x", "/privacy-settings"]) expect(isLegalPage(closed)).toBe(false);
  });

  it("isn't an auth screen, so logging in can lead back to it", () => {
    expect(safeNext("/privacy")).toBe("/privacy");
  });
});
