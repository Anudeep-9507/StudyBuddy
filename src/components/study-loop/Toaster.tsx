"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { emitBuddy } from "@/components/buddy/buddyBus";
import { Toast, type ToastProps } from "@/components/ui";
import "./study-loop.css";

export type ToastInput = Omit<ToastProps, "onClose" | "className">;

interface ToasterValue {
  show: (toast: ToastInput) => void;
  dismiss: () => void;
}

/* The screen's Toaster, for the parts of the shell outside it. */
let current: ToasterValue["show"] | null = null;
/** Shows a toast from the shell. False when this screen has no Toaster. */
export function showToast(toast: ToastInput): boolean {
  current?.(toast);
  return current !== null;
}

const ToasterContext = createContext<ToasterValue | null>(null);

/** Success and info toasts dismiss after about 5s; reminders and errors stay until closed. */
const AUTO_DISMISS_MS = 5000;

/**
 * One toast at a time, bottom-right on desktop and bottom-centre above the tab bar on smaller screens.
 * A new toast replaces the current one.
 */
export function Toaster({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastInput & { key: number }) | null>(null);
  const counter = useRef(0);
  const dismiss = useCallback(() => setToast(null), []);
  const show = useCallback((t: ToastInput) => {
    counter.current += 1;
    setToast({ ...t, key: counter.current });
    // Buddy hears every result: he cheers a success and comforts a failure.
    emitBuddy(t.tone === "success" ? "success" : t.tone === "danger" ? "error" : "info");
  }, []);

  useEffect(() => {
    if (!toast || toast.tone === "reminder" || toast.tone === "danger") return;
    const id = window.setTimeout(dismiss, AUTO_DISMISS_MS);
    return () => window.clearTimeout(id);
  }, [toast, dismiss]);

  useEffect(() => {
    current = show;
    return () => {
      if (current === show) current = null;
    };
  }, [show]);

  const value = useMemo(() => ({ show, dismiss }), [show, dismiss]);
  return (
    <ToasterContext value={value}>
      {children}
      <div className="sl-toasts" aria-live="polite">
        {toast && <Toast key={toast.key} {...withoutKey(toast)} onClose={dismiss} className="sl-toast-enter" />}
      </div>
    </ToasterContext>
  );
}

function withoutKey({ key, ...rest }: ToastInput & { key: number }): ToastInput {
  void key;
  return rest;
}

export function useToaster(): ToasterValue {
  const ctx = useContext(ToasterContext);
  if (!ctx) throw new Error("useToaster must be used inside <Toaster>");
  return ctx;
}
