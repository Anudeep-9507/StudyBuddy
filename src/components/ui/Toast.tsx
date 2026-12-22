"use client";

import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Icon, type IconName } from "./Icon";

export type ToastTone = "info" | "reminder" | "success" | "danger";

const TOAST_ICON: Record<ToastTone, IconName> = { info: "bell", reminder: "bell", success: "check", danger: "alert" };

/** One at a time. Success and info dismiss after about 5s; reminders and errors stay. Undo lives here. */
export interface ToastProps {
  tone?: ToastTone;
  title: string;
  body?: string;
  action?: ReactNode;
  onClose?: () => void;
  className?: string;
}

export function Toast({ tone = "info", title, body, action, onClose, className }: ToastProps) {
  return (
    <div className={cx("sb-toast", `sb-toast-${tone}`, className)} role={tone === "danger" ? "alert" : "status"}>
      <span className="sb-toast-icon">
        <Icon name={TOAST_ICON[tone]} size={18} />
      </span>
      <div className="sb-toast-text">
        <p className="sb-toast-title">{title}</p>
        {body && <p className="sb-toast-body">{body}</p>}
      </div>
      {action}
      {onClose && (
        <button type="button" className="sb-toast-close" onClick={onClose} aria-label="Dismiss">
          <Icon name="x" size={16} />
        </button>
      )}
    </div>
  );
}
