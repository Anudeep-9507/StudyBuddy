import { useSyncExternalStore } from "react";

/**
 * The email last tried on the login form, so "Forgot password?" can start with it filled in.
 * It stays in this tab only and goes when the tab closes, so it isn't left behind on a shared computer.
 */
const KEY = "studybuddy-tried-email";

export function rememberTriedEmail(form: HTMLFormElement | null) {
  const email = form && new FormData(form).get("email");
  if (typeof email !== "string" || !email.trim()) return;
  try {
    sessionStorage.setItem(KEY, email.trim());
  } catch {
    // Storage is blocked: the field starts empty.
  }
}

function read() {
  try {
    return sessionStorage.getItem(KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

const noSubscribe = () => () => {};

/** Undefined on the server and when no email was tried in this tab. */
export function useTriedEmail() {
  return useSyncExternalStore(noSubscribe, read, () => undefined);
}
