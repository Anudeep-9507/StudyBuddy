"use client";

import { useId, useState, type InputHTMLAttributes } from "react";
import { cx } from "@/lib/cx";
import { Icon } from "./Icon";

/** A labelled text field with an optional hint or error message. A password field gets an eye button that shows it. All other props go to the <input>. */
export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  /** Replaces the hint, turns the border danger and sets aria-invalid. */
  error?: string;
}

export function Input({ label, hint, error, id, className, type, ...rest }: InputProps) {
  const autoId = useId();
  const [shown, setShown] = useState(false);
  const secret = type === "password";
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
      <div className="sb-input-wrap">
        <input
          {...rest}
          type={secret && shown ? "text" : type}
          id={inputId}
          className="sb-input"
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? hintId : undefined}
        />
        {secret && (
          <button
            type="button"
            className="sb-input-eye"
            aria-label={shown ? "Hide password" : "Show password"}
            aria-controls={inputId}
            onClick={() => setShown(!shown)}
          >
            <Icon name={shown ? "eye-off" : "eye"} size={18} />
          </button>
        )}
      </div>
      {message && (
        <p id={hintId} className={error ? "sb-hint sb-hint-error" : "sb-hint"}>
          {error && <Icon name="alert" size={14} />}
          {message}
        </p>
      )}
    </div>
  );
}
