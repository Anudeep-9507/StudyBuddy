"use client";

import { Check, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cx } from "@/lib/cx";
import { examDay } from "@/lib/study-loop/exam";
import type { TestTrackerData } from "@/lib/study-loop/server/test-tracker";
import { testWhen } from "@/lib/study-loop/test-tracker";
import { TestModals, tickTest, type OpenTest } from "./TestModals";
import "@/app/(app)/revision/revision-studio.css";
import "@/app/(app)/syllabus/syllabus.css";
import "./tests.css";

/** How many tests the card lists; the rest are on the test tracker page. */
const SHOWN = 5;

/** The test tracker under the subjects on Syllabus: the next tests, then the latest taken. Add, tick and note results here. */
export function TestCard({ data }: { data: TestTrackerData }) {
  const [open, setOpen] = useState<OpenTest>(null);
  const { rows, today } = data;
  return (
    <section aria-label="Test tracker" className="sy-card sy-subjects">
      <div className="sy-subjects-head">
        <h2 className="sy-eyebrow">Test tracker</h2>
        <button type="button" className="tt-card-add" aria-haspopup="dialog" onClick={() => setOpen({ kind: "add" })}>
          <Plus aria-hidden="true" />
          Add test
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="sy-meta">No tests yet. Add one, tick it once you take it, then note your result.</p>
      ) : (
        <ul className="tt-card-list">
          {rows.slice(0, SHOWN).map((t) => (
            <li key={t.id} className="tt-card-row">
              <button
                type="button"
                className={cx("rv-rep", t.taken && "is-done")}
                aria-pressed={t.taken}
                aria-haspopup="dialog"
                aria-label={`${t.name} taken`}
                onClick={() => setOpen(tickTest(t))}
              >
                {t.taken && <Check aria-hidden="true" />}
              </button>
              <button type="button" className="tt-card-test" aria-haspopup="dialog" aria-label={`Edit ${t.name}`} onClick={() => setOpen({ kind: "edit", test: t })}>
                <span className="tt-card-name">{t.name}</span>
                <span className="sy-meta">
                  {t.subject ? `${t.subject} \u00b7 ` : ""}
                  {examDay(t.date, today)}
                </span>
              </button>
              {t.taken ? (
                <button type="button" className={t.result ? "tt-result" : "st-btn st-btn-h7 st-btn-tint"} aria-haspopup="dialog" onClick={() => setOpen({ kind: "result", test: t })}>
                  {t.result ? <strong>{`${t.result.score} / ${t.result.max}`}</strong> : "Add result"}
                </button>
              ) : (
                <span className={cx("rv-next", t.date <= today ? "is-due" : "is-upcoming")}>{testWhen(t.date, today)}</span>
              )}
            </li>
          ))}
        </ul>
      )}

      <Link href="/tests" className="st-btn st-btn-h9 st-btn-tint">
        {rows.length > SHOWN ? `See all ${rows.length} tests` : "Go to test tracker"}
      </Link>
      <TestModals data={data} open={open} onOpen={setOpen} />
    </section>
  );
}
