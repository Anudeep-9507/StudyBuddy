"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Input } from "@/components/ui";
import { sendSignInLink, signIn, type AuthFormState } from "../actions";
import { EmailSent, FormError, SubmitButton } from "../FormBits";

const LINK_ERRORS: Record<string, string> = {
  link: "That link has expired or was already used. Sign in below or ask for a new link.",
  profile: "We couldn't load your profile. Sign in again, and if it keeps happening, contact support.",
};

export function SignInForm({ next, error }: { next?: string; error?: string }) {
  const [pwState, pwAction] = useActionState<AuthFormState, FormData>(signIn, {});
  const [linkState, linkAction] = useActionState<AuthFormState, FormData>(sendSignInLink, {});
  const [last, setLast] = useState<"password" | "link" | null>(null);
  const [dismissedSent, setDismissedSent] = useState<string | null>(null);

  const state = last === "link" ? linkState : last === "password" ? pwState : {};
  if (linkState.sentTo && last === "link" && dismissedSent !== linkState.sentTo) {
    return (
      <EmailSent
        email={linkState.sentTo}
        body="If there's an account for this email, the link signs you in. It works once and expires in an hour."
        onBack={() => setDismissedSent(linkState.sentTo ?? null)}
      />
    );
  }

  const formError = state.error ?? (last === null && error ? LINK_ERRORS[error] : undefined);

  return (
    <form action={pwAction} className="sb-auth-form" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      <Input
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.email}
        error={state.fieldErrors?.email}
      />
      <div className="sb-auth-field-row">
        <Input
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          error={last === "password" ? state.fieldErrors?.password : undefined}
        />
        <Link className="sb-link sb-auth-aside" href="/forgot-password">
          Forgot password?
        </Link>
      </div>
      <FormError message={formError} />
      <SubmitButton pendingLabel="Signing in…" active={last !== "link"} onClick={() => setLast("password")}>
        Sign in
      </SubmitButton>
      <p className="sb-auth-or" aria-hidden="true">
        or
      </p>
      <SubmitButton
        variant="soft"
        formAction={linkAction}
        pendingLabel="Sending link…"
        active={last === "link"}
        onClick={() => setLast("link")}
      >
        Email me a sign-in link
      </SubmitButton>
    </form>
  );
}
