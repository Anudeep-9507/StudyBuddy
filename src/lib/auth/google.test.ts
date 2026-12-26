import { describe, expect, it } from "vitest";
import { googleProfileUpdate, loginError } from "./google";

describe("loginError", () => {
  const read = (query: string) => loginError(new URLSearchParams(query));

  it("tells Google's cancel from Supabase's refusals", () => {
    expect(read("error=access_denied")).toBe("google_cancelled");
    expect(read("error=access_denied&error_code=signup_disabled")).toBe("google");
  });

  it("knows an account the database refused", () => {
    expect(read("error=server_error&error_code=unexpected_failure&error_description=Database+error+saving+new+user")).toBe(
      "google_refused",
    );
  });

  it("knows an expired email link, and treats the rest as a failed login", () => {
    expect(read("error=access_denied&error_code=otp_expired")).toBe("link");
    expect(read("error=invalid_request&error_code=bad_oauth_state")).toBe("google");
    expect(read("")).toBe("google");
  });
});

describe("googleProfileUpdate", () => {
  const fresh = { avatar_url: null, timezone: "UTC", onboarded_at: null, created_at: "2026-12-23T10:00:00Z" };
  const picture = "https://lh3.googleusercontent.com/a/one";

  it("fills in a new profile", () => {
    expect(googleProfileUpdate(fresh, picture, "Asia/Kolkata")).toEqual({ avatar_url: picture, timezone: "Asia/Kolkata" });
  });

  it("keeps what an existing student has", () => {
    const own = { ...fresh, onboarded_at: "2026-12-23T11:00:00Z", avatar_url: "https://example.com/me.png" };
    expect(googleProfileUpdate(own, picture, "Asia/Kolkata")).toEqual({});
    expect(googleProfileUpdate({ ...fresh, timezone: "Asia/Kolkata" }, null, "Europe/London")).toEqual({});
  });

  it("follows a changed Google picture", () => {
    const next = "https://lh3.googleusercontent.com/a/two";
    expect(googleProfileUpdate({ ...fresh, avatar_url: picture }, next, null)).toEqual({ avatar_url: next });
    expect(googleProfileUpdate({ ...fresh, avatar_url: picture }, picture, null)).toEqual({});
  });

  it("ignores a made-up time zone and a picture that isn't https", () => {
    expect(googleProfileUpdate(fresh, "http://example.com/x.png", "Mars/Base")).toEqual({});
  });
});
