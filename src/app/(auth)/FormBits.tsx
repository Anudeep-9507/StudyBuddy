"use client";

import { startTransition, type FormEvent } from "react";
import { useFormStatus } from "react-dom";
import { Button, EmptyState, Icon, type ButtonProps } from "@/components/ui";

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
 * `active` says whether this button started the request, so only it shows the pending label.
 */
export function SubmitButton({
  children,
  pendingLabel,
  active = true,
  ...rest
}: ButtonProps & { pendingLabel: string; active?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" fullWidth disabled={pending} {...rest}>
      {pending && active ? pendingLabel : children}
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

/** Shown in place of a form once an email has gone out. */
export function EmailSent({ email, body, onBack }: { email: string; body: string; onBack: () => void }) {
  return (
    <div role="status">
      <EmptyState
        icon="check"
        title={`Check ${email}`}
        body={body}
        action={
          <Button variant="soft" onClick={onBack}>
            Use a different email
          </Button>
        }
      />
    </div>
  );
}
