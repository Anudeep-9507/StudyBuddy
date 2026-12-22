"use client";

import { useId } from "react";
import { Button } from "./Button";

/** Confirmation before something that can't be undone. Everything else is undone from a Toast. */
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
}

export function Dialog({ open, title, body, confirmLabel, cancelLabel, tone, inline, onConfirm, onCancel }: DialogProps) {
  const titleId = useId();
  if (open === false) return null;
  const box = (
    <div className="sb-dialog" role="alertdialog" aria-modal={inline ? undefined : true} aria-labelledby={titleId}>
      <h2 id={titleId} className="sb-dialog-title">
        {title}
      </h2>
      {body && <p className="sb-dialog-body">{body}</p>}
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
