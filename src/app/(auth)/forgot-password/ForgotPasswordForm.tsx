"use client";

import { useActionState, type ReactNode } from "react";
import { Input } from "@/components/ui";
import { useTriedEmail } from "@/lib/auth/tried-email";
import { requestPasswordReset, type AuthFormState } from "../actions";
import { EmailSent, FormError, submitKeeping, SubmitButton } from "../FormBits";

/** Starts with the email last tried on the login form. */
export function ForgotPasswordForm({ notice }: { notice?: ReactNode }) {
  const tried = useTriedEmail();
  // Next keeps a left page as it was, so the key starts the form again when another email was tried since.
  return <ResetForm key={tried} tried={tried} notice={notice} />;
}

function ResetForm({ tried, notice }: { tried?: string; notice?: ReactNode }) {
  const [state, action] = useActionState<AuthFormState, FormData>(requestPasswordReset, {});

  if (state.sentTo) {
    return (
      <EmailSent
        email={state.sentTo}
        body="If there's an account for this email, the link lets you pick a new password. It expires in an hour."
        resend={requestPasswordReset}
      />
    );
  }

  return (
    <form action={action} onSubmit={(e) => submitKeeping(e, action)} className="sb-auth-form" noValidate>
      <Input
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.email ?? tried}
        error={state.fieldErrors?.email}
      />
      {/* The notice is from before this form was sent, so any answer replaces it. */}
      {state.email === undefined && notice}
      <FormError message={state.error} />
      <SubmitButton pendingLabel="Sending link…">Send reset link</SubmitButton>
    </form>
  );
}
