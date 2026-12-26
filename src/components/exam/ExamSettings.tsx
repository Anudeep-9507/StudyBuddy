"use client";

import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { AIM_WORDS, dayOf, examCountdown, examDay } from "@/lib/study-loop/exam";
import type { ExamData } from "@/lib/study-loop/server/exam";
import { ExamModal, planKind } from "./ExamModal";

/** What Today counts down to: an exam or another goal, set in the welcome questions and changed here. */
export function ExamSettings({ today, plan }: ExamData) {
  const [editing, setEditing] = useState(false);
  if (!plan) return null;
  const exam = plan.status === "set" ? plan.exam : null;
  const kind = planKind(plan);
  let subtitle: string;
  if (exam?.date) {
    const c = examCountdown({ date: exam.date, startsOn: exam.startsOn }, today);
    subtitle = `${exam.name}, ${examDay(exam.date, today)}. ${c.count != null ? `${c.count} ${c.headline}` : c.headline}.`;
  } else if (exam) {
    subtitle = `${exam.name}. Day ${dayOf(exam.startsOn, today)}, no date set.`;
  } else {
    subtitle =
      kind === "exam"
        ? "Preparing for an exam? Add its date and Today will count down the days."
        : `${AIM_WORDS[kind].choice}. Name it and Today keeps it in sight.`;
  }
  return (
    <Card
      title="Working towards"
      subtitle={subtitle}
      action={
        <Button variant="soft" size="sm" aria-haspopup="dialog" onClick={() => setEditing(true)}>
          {exam ? "Change" : "Add"}
        </Button>
      }
    >
      <ExamModal open={editing} plan={plan} today={today} canSwitch onClose={() => setEditing(false)} />
    </Card>
  );
}
