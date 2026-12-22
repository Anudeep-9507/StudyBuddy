"use client";

import { useActionState, useState } from "react";
import { Input } from "@/components/ui";
import { signUp, type AuthFormState } from "../actions";
import { EmailSent, FormError, SubmitButton } from "../FormBits";

export function SignUpForm() {
  const [state, action] = useActionState<AuthFormState, FormData>(signUp, {});
  const [dismissedSent, setDismissedSent] = useState<string | null>(null);

  // The browser knows the student's time zone; it decides what "today" means for goals and revisions.
  const submit = (form: FormData) => {
    form.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
    return action(form);
  };

  if (state.sentTo && dismissedSent !== state.sentTo) {
    return (
      <EmailSent
        email={state.sentTo}
        body="Open the link we sent to confirm your email, and you're in. It expires in a day."
        onBack={() => setDismissedSent(state.sentTo ?? null)}
      />
    );
  }

  return (
    <form action={submit} className="sb-auth-form" noValidate>
      <Input
        label="Your name"
        name="name"
        autoComplete="given-name"
        required
        maxLength={60}
        defaultValue={state.name}
        hint="Buddy and your study partners will see this."
        error={state.fieldErrors?.name}
      />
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
      <Input
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="At least 8 characters."
        error={state.fieldErrors?.password}
      />
      <FormError message={state.error} />
      <SubmitButton pendingLabel="Creating account…">Create account</SubmitButton>
    </form>
  );
}
