"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Input } from "@/components/ui";
import { GOOGLE_LOGIN } from "@/lib/auth/google";
import { rememberTriedEmail } from "@/lib/auth/tried-email";
import { logIn, type AuthFormState } from "../actions";
import { FormError, submitKeeping, SubmitButton } from "../FormBits";
import { GoogleForm } from "../GoogleForm";

const LINK_ERRORS: Record<string, string> = {
  link: "That link has expired or was already used. Login below, or sign up again to get a new one.",
  profile: "We couldn't load your profile. Login again, and if it keeps happening, contact support.",
};

export function LoginForm({ next, error }: { next?: string; error?: string }) {
  const [state, action] = useActionState<AuthFormState, FormData>(logIn, {});
  // The error in the address is from before this form was sent, so any answer replaces it.
  const earlier = state.email === undefined ? error : undefined;
  const formError = state.error ?? (earlier ? LINK_ERRORS[earlier] : undefined);

  return (
    <>
      {GOOGLE_LOGIN && <GoogleForm next={next} error={earlier} />}
      <form
        action={action}
        onSubmit={(e) => {
          rememberTriedEmail(e.currentTarget);
          submitKeeping(e, action);
        }}
        className="sb-auth-form"
        noValidate
      >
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
            error={state.fieldErrors?.password}
          />
          <Link
            className="sb-link sb-auth-aside"
            href="/forgot-password"
            onClick={(e) => rememberTriedEmail(e.currentTarget.closest("form"))}
          >
            Forgot password?
          </Link>
        </div>
        <FormError message={formError} />
        <SubmitButton pendingLabel="Logging in…">Login</SubmitButton>
      </form>
    </>
  );
}
