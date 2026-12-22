"use client";

import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { examCountdown, examDay } from "@/lib/study-loop/exam";
import type { ExamData } from "@/lib/study-loop/server/exam";
import { ExamModal } from "./ExamModal";

/** The exam Today counts down to, for adding one after "Not now" or changing it later. */
export function ExamSettings({ today, plan }: ExamData) {
  const [editing, setEditing] = useState(false);
  if (!plan) return null;
  const exam = plan.status === "set" ? plan.exam : null;
  const c = exam && examCountdown(exam, today);
  return (
    <Card
      title="Exam"
      subtitle={
        exam && c
          ? `${exam.name}, ${examDay(exam.date, today)}. ${c.count != null ? `${c.count} ${c.headline}` : c.headline}.`
          : "Preparing for one? Add its date and Today will count down the days."
      }
      action={
        <Button variant="soft" size="sm" aria-haspopup="dialog" onClick={() => setEditing(true)}>
          {exam ? "Change" : "Add exam"}
        </Button>
      }
    >
      <ExamModal open={editing} plan={plan} today={today} onClose={() => setEditing(false)} />
    </Card>
  );
}
