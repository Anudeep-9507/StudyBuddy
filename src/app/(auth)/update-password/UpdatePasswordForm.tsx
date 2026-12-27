"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui";
import { updatePassword, type AuthFormState } from "../actions";
import { FormError, SubmitButton } from "../FormBits";

export function UpdatePasswordForm({ tokenHash }: { tokenHash?: string }) {
  const [state, action] = useActionState<AuthFormState, FormData>(updatePassword, {});
  return (
    <form action={action} className="sb-auth-form" noValidate>
      {tokenHash && !state.linkUsed && <input type="hidden" name="token_hash" value={tokenHash} />}
      <Input
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="At least 8 characters."
        error={state.fieldErrors?.password}
      />
      <FormError message={state.error} />
      <SubmitButton pendingLabel="Saving…">Save password</SubmitButton>
    </form>
  );
}
