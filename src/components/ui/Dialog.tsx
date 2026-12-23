"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "./Button";

/**
 * Confirmation before something is deleted, marked revised or can't be undone. Focus moves to its safe answer, Escape
 * cancels, and focus goes back to what opened it.
 */
export interface DialogProps {
  open?: boolean;
  /** Asks the question. */
  title: string;
  /** States the consequence. */
  body?: string;
  /** Names the action ("End session"). */
  confirmLabel?: string;
  /** Says what it keeps ("Keep going"). */
  cancelLabel?: string;
  tone?: "default" | "danger";
  /** Render in place, without the scrim (for documentation). */
  inline?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
  /** What the question is about, shown between the body and the buttons. */
  children?: ReactNode;
}

export function Dialog({ open, title, body, confirmLabel, cancelLabel, tone, inline, onConfirm, onCancel, children }: DialogProps) {
  const titleId = useId();
  const aboutId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const cancel = useRef(onCancel);
  useEffect(() => {
    cancel.current = onCancel;
  });

  useEffect(() => {
    if (open === false || inline) return;
    const opener = document.activeElement as HTMLElement | null;
    const buttons = [...(boxRef.current?.querySelectorAll("button") ?? [])];
    buttons[tone === "danger" ? 0 : buttons.length - 1]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cancel.current?.();
      } else if (e.key === "Tab" && buttons.length) {
        e.preventDefault();
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[(at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus();
    };
  }, [open, inline, tone]);

  if (open === false) return null;
  const box = (
    <div ref={boxRef} className="sb-dialog" role="alertdialog" aria-modal={inline ? undefined : true} aria-labelledby={titleId} aria-describedby={body || children ? aboutId : undefined}>
      <h2 id={titleId} className="sb-dialog-title">
        {title}
      </h2>
      {(body || children) && (
        <div id={aboutId}>
          {body && <p className="sb-dialog-body">{body}</p>}
          {children}
        </div>
      )}
      <div className="sb-dialog-actions">
        <Button variant="ghost" onClick={onCancel}>
          {cancelLabel || "Cancel"}
        </Button>
        <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm}>
          {confirmLabel || "Confirm"}
        </Button>
      </div>
    </div>
  );
  return inline ? <div className="sb-dialog-inline">{box}</div> : <div className="sb-scrim">{box}</div>;
}
