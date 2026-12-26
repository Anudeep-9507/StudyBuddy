"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";

/** Closes a panel under a top bar button on a press outside `wrap`, or on Escape, which returns to the button. */
export function useDismiss(open: boolean, wrap: RefObject<HTMLElement | null>, button: RefObject<HTMLElement | null>, onClose: () => void) {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, wrap, button]);
}
