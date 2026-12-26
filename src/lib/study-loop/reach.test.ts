import { describe, expect, it } from "vitest";
import { reach } from "./reach";

describe("reach", () => {
  it("passes an answer on as it is", async () => {
    expect(await reach(Promise.resolve({ ok: true, id: "a" }))).toEqual({ ok: true, id: "a" });
    expect(await reach(Promise.resolve({ ok: false, error: "No." }))).toEqual({ ok: false, error: "No." });
  });

  it("turns a lost connection into an answer", async () => {
    expect(await reach(Promise.reject(new TypeError("Failed to fetch")))).toMatchObject({ ok: false, error: expect.stringContaining("connection") });
  });
});
