"use client";

import { Icon } from "@/components/ui/Icon";
import { closeFloatingTimer, openFloatingTimer, useCanFloat, useFloatingWindow } from "@/lib/study-loop/floating-window";

/** On the timer card while it runs: pops the timer out over other sites, or puts it away. */
export function FloatButton() {
  const can = useCanFloat();
  const on = useFloatingWindow() !== null;
  if (!can) return null;
  return (
    <button
      type="button"
      className="st-float"
      aria-pressed={on}
      aria-label="Floating timer"
      title={on ? "Close the floating timer" : "Float the timer over other sites"}
      onClick={() => (on ? closeFloatingTimer(true) : void openFloatingTimer())}
    >
      <Icon name="float" size={16} />
    </button>
  );
}
