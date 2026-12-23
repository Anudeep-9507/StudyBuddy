"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui";
import { requestPasswordReset, type AuthFormState } from "../actions";
import { EmailSent, FormError, submitKeeping, SubmitButton } from "../FormBits";

export function ForgotPasswordForm() {
  const [state, action] = useActionState<AuthFormState, FormData>(requestPasswordReset, {});

  if (state.sentTo) {
    return (
      <EmailSent
        email={state.sentTo}
        body="If there's an account for this email, the link lets you pick a new password. It expires in an hour."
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
        defaultValue={state.email}
        error={state.fieldErrors?.email}
      />
      <FormError message={state.error} />
      <SubmitButton pendingLabel="Sending link…">Send reset link</SubmitButton>
    </form>
  );
}
