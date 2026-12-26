"use client";

import { useToaster } from "@/components/study-loop/Toaster";
import { Dialog, Modal } from "@/components/ui";
import { reach } from "@/lib/study-loop/reach";
import { deleteTest, markTest } from "@/lib/study-loop/server/test-actions";
import type { TestTrackerData } from "@/lib/study-loop/server/test-tracker";
import type { TestRow } from "@/lib/study-loop/test-tracker";
import { ResultForm, TestForm } from "./TestForms";

/** What is open over the page. */
export type OpenTest = { kind: "add" } | { kind: "edit" | "result" | "untick" | "delete"; test: TestRow } | null;

/** What ticking a test's box opens: marking it as taken, or asking before that is taken back. */
export const tickTest = (test: TestRow): OpenTest => ({ kind: test.taken ? "untick" : "result", test });

/** The test tracker's forms and questions, for its page and its card on Syllabus. */
export function TestModals({ data, open, onOpen }: { data: TestTrackerData; open: OpenTest; onOpen: (next: OpenTest) => void }) {
  const toaster = useToaster();
  const { rows, subjects, today } = data;
  const close = () => onOpen(null);
  // New results start from the total of the latest test that has one: mocks are usually out of the same marks.
  const usualMax = rows.find((t) => t.result)?.result?.max ?? null;

  const run = async (action: ReturnType<typeof markTest>, done: string) => {
    close();
    const res = await reach(action);
    toaster.show(res.ok ? { tone: "success", title: done } : { tone: "danger", title: res.error });
  };

  const test = open && "test" in open ? open.test : null;
  return (
    <>
      <Modal open={open?.kind === "add" || open?.kind === "edit"} title={test ? "Edit test" : "Add a test"} size="sm" onClose={close}>
        <TestForm test={test} subjects={subjects} today={today} onClose={close} onDelete={() => test && onOpen({ kind: "delete", test })} />
      </Modal>

      <Modal open={open?.kind === "result"} title={test?.taken ? "Your result" : "Mark as taken"} description={test?.name} size="sm" onClose={close}>
        {test && <ResultForm test={test} usualMax={usualMax} onClose={close} />}
      </Modal>

      <Dialog
        open={open?.kind === "untick"}
        title={`Mark ${test?.name} as not taken?`}
        body={test?.result ? "Its result is removed." : "It goes back to your tests to take."}
        cancelLabel="Keep it taken"
        confirmLabel="Mark as not taken"
        tone={test?.result ? "danger" : undefined}
        onCancel={close}
        onConfirm={() => test && void run(markTest(test.id, false, null), "Marked as not taken.")}
      />
      <Dialog
        open={open?.kind === "delete"}
        title={`Delete ${test?.name}?`}
        body={test?.result ? "The test and its result are deleted." : "It goes from your test tracker."}
        cancelLabel="Keep test"
        confirmLabel="Delete test"
        tone="danger"
        onCancel={close}
        onConfirm={() => test && void run(deleteTest(test.id), "Test deleted.")}
      />
    </>
  );
}
