"use client";

import { useId, type InputHTMLAttributes } from "react";
import { cx } from "@/lib/cx";
import { Icon } from "./Icon";

/** A labelled text field with an optional hint or error message. All other props go to the <input>. */
export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  /** Replaces the hint, turns the border danger and sets aria-invalid. */
  error?: string;
}

export function Input({ label, hint, error, id, className, ...rest }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const message = error || hint;
  return (
    <div className={cx("sb-field", error && "sb-field-error", className)}>
      {label && (
        <label className="sb-label" htmlFor={inputId}>
          {label}
        </label>
      )}
      <input
        {...rest}
        id={inputId}
        className="sb-input"
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? hintId : undefined}
      />
      {message && (
        <p id={hintId} className={error ? "sb-hint sb-hint-error" : "sb-hint"}>
          {error && <Icon name="alert" size={14} />}
          {message}
        </p>
      )}
    </div>
  );
}
