"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { Button, Icon } from "@/components/ui";
import {
  cleanSubjects,
  dateProblem,
  NAME_MAX,
  padNotes,
  SUBJECT_MAX,
  SUBJECTS_MAX,
  TARGET_MAX,
  type AimKind,
  type OnboardingAnswers,
} from "@/lib/onboarding/plan";
import { finishOnboarding, skipOnboarding } from "@/lib/onboarding/server/actions";
import { daysBetween } from "@/lib/study-loop/dates";
import { offerTour } from "@/lib/tour/state";
import { BuddyNotes, type KeyedCue } from "./BuddyNotes";
import { AIM_CUES, dateCue, ERASER, GOAL_CUES, NOW_CUES, NUDGES, OPENERS, subjectCue, type Cue, type StepId } from "./lines";
import { Ready } from "./Ready";
import { AimStep, GoalStep, NowStep, SubjectsStep, TargetStep } from "./steps";

const STEPS: StepId[] = ["name", "aim", "target", "subjects", "now", "goal", "ready"];
const QUESTIONS = STEPS.length - 1;
/** After this long without a key or click, Buddy offers a word of help, once per step. */
const NUDGE_MS = 20_000;
const TYPING_PAUSE_MS = 800;

/** The first run: one question at a time on the right, Buddy writing the answers down on the left. */
export function WelcomeFlow({ name: signUpName, today, replay }: { name: string; today: string; replay: boolean }) {
  const router = useRouter();
  const [at, setAt] = useState(0);
  const [back, setBack] = useState(false);
  const [answers, setAnswers] = useState<Partial<OnboardingAnswers>>({ name: signUpName });
  const [subjectDraft, setSubjectDraft] = useState("");
  const [cue, setCue] = useState<KeyedCue>({ ...OPENERS.name(""), key: 0 });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const formRef = useRef<HTMLFormElement>(null);

  const step = STEPS[at];
  const name = answers.name?.trim() ?? "";
  const first = name.split(/\s+/)[0] ?? "";
  const subjects = answers.subjects ?? [];

  /** The latest thing they did wins, so a comment still waiting on a typing pause is dropped. */
  const react = (c: Cue) => {
    clearTimeout(typing.current);
    setCue((old) => ({ ...c, key: old.key + 1 }));
  };
  const patch = (p: Partial<OnboardingAnswers>) => {
    setError(null);
    setAnswers((a) => ({ ...a, ...p }));
  };
  /** Buddy waits for a pause in the typing before he comments on it. */
  const typed = (value: string, done: (v: string) => Cue) => {
    clearTimeout(typing.current);
    typing.current = setTimeout(() => react(value.trim() ? done(value.trim()) : ERASER), TYPING_PAUSE_MS);
  };
  useEffect(() => () => clearTimeout(typing.current), []);

  const nudge = useEffectEvent(() => react({ say: NUDGES[step], action: "look" }));
  useEffect(() => {
    let t = setTimeout(nudge, NUDGE_MS);
    const again = () => {
      clearTimeout(t);
      t = setTimeout(nudge, NUDGE_MS);
    };
    window.addEventListener("keydown", again);
    window.addEventListener("pointerdown", again);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", again);
      window.removeEventListener("pointerdown", again);
    };
  }, [at]);

  // Each step starts at its question, or in its box where a keyboard won't cover the screen.
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    window.scrollTo({ top: 0 });
    const box = window.matchMedia("(pointer: fine)").matches ? form.querySelector<HTMLInputElement>("input[data-first]") : null;
    (box ?? form.querySelector<HTMLElement>("h1"))?.focus({ preventScroll: true });
  }, [at]);

  const go = (to: number, cueNow?: Cue) => {
    setError(null);
    setBack(to < at);
    setAt(to);
    react(cueNow ?? OPENERS[STEPS[to]](first));
  };

  const addSubjects = (raw: string[]): string[] => {
    const next = cleanSubjects([...subjects, ...raw]);
    if (next.length > subjects.length) {
      patch({ subjects: next });
      react(subjectCue(next[next.length - 1], next.length));
    }
    return next;
  };

  const problem = (): string | null => {
    if (step === "name" && !name) return "Tell Buddy what to call you.";
    if (step === "aim" && !answers.aim) return "Pick the one that fits best.";
    if (step === "target") return dateProblem(answers.by ?? null, today);
    if (step === "now" && answers.nowMinutes === undefined) return "Pick the closest one.";
    if (step === "goal" && !answers.goalMinutes) return "Pick a goal to aim for.";
    return null;
  };

  /** To Today, where Buddy offers the tour. */
  const leave = () => {
    offerTour();
    router.replace("/today");
    router.refresh();
  };

  const finish = async () => {
    setBusy(true);
    setError(null);
    react({ say: "Opening your desk. Let\u2019s go!", mood: "celebrate" });
    const res = replay
      ? { ok: true as const }
      : await finishOnboarding({
          name,
          aim: answers.aim ?? "other",
          target: answers.target ?? "",
          by: answers.by ?? null,
          subjects,
          nowMinutes: answers.nowMinutes ?? 0,
          goalMinutes: answers.goalMinutes ?? 60,
        }).catch(() => ({ ok: false as const, error: "That didn\u2019t save. Check your connection and try again." }));
    if (res.ok) return leave();
    setBusy(false);
    setError(res.error);
    react({ say: "Hmm, my pencil slipped. Try that again?", mood: "curious" });
  };

  const skip = async () => {
    setBusy(true);
    const res = replay
      ? { ok: true as const }
      : await skipOnboarding().catch(() => ({ ok: false as const, error: "That didn\u2019t work. Check your connection and try again." }));
    if (res.ok) return leave();
    setBusy(false);
    setError(res.error);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (step === "ready") return void finish();
    const wrong = problem();
    if (wrong) {
      setError(wrong);
      react({ say: "Almost! I just need this one.", mood: "curious" });
      return;
    }
    if (step === "subjects" && subjectDraft.trim()) {
      addSubjects([subjectDraft]);
      setSubjectDraft("");
    }
    go(at + 1);
  };

  const pickAim = (aim: AimKind) => {
    // The words for one aim rarely fit another, so changing it clears them.
    patch(aim === answers.aim ? { aim } : { aim, target: "", by: null });
    react(AIM_CUES[aim]);
  };

  const nothingYet = (step === "target" && !answers.target?.trim() && !answers.by) || (step === "subjects" && !subjects.length && !subjectDraft.trim());

  return (
    <>
      <header className="ob-top">
        <span className="sb-brand">
          <Image src="/brand/studybuddy-icon.png" alt="" width={32} height={32} priority />
          StudyBuddy
        </span>
        {step !== "ready" && (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => void skip()}>
            Skip for now
          </Button>
        )}
      </header>

      <section className="ob-left" aria-label="Buddy">
        <BuddyNotes notes={padNotes(answers, today)} cue={cue} onPet={(say) => react({ say, mood: "love" })} />
      </section>

      <main id="main" className="ob-right">
        <div
          className="ob-progress"
          role="progressbar"
          aria-label="Getting started"
          aria-valuemin={0}
          aria-valuemax={QUESTIONS}
          aria-valuenow={at}
          aria-valuetext={step === "ready" ? "All done" : `Question ${at + 1} of ${QUESTIONS}`}
        >
          {STEPS.slice(0, QUESTIONS).map((s, i) => (
            <span key={s} className={i < at ? "is-done" : i === at ? "is-now" : undefined} />
          ))}
        </div>

        <form ref={formRef} key={step} className={back ? "ob-step is-back" : "ob-step"} onSubmit={submit} noValidate>
          {step === "name" && (
            <>
              <h1 className="ob-title" tabIndex={-1}>
                What should Buddy call you?
              </h1>
              <p className="ob-lead">Six quick questions, then your plan is ready.</p>
              <input
                className="sb-input ob-input"
                data-first
                aria-label="Your name"
                value={answers.name ?? ""}
                maxLength={NAME_MAX}
                autoComplete="given-name"
                placeholder="Your name"
                onChange={(e) => {
                  patch({ name: e.target.value });
                  typed(e.target.value, (v) => ({ say: `${v.split(/\s+/)[0]}! That looks great on paper.`, mood: "happy" }));
                }}
              />
            </>
          )}
          {step === "aim" && <AimStep value={answers.aim} onPick={pickAim} />}
          {step === "target" && (
            <TargetStep
              aim={answers.aim ?? "other"}
              target={answers.target ?? ""}
              by={answers.by ?? ""}
              today={today}
              max={TARGET_MAX}
              onTarget={(target) => {
                patch({ target });
                typed(target, (v) => ({ say: `\u201c${v.length > 30 ? `${v.slice(0, 29).trimEnd()}\u2026` : v}\u201d. I believe it already.`, mood: "love" }));
              }}
              onBy={(by) => {
                patch({ by: by || null });
                if (by && !dateProblem(by, today)) react(dateCue(daysBetween(today, by)));
              }}
            />
          )}
          {step === "subjects" && (
            <SubjectsStep
              aim={answers.aim ?? "other"}
              subjects={subjects}
              draft={subjectDraft}
              full={subjects.length >= SUBJECTS_MAX}
              max={SUBJECT_MAX}
              onDraft={setSubjectDraft}
              onAdd={(s) => addSubjects([s])}
              onRemove={(s) => {
                patch({ subjects: subjects.filter((x) => x !== s) });
                react({ say: `Rubbed out ${s}. Good to be picky.`, action: "nod" });
              }}
            />
          )}
          {step === "now" && (
            <NowStep
              value={answers.nowMinutes}
              onPick={(nowMinutes) => {
                patch({ nowMinutes });
                react(NOW_CUES[nowMinutes]);
              }}
            />
          )}
          {step === "goal" && (
            <GoalStep
              now={answers.nowMinutes ?? 0}
              value={answers.goalMinutes}
              onPick={(goalMinutes) => {
                patch({ goalMinutes });
                react(GOAL_CUES[goalMinutes]);
              }}
            />
          )}
          {step === "ready" && <Ready answers={answers} today={today} first={first} />}

          {error && (
            <p role="alert" className="ob-error">
              <Icon name="alert" size={16} />
              {error}
            </p>
          )}
          <div className="ob-actions">
            <Button type="submit" className="ob-next" disabled={busy}>
              {step === "ready" ? (busy ? "Opening your desk\u2026" : "Start day one") : nothingYet ? "Skip this one" : "Continue"}
            </Button>
            {at > 0 && (
              <Button variant="ghost" disabled={busy} onClick={() => go(at - 1, { say: "Flipping back a page.", action: "read" })}>
                Back
              </Button>
            )}
          </div>
        </form>
      </main>
    </>
  );
}
