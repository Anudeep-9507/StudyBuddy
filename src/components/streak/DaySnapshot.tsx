"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Buddy, SNAP_MS, type BuddyAction, type BuddyMood } from "@/components/buddy/Buddy";
import { Confetti } from "@/components/buddy/Confetti";
import { useAimWords } from "@/components/shell/useAimWords";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { playCape, playFinish, playHello, playPaper, playPencil, playShutter, playVoice, type VoiceMood } from "@/lib/buddy-sounds";
import { cx } from "@/lib/cx";
import { formatMinutes } from "@/lib/format";
import { cardOfDay } from "@/lib/share/card";
import { openShare } from "@/lib/share/store";
import { addDays, shortTime } from "@/lib/study-loop/dates";
import { dayLine, dayName, dayStarted, goalMet, photoDate, wentOver, type GoalDay, type GoalDays, type LeftSlot } from "@/lib/study-loop/goal-day";
import { planDay } from "@/lib/study-loop/plan-request";
import { bringToToday } from "@/lib/study-loop/server/plan-actions";
import { MomentFrame } from "./MomentFrame";
import { useBeat } from "./useBeat";
import "./day-snapshot.css";

interface Beat {
  at: number;
  mood: BuddyMood;
  action?: BuddyAction;
  say?: string;
  voice?: VoiceMood;
  sound?: () => void;
  /** The photo is out. */
  photo?: boolean;
  confetti?: boolean;
}

function script(d: GoalDay): Beat[] {
  const photo: Beat[] = [
    { at: 0, mood: "idle", action: "snap", say: "Hold still\u2026", voice: "curious" },
    { at: SNAP_MS, mood: "idle", action: "snap", photo: true, sound: playShutter },
  ];
  if (wentOver(d))
    return [
      ...photo,
      { at: SNAP_MS + 900, mood: "happy", action: "cape", photo: true, say: dayLine(d), voice: "celebrate", sound: playCape, confetti: true },
      // A day like this ends with a rest, not with a push for more.
      { at: SNAP_MS + 5600, mood: "happy", action: "cape", photo: true, say: "Now rest. You earned it.", voice: "love", confetti: true },
    ];
  if (goalMet(d))
    return [
      ...photo,
      { at: SNAP_MS + 900, mood: "celebrate", photo: true, say: dayLine(d), voice: "celebrate", sound: playFinish, confetti: true },
      { at: SNAP_MS + 3600, mood: "happy", action: "dance", photo: true },
    ];
  return [
    { at: 0, mood: "idle", action: "jot", photo: true, say: "Let me check my notes\u2026", voice: "idle", sound: playPaper },
    { at: 3600, mood: "idle", action: "jot", photo: true, say: dayLine(d), voice: "happy" },
  ];
}

/** Rows a list shows before "+2 more". */
const ROWS = 3;

/**
 * Buddy's snapshot of one day's goal: what went into it, what was left, and one thing to do about it. With a camera and
 * confetti when the goal was reached (and a cape when the day went well past it), with his notepad and nothing to cheer when it wasn't. The words and buttons are
 * there from the start.
 */
