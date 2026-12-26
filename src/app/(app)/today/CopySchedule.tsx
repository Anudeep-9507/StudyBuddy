"use client";

import { Button, Icon } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import type { ISODate } from "@/lib/study-loop/dates";
import { dateText, dayLabel, slotsText } from "@/lib/study-loop/plan-days";
import type { AgendaEntry } from "@/lib/study-loop/today";
import type { ReactNode } from "react";

/** Copies another day's schedule to an empty one: `children` picks the day, and what is on it shows before it is copied. */
export function CopySchedule({
  from,
  agenda,
  to,
  today,
  busy,
  error,
  onCopy,
  onClose,
  children,
}: {
  /** The picked day, or null when there is none to pick. */
  from: ISODate | null;
  /** Its slots, or null while they load. */
  agenda: AgendaEntry[] | null;
  to: ISODate;
  today: ISODate;
  busy: boolean;
  error: string | null;
  onCopy: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const total = agenda?.reduce((n, a) => n + (a.kind === "break" ? 0 : (a.planItem.durationMinutes ?? 0)), 0) ?? 0;
  const name = from && dayLabel(from, today);
  return (
    <div className="st-plan-form st-copy">
      <div className="st-copy-body">
        {children}
        <section className="st-copy-preview" aria-label="Slots to copy" aria-live="polite">
          {from && agenda?.length ? (
            <>
              <p className="st-copy-head">
                <strong>{name === dateText(from, today) ? name : `${name}, ${dateText(from, today)}`}</strong>
                <span>
                  {slotsText(agenda)}
                  {total > 0 && ` \u00b7 ${formatMinutes(total)}`}
                </span>
              </p>
              {/* Scrolls when the day is a long one, so it takes the keyboard's focus. */}
              <ul tabIndex={0} aria-label="Slots">
                {agenda.map((a) => (
                  <li key={a.id} className={a.kind === "break" ? "is-rest" : undefined}>
                    <span className="st-copy-time">{a.time}</span>
                    <span className="st-copy-title">{a.title}</span>
                    {a.planItem.mandatory && to !== today && <Icon name="lock" size={12} />}
                    <span className="st-copy-length">{a.duration}</span>
                  </li>
                ))}
              </ul>
              {to === today && agenda.some((a) => a.planItem.mandatory) && <p className="sb-hint">Mandatory slots are copied as optional, because on today they would be locked at once.</p>}
            </>
          ) : (
            <p className="st-history-empty">{from ? "Loading\u2026" : "Pick a day with a dot to see its slots."}</p>
          )}
        </section>
      </div>
      {error && (
        <p className="st-plan-error" role="alert">
          {error}
        </p>
      )}
      <div className="st-plan-actions sb-sheet-actions">
        <Button className="sb-sheet-main" disabled={busy || !agenda?.length} onClick={onCopy}>
          {`Copy to ${name ? dayLabel(to, today).replace(/^(Today|Tomorrow)$/, (d) => d.toLowerCase()) : "this day"}`}
        </Button>
        <Button variant="ghost" className="sb-sheet-cancel" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
