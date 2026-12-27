"use client";

import { Check, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { useEmptyPage } from "@/components/buddy/useEmptyPage";
import { TestModals, tickTest, type OpenTest } from "@/components/tests/TestModals";
import { Button, EmptyState } from "@/components/ui";
import { cx } from "@/lib/cx";
import { examDay } from "@/lib/study-loop/exam";
import type { TestTrackerData } from "@/lib/study-loop/server/test-tracker";
import { testPercent, testWhen, type TestRow } from "@/lib/study-loop/test-tracker";
// The table is the Revision table's, so the two always look the same.
import "../revision/revision-studio.css";
import "@/components/tests/tests.css";

/** The test tracker: every test in one table, ticked once it is taken, with its result. */
export function TestStudio({ data }: { data: TestTrackerData }) {
  const [open, setOpen] = useState<OpenTest>(null);
  const { rows, today } = data;
  useEmptyPage("tests", !rows.length);
  const toTake = rows.filter((t) => !t.taken).length;

  return (
    <div className="rv">
      <div className="rv-head">
        <div className="rv-head-title">
          <h1 className="rv-h1">Test Tracker</h1>
          <span className="rv-summary">
            <span className="rv-dot rv-dot-streak" aria-hidden="true" />
            {toTake} to take &middot; {rows.length - toTake} taken
          </span>
        </div>
        <button type="button" className="rv-add-btn" aria-haspopup="dialog" onClick={() => setOpen({ kind: "add" })}>
          <Plus aria-hidden="true" />
          Add Test
        </button>
      </div>

      <section aria-label="Your tests" className="rv-card">
        {rows.length === 0 ? (
          <EmptyState
            icon="chart-column"
            title="No tests yet"
            body="Add a test, tick it once you take it, then note your result."
            action={
              <Button size="sm" variant="soft" icon="plus" onClick={() => setOpen({ kind: "add" })}>
                Add test
              </Button>
            }
          />
        ) : (
          <div className="rv-scroll">
            <table className="rv-table">
              <thead>
                <tr>
                  <th scope="col" className="rv-first">Taken</th>
                  <th scope="col">Test</th>
                  <th scope="col" className="tt-subject">Subject</th>
                  <th scope="col">Date</th>
                  <th scope="col">Result</th>
                  <th scope="col" className="rv-last">
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id}>
                    <td className="rv-first rv-nowrap">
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
                    </td>
                    <td className="rv-topic">{t.name}</td>
                    <td className="rv-nowrap tt-subject">
                      {t.subject ? (
                        <span className={cx("rv-subject", `tone-${t.tone}`)}>
                          <span className="rv-dot" aria-hidden="true" />
                          {t.subject}
                        </span>
                      ) : (
                        <span className="tt-none">All subjects</span>
                      )}
                    </td>
                    <td className="rv-learned rv-nowrap">{examDay(t.date, today)}</td>
                    <td className="rv-nowrap">
                      <Result test={t} today={today} onOpen={() => setOpen({ kind: "result", test: t })} />
                    </td>
                    <td className="rv-last rv-nowrap tt-edit-cell">
                      <button type="button" className="tt-edit" aria-haspopup="dialog" aria-label={`Edit ${t.name}`} title="Edit" onClick={() => setOpen({ kind: "edit", test: t })}>
                        <Pencil aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <TestModals data={data} open={open} onOpen={setOpen} />
    </div>
  );
}

/** How far off a test is, then its marks once it is taken. */
function Result({ test, today, onOpen }: { test: TestRow; today: string; onOpen: () => void }) {
  if (!test.taken) {
    const soon = test.date <= today;
    return (
      <span className={cx("rv-next", soon ? "is-due" : "is-upcoming")}>
        {soon && <span className="rv-dot rv-dot-streak" aria-hidden="true" />}
        {testWhen(test.date, today)}
      </span>
    );
  }
  if (!test.result)
    return (
      <button type="button" className="st-btn st-btn-h7 st-btn-tint" aria-haspopup="dialog" aria-label={`Add result for ${test.name}`} onClick={onOpen}>
        Add result
      </button>
    );
  return (
    <button type="button" className="tt-result" aria-haspopup="dialog" title="Change result" onClick={onOpen}>
      <strong>
        {test.result.score} / {test.result.max}
      </strong>
      <span>{testPercent(test.result)}%</span>
    </button>
  );
}