export function DaySnapshot({ days, day, follows, sample, onClose }: {
  days: GoalDays;
  /** The one it is about: today, or an earlier day. */
  day: GoalDay;
  /** It comes after a streak moment, in the same place. */
  follows: boolean;
  /** Made-up days: nothing is saved. */
  sample: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const w = useAimWords();
  const root = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [added, setAdded] = useState<{ slots: LeftSlot[]; noRoom: number } | null>(null);
  useEffect(() => {
    root.current?.querySelector<HTMLElement>("[data-primary]")?.focus({ preventScroll: true });
  }, [added]);

  const met = goalMet(day);
  const over = wentOver(day);
  const today = days.today.day;
  const isToday = day.day === today;
  const name = dayName(day.day, today);
  const gap = Math.abs(day.goalMinutes - day.doneMinutes);
  const goal = formatMinutes(day.goalMinutes);
  const title = over ? `${isToday ? "" : `${name}: `}${formatMinutes(gap)} past your goal!` : met ? `${name}\u2019s goal is done!` : day.doneMinutes ? `${name} you did ${formatMinutes(day.doneMinutes)}` : isToday ? "No focus yet today" : `No focus time ${name === "Yesterday" ? "yesterday" : `on ${name}`}`;
  const text = over
    ? `${formatMinutes(day.doneMinutes)} of focus on a ${goal} goal.`
    : met
      ? `${formatMinutes(day.doneMinutes)} of focus${gap ? `, ${formatMinutes(gap)} more than your goal` : ", right on your goal"}.`
      : day.doneMinutes
        ? `${formatMinutes(gap)} short of your ${goal} goal.`
        : `Your goal was ${goal}.`;

  // What to do about it: go on with today, plan tomorrow, or bring what was left into today.
  const leftOver = !isToday && !added ? day.left : [];
  const ahead = isToday ? days.today.left : [];
  const next = isToday ? { label: "Tomorrow", slots: days.tomorrow, day: addDays(today, 1) } : { label: "Today", slots: added ? [...days.today.left, ...added.slots].sort(byStart) : days.today.left, day: today };
  const go = () => {
    onClose();
    router.push("/today");
  };
  const plan = () => {
    onClose();
    if (sample) return;
    planDay(next.day);
    router.push("/today");
  };
  const bring = async () => {
    if (saving) return;
    setSaving(true);
    setFailed(null);
    const res = sample
      ? { ok: true as const, added: leftOver, noRoom: 0 }
      : await bringToToday(leftOver.map((s) => s.id)).catch(() => ({ ok: false as const, error: "That didn\u2019t save. Check your connection and try again." }));
    setSaving(false);
    if (!res.ok) return setFailed(res.error);
    playHello();
    setAdded({ slots: res.added, noRoom: res.noRoom });
  };

  return (
    <MomentFrame ref={root} className={cx("is-day", met && "is-met", follows && "is-following")} title="day-snapshot-title" text="day-snapshot-text" onEscape={onClose}>
      <Stage day={day} />
      <h2 id="day-snapshot-title">{title}</h2>
      <p id="day-snapshot-text">{text}</p>

      <div className="ds-facts">
        {day.subjects.length > 0 && !added && (
          <section>
            <h3>
              {isToday ? "What you did" : "What you got done"}
              {day.slots > 0 && (
                <span>
                  {day.slotsDone} of {day.slots} {day.slots === 1 ? "slot" : "slots"}
                </span>
              )}
            </h3>
            <Subjects day={day} />
          </section>
        )}
        {leftOver.length > 0 && (
          <section>
            <h3>Didn&rsquo;t get to</h3>
            <Slots slots={leftOver} />
          </section>
        )}
        {ahead.length > 0 && (
          <section>
            <h3>Still on today</h3>
            <Slots slots={ahead} times />
          </section>
        )}
        {!leftOver.length && !ahead.length && (
          <section>
            <h3>{added ? "Now on today" : next.label}</h3>
            {next.slots.length ? <Slots slots={next.slots} times /> : <p className="ds-none">Nothing planned yet.</p>}
            {!!added?.noRoom && <p className="ds-none">{added.noRoom === 1 ? "One slot didn\u2019t fit" : `${added.noRoom} slots didn\u2019t fit`} before midnight.</p>}
          </section>
        )}
        {days.revisionsDue > 0 && !leftOver.length && (
          <Link href="/revision" className="ds-link" onClick={onClose}>
            <Icon name="repeat" size={16} />
            {days.revisionsDue} {days.revisionsDue === 1 ? w.review.one : w.review.many} due today
            <Icon name="chevron" size={16} />
          </Link>
        )}
      </div>

      {failed && (
        <p role="alert" className="sg-error">
          {failed}
        </p>
      )}
      {leftOver.length > 0 ? (
        <>
          <Button data-primary fullWidth className="sk-go sb-next" disabled={saving} onClick={() => void bring()}>
            {saving ? "Adding\u2026" : `Add ${leftOver.length === 1 ? "it" : leftOver.length === 2 ? "both" : `all ${leftOver.length}`} to today`}
          </Button>
          <button type="button" className="sk-later" onClick={onClose}>
            Leave {leftOver.length === 1 ? "it" : "them"}
          </button>
        </>
      ) : !ahead.length && !next.slots.length ? (
        <>
          <Button data-primary fullWidth className="sk-go sb-next" onClick={plan}>
            Plan {next.label.toLowerCase()}
          </Button>
          <button type="button" className="sk-later" onClick={onClose}>
            Later
          </button>
        </>
      ) : (
        <Button data-primary fullWidth className="sk-go sb-next" onClick={isToday ? onClose : go}>
          {isToday ? "Thanks, Buddy" : "Start today"}
        </Button>
      )}
      {met && !leftOver.length && (
        <button
          type="button"
          className="sk-later ds-share"
          onClick={() => {
            onClose();
            openShare({ kind: "stats", card: cardOfDay(day) });
          }}
        >
          <Icon name="share" size={16} />
          Share this day
        </button>
      )}
      {/* The goal is still open to change: a day keeps it only once it has begun. */}
      {!isToday && !dayStarted(days.today) && (
        <p className="ds-goal">
          Today&rsquo;s goal is {formatMinutes(days.today.goalMinutes)}.{" "}
          <Link href="/settings#goal" onClick={onClose}>
            Change
          </Link>
        </p>
      )}
    </MomentFrame>
  );
}

const byStart = (a: LeftSlot, b: LeftSlot) => (a.startTime ?? "99").localeCompare(b.startTime ?? "99");

function Subjects({ day }: { day: GoalDay }) {
  // One row more is no longer than "+1 more".
  const shown = day.subjects.length > ROWS + 1 ? day.subjects.slice(0, ROWS) : day.subjects;
  const rest = day.subjects.slice(shown.length);
  const most = day.subjects[0].minutes;
  return (
    <ul className="ds-rows">
      {shown.map((s, i) => (
        <li key={s.name}>
          <span className="ds-name">{s.name}</span>
          {day.subjects.length > 1 && (
            <span className="ds-bar" aria-hidden="true">
              <i style={{ width: `${(s.minutes / most) * 100}%`, animationDelay: `${0.25 + i * 0.12}s` }} />
            </span>
          )}
          <b>{formatMinutes(s.minutes)}</b>
        </li>
      ))}
      {rest.length > 0 && (
        <li className="ds-more">
          <span className="ds-name">+{rest.length} more</span>
          <b>{formatMinutes(rest.reduce((n, s) => n + s.minutes, 0))}</b>
        </li>
      )}
    </ul>
  );
}

function Slots({ slots, times = false }: { slots: readonly LeftSlot[]; times?: boolean }) {
  const shown = slots.length > ROWS + 1 ? slots.slice(0, ROWS) : slots;
  return (
    <ul className="ds-rows">
      {shown.map((s) => (
        <li key={s.id}>
          <span className="ds-name">{s.title}</span>
          <b>
            {times && s.startTime ? shortTime(s.startTime) : ""}
            {times && s.startTime && s.minutes ? " \u00b7 " : ""}
            {s.minutes ? formatMinutes(s.minutes) : ""}
          </b>
        </li>
      ))}
      {slots.length > shown.length && (
        <li className="ds-more">
          <span className="ds-name">+{slots.length - shown.length} more</span>
        </li>
      )}
    </ul>
  );
}

const RING = 2 * Math.PI * 30;

function Stage({ day }: { day: GoalDay }) {
  const [beats] = useState(() => script(day));
  const [times] = useState(() => beats.slice(1).map((b) => b.at));
  const at = useBeat(times);
  const beat = beats[at];
  const said = beats.slice(0, at + 1).findLast((b) => b.say)?.say;
  const met = goalMet(day);
  const over = wentOver(day);
  /** The second time round. */
  const lap = over ? Math.min(1, day.doneMinutes / day.goalMinutes - 1) : 0;
  const share = Math.min(1, day.goalMinutes ? day.doneMinutes / day.goalMinutes : 0);

  const cue = useEffectEvent(() => {
    beat.sound?.();
    if (beat.say) playVoice(beat.say, beat.voice, beat.sound ? 0.5 : 0.1);
    if (beat.action === "jot" && at === 0) window.setTimeout(playPencil, 700);
  });
  useEffect(() => cue(), [at]);

  return (
    <div className={cx("sk-stage", met && beat.photo && "is-warm")}>
      {met && <span className="sk-rays" aria-hidden="true" />}
      {beat.confetti && <Confetti />}
      {met && at === 1 && <span className="ds-flash" aria-hidden="true" />}
      <p key={said} className="sk-bubble" aria-live="polite">
        {said}
      </p>
      <div className="sk-pair">
        <Buddy size={124} mood={beat.mood} action={beat.action} />
        <span className={cx("ds-photo", beat.photo && "is-out")} aria-hidden="true">
          <span className="ds-picture">
            <svg viewBox="0 0 72 72">
              <circle cx="36" cy="36" r="30" className="ds-ring-track" />
              {share > 0 && <circle cx="36" cy="36" r="30" className="ds-ring" strokeDasharray={RING} strokeDashoffset={RING * (1 - share)} />}
              {over && <circle cx="36" cy="36" r="30" className="ds-ring is-lap" strokeDasharray={RING} strokeDashoffset={RING * (1 - lap)} />}
            </svg>
            {over ? (
              <svg className="ds-star" viewBox="0 0 24 24" width={38} height={38}>
                <path d="M12 2.6 l2.9 5.9 6.5 .9 -4.7 4.6 1.1 6.4 -5.8 -3 -5.8 3 1.1 -6.4 -4.7 -4.6 6.5 -.9 z" />
              </svg>
            ) : met ? (
              <Icon name="check" size={34} className="ds-check" />
            ) : (
              <b>{Math.min(99, Math.round(share * 100))}%</b>
            )}
          </span>
          {over && <span className="ds-extra">+{formatMinutes(day.doneMinutes - day.goalMinutes)}</span>}
          <small>{photoDate(day.day)}</small>
        </span>
      </div>
    </div>
  );
}
