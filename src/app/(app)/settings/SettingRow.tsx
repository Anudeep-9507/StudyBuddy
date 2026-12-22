import type { ReactNode } from "react";

/** One setting: its name and a short hint on the left, the control on the right (stacked on phones). */
export function SettingRow({ label, hint, id, children }: { label: string; hint?: string; id?: string; children: ReactNode }) {
  return (
    <div className="sl-setting" role="group" aria-labelledby={id}>
      <div className="sl-setting-text">
        <span className="sb-label" id={id}>
          {label}
        </span>
        {hint && <p className="sb-hint">{hint}</p>}
      </div>
      <div className="sl-setting-control">{children}</div>
    </div>
  );
}
