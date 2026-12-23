"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui";
import { isPhone } from "@/lib/phone";

export interface SettingsTab {
  id: string;
  label: string;
  icon: IconName;
  hint: string;
  panel: ReactNode;
}

/**
 * Settings sections as tabs: a side list on wide screens, a scrolling strip on phones.
 * Every panel stays mounted (only hidden), so half-filled forms survive a tab switch.
 * The open tab lives in the URL hash, so a reload or a shared link opens the same one.
 */
export function SettingsTabs({ tabs }: { tabs: SettingsTab[] }) {
  const [active, setActive] = useState(tabs[0].id);
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const read = () => {
      const id = window.location.hash.slice(1);
      if (!tabs.some((t) => t.id === id)) return;
      setActive(id);
      if (isPhone()) buttons.current[id]?.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [tabs]);

  function open(id: string, focus = false) {
    setActive(id);
    window.history.replaceState(null, "", `#${id}`);
    if (focus) buttons.current[id]?.focus();
    buttons.current[id]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const i = tabs.findIndex((t) => t.id === active);
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (step) {
      e.preventDefault();
      open(tabs[(i + step + tabs.length) % tabs.length].id, true);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      open(tabs[e.key === "Home" ? 0 : tabs.length - 1].id, true);
    }
  }

  return (
    <div className="sl-tabs">
      <div className="sl-tab-list sl-tab-strip" role="tablist" aria-label="Settings sections" aria-orientation="vertical" onKeyDown={onKey}>
        {tabs.map((t) => (
          <button
            key={t.id}
            ref={(el) => { buttons.current[t.id] = el; }}
            type="button"
            role="tab"
            id={`settings-tab-${t.id}`}
            aria-controls={`settings-panel-${t.id}`}
            aria-selected={t.id === active}
            tabIndex={t.id === active ? 0 : -1}
            className={t.id === active ? "sl-tab is-on" : "sl-tab"}
            onClick={() => open(t.id)}
          >
            <span className="sl-tab-icon" aria-hidden><Icon name={t.icon} size={18} /></span>
            <span className="sl-tab-text">
              <span className="sl-tab-label">{t.label}</span>
              <span className="sl-tab-hint">{t.hint}</span>
            </span>
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <section
          key={t.id}
          role="tabpanel"
          id={`settings-panel-${t.id}`}
          aria-labelledby={`settings-tab-${t.id}`}
          hidden={t.id !== active}
          className="sl-tab-panel"
        >
          {t.panel}
        </section>
      ))}
    </div>
  );
}
