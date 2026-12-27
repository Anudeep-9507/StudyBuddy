"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { useFormStatus } from "react-dom";
import { Button, EmptyState, Icon, type ButtonProps } from "@/components/ui";
import type { AuthFormState } from "./actions";

/**
 * For a form's `onSubmit`: runs the action without React's reset of the form, so an answer that arrives while the
 * student is already correcting a field doesn't wipe it. Keep `action` on the form too, for a submit before the
 * page's scripts have loaded.
 */
export function submitKeeping(e: FormEvent<HTMLFormElement>, action: (form: FormData) => void) {
  e.preventDefault();
  const form = new FormData(e.currentTarget);
  startTransition(() => action(form));
}

/**
 * A submit button that disables itself while its form's request runs.
 */
export function SubmitButton({
  children,
  pendingLabel,
  ...rest
}: ButtonProps & { pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" fullWidth disabled={pending} {...rest}>
      {pending ? pendingLabel : children}
    </Button>
  );
}

/** A form-level error, announced to screen readers. */
export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="sb-hint sb-hint-error sb-auth-error" role="alert">
      <Icon name="alert" size={14} />
      {message}
    </p>
  );
}

/** Shown in place of a form once an email has gone out, with a button that sends it again. */
export function EmailSent({
  email,
  body,
  next,
  resend,
}: {
  email: string;
  body: string;
  next?: string;
  resend: (prev: AuthFormState, form: FormData) => Promise<AuthFormState>;
}) {
  const [state, action] = useActionState<AuthFormState, FormData>(resend, {});
  return (
    <>
      <div role="status">
        <EmptyState
          icon="check"
          title={state.sentTo ? `Sent again to ${email}` : `Check ${email}`}
          body={body}
        />
        {/* Our emails come from a new Gmail address, which Gmail files under spam. Reword this when they reach the inbox. */}
        <p className="sb-auth-spam">
          <strong>Look in your spam folder.</strong> Our emails often land there for now. Open it and choose &ldquo;Report not
          spam&rdquo; or &ldquo;Not spam&rdquo;, then use the button inside.
        </p>
      </div>
      <form action={action} className="sb-auth-form">
        <input type="hidden" name="email" value={email} />
        {next && <input type="hidden" name="next" value={next} />}
        <FormError message={state.error} />
        <SubmitButton variant="soft" pendingLabel="Sending…">
          Send it again
        </SubmitButton>
      </form>
    </>
  );
}
