/**
 * Waits for a Server Action from the browser. The call itself fails when the connection is gone, so that comes back as an
 * answer like any other: the screen can say so and be used again, instead of waiting forever.
 */
export async function reach<R extends { ok: boolean }>(call: Promise<R>): Promise<R | { ok: false; error: string; ended?: undefined }> {
  try {
    return await call;
  } catch {
    return { ok: false, error: "Couldn\u2019t reach StudyBuddy. Check your connection and try again." };
  }
}
