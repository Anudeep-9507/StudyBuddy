import { describe, expect, it } from "vitest";
import { isAuthPath, isLanding, safeNext } from "./paths";

describe("safeNext", () => {
  it("keeps same-site paths with their query", () => {
    expect(safeNext("/syllabus?x=1")).toBe("/syllabus?x=1");
  });

  it("falls back to Today for missing values and auth screens", () => {
    expect(safeNext(null)).toBe("/today");
    expect(safeNext("/sign-in?next=/rooms")).toBe("/today");
  });

  it("never leaves the site", () => {
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/\r\n/evil.com"]) {
      expect(safeNext(bad)).toBe("/today");
    }
  });
});

describe("isLanding", () => {
  it("opens only the home page, and isn't treated as an auth screen", () => {
    expect(isLanding("/")).toBe(true);
    expect(isLanding("/today")).toBe(false);
    expect(isAuthPath("/")).toBe(false);
  });
});
