"use client";

import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/lib/cx";
import { useKeyboardInset, useSheetDrag } from "@/lib/phone";
import { Icon } from "./Icon";

/**
 * A sheet over the page for adding or editing something: a title, a close button, and the form inside.
 * Escape, the close button and a click on the scrim all close it. Focus moves in when it opens, stays inside
 * while it is open, and goes back to what opened it when it closes. For a yes/no question use Dialog.
 * On phones it is a bottom sheet: it stays above the keyboard, and pulling its head down closes it.
 */
export interface ModalProps {
  open: boolean;
  title: string;
  /** One line under the title, saying what the form does. */
  description?: ReactNode;
  size?: "sm" | "md" | "lg";
  className?: string;
  onClose: () => void;
  children: ReactNode;
}

const noSubscribe = () => () => {};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({ open, title, description, size = "md", className, onClose, children }: ModalProps) {
  const titleId = useId();
  const bodyId = useId();
  const box = useRef<HTMLDivElement>(null);
  // False on the server and during hydration, so a modal that starts open renders the same HTML on both.
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  const scrim = useRef<HTMLDivElement>(null);
  useKeyboardInset(scrim, open && mounted);
  const drag = useSheetDrag(box, onClose);

  useEffect(() => {
    if (!open || !mounted) return;
    const opener = document.activeElement as HTMLElement | null;
    const el = box.current;
    // What the modal asks for, else the first field, else the first control after the close button.
    const asked = el?.querySelector<HTMLElement>("[data-autofocus]");
    const first = asked ?? el?.querySelector<HTMLElement>('input:not([type=hidden]):not([disabled]):not([tabindex="-1"]), [role=combobox]:not([disabled]), select, textarea')
      ?? el?.querySelectorAll<HTMLElement>(FOCUSABLE)[1];
    // On a touch screen a focused field brings the keyboard up over the form, so only a form that is one field starts there.
    const typed = el?.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([tabindex="-1"]), textarea, [role=combobox]').length;
    if (window.matchMedia("(pointer: coarse)").matches && typed !== 1 && !asked) el?.focus();
    else first?.focus();
    const scroll = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      // A confirmation on top of the modal answers its own keys.
      if (document.querySelector(".sb-scrim [role=alertdialog]")) return;
      // So does another modal opened from this one.
      if ([...document.querySelectorAll(".sb-modal")].at(-1) !== el) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
        return;
      }
      if (e.key !== "Tab" || !el) return;
      const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => n.offsetParent !== null);
      if (!items.length) return;
      const [head, tail] = [items[0], items[items.length - 1]];
      if (e.shiftKey && document.activeElement === head) {
        e.preventDefault();
        tail.focus();
      } else if (!e.shiftKey && document.activeElement === tail) {
        e.preventDefault();
        head.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = scroll;
      if (opener?.isConnected) opener.focus();
    };
  }, [open, mounted]);

  if (!open || !mounted) return null;
  return createPortal(
    <div ref={scrim} className="sb-modal-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={box}
        className={cx("sb-modal", `is-${size}`, className)}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby={titleId}
        aria-describedby={description ? bodyId : undefined}
      >
        <header className="sb-modal-head" {...drag}>
          <div className="sb-modal-heading">
            <h2 id={titleId} className="sb-modal-title">
              {title}
            </h2>
            {description && (
              <p id={bodyId} className="sb-modal-lead">
                {description}
              </p>
            )}
          </div>
          <button type="button" className="sb-modal-close" aria-label="Close" onClick={onClose}>
            <Icon name="x" size={18} />
          </button>
        </header>
        <div className="sb-modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
