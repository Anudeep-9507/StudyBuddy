"use client";

import { useActionState, useEffect } from "react";
import { continueWithGoogle, type AuthFormState } from "./actions";
import { FormError, submitKeeping, SubmitButton } from "./FormBits";

const GOOGLE_ERRORS: Record<string, string> = {
  google: "We couldn't log you in with Google. Try again, or use your email and password.",
  google_cancelled: "You left before Google finished. Try again, or use your email and password.",
  google_refused: "We couldn't create an account with that Google email. Temporary emails don't work here, so use another one.",
};

/** "Continue with Google" and the "or" above the email form. Logs in, or signs up the first time. */
export function GoogleForm({ next, error }: { next?: string; error?: string }) {
  const [state, action] = useActionState<AuthFormState, FormData>(continueWithGoogle, {});

  // Pressing Back on Google's page can bring this one back frozen as it was left, with the button still busy.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  // The browser knows the student's time zone; a new account needs it, as on the sign-up form.
  const submit = (form: FormData) => {
    form.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
    return action(form);
  };

  return (
    <>
      <form action={submit} onSubmit={(e) => submitKeeping(e, submit)} className="sb-auth-form">
        {next && <input type="hidden" name="next" value={next} />}
        <FormError message={state.error ?? (error ? GOOGLE_ERRORS[error] : undefined)} />
        <SubmitButton variant="ghost" className="sb-auth-google" pendingLabel="Opening Google…">
          <GoogleMark />
          Continue with Google
        </SubmitButton>
      </form>
      <p className="sb-auth-or">or</p>
    </>
  );
}

/** Google's logo, in the colours its sign-in rules ask for. */
function GoogleMark() {
  return (
    <svg width={18} height={18} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
