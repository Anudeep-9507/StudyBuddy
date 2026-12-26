"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui";

export interface SettingsTab {
  id: string;
  label: string;
  icon: IconName;
  hint: string;
  /** Ids of cards in it that a link can name instead, like /settings#room-privacy. */
  cards?: string[];
  panel: ReactNode;
}

/** Sections that had another name. Bookmarks and pages opened before the change still use it. */
const RENAMED: Record<string, string> = { alarm: "notifications" };

/**
 * Settings sections as tabs: a side list on wide screens, two columns above the open one on narrow screens, so
 * every section is in sight. Every panel stays mounted (only hidden), so half-filled forms survive a tab switch.
 * The open tab lives in the URL hash, so a reload or a shared link opens the same one.
 */

export function SettingsTabs({ tabs }: { tabs: SettingsTab[] }) {
  const [active, setActive] = useState(tabs[0].id);
  /** The card a link asked for, scrolled to once its section shows. One that arrives later does that itself. */
  const [card, setCard] = useState<string | null>(null);
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const read = () => {
      const hash = window.location.hash.slice(1);
      const id = tabs.find((t) => t.id === (RENAMED[hash] ?? hash) || t.cards?.includes(hash))?.id;
      if (!id) return;
      setActive(id);
      setCard(tabs.some((t) => t.cards?.includes(hash)) ? hash : null);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [tabs]);

  useEffect(() => {
    if (card) document.getElementById(card)?.scrollIntoView({ block: "start" });
  }, [card]);

  function open(id: string, focus = false) {
    setActive(id);
    setCard(null);
    window.history.replaceState(null, "", `#${id}`);
    if (focus) buttons.current[id]?.focus();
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
      <div className="sl-tab-list" role="tablist" aria-label="Settings sections" aria-orientation="vertical" onKeyDown={onKey}>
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
