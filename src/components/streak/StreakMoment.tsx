"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { actionMs, Buddy, type BuddyAction } from "@/components/buddy/Buddy";
import { Confetti } from "@/components/buddy/Confetti";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { playClap, playCrack, playHello, playIgnite, playPlant, playPop, playRain, playShiver, playTrophy, playUmbrella, playVoice } from "@/lib/buddy-sounds";
import { useReducedMotion } from "@/components/buddy/useReducedMotion";
import { cx } from "@/lib/cx";
import { formatMinutes } from "@/lib/format";
import type { Closer } from "@/lib/study-loop/closer";
import { examDay } from "@/lib/study-loop/exam";
import { dayMinutes, FREEZE_RUN, justFrozen, justGranted, MAX_FREEZES, type Streak } from "@/lib/study-loop/streak";
import { goalChoices, goalDay } from "@/lib/study-loop/streak-goal";
import { firstName, gainedBadge, GOAL_PICK_LINES, goalReachedLine, type MomentKind } from "@/lib/study-loop/streak-moments";
import { CloserStage } from "./CloserStage";
import { CountUp } from "./CountUp";
import { GainedStage } from "./GainedStage";
import { GoalChoices, GoalTrack, GoalWhen } from "./GoalChoices";
import { MomentFrame } from "./MomentFrame";
import { BigFlame, FreezeSlots, StreakWeek, type FlameState } from "./StreakParts";
import { useScript, type Beat as SceneBeat } from "./useScript";

/**
 * One pop-up can go through several: a day gained, the step it took them closer to their exam or goal ("closer"), the
 * freeze it earned ("earned"), the streak goal it reached ("reached"), the next one to pick ("pick") and the promise to
 * keep it ("set").
 */
export type Scene = Exclude<MomentKind, "goal"> | "closer" | "earned" | "reached" | "pick" | "set";

/** What Buddy and the flame do, beat by beat. */
interface Beat extends SceneBeat {
  flame?: FlameState;
  rain?: boolean;
}

/** A high five: the hands meet, and Buddy has this long to be happy about it. */
const FIVE_MS = 1300;
/** Buddy is up the step (CloserStage), and the totals follow. */
const FACTS_MS = 2100;

function script(scene: Scene, goal: number): Beat[] {
  if (scene === "frozen")
    return [
      { at: 0, mood: "idle", action: "worry", flame: "iced", say: "Brrr! The flame\u2026", voice: "sad", sound: playShiver },
      { at: 1700, mood: "idle", action: "startle", flame: "cracking", sound: playCrack },
      { at: 2700, mood: "cheer", flame: "freed", say: "Phew! It\u2019s still burning!", voice: "cheer", sound: playIgnite },
      { at: 5000, mood: "happy", action: "giggle", flame: "freed" },
    ];
  if (scene === "granted")
    return [
      { at: 0, mood: "idle", action: "worry", flame: "low", rain: true, say: "Oh no, not the rain!", voice: "sad", sound: playRain },
      { at: 1900, mood: "idle", action: "umbrella", flame: "low", rain: true, sound: playUmbrella },
      { at: 2700, mood: "idle", action: "umbrella", flame: "lit", rain: true, say: "Your hard work won\u2019t wash away!", voice: "cheer", sound: playIgnite },
      { at: 5600, mood: "love", flame: "lit", say: "Now let\u2019s go all the way today!", voice: "love" },
      { at: 8200, mood: "happy", action: "nod", flame: "lit" },
    ];
  if (scene === "reached")
    return [
      { at: 0, mood: "curious", say: "Hold on. Is that\u2026", voice: "curious" },
      { at: 1100, mood: "idle", action: "hoist", sound: playTrophy },
      { at: 1900, mood: "idle", action: "hoist", say: goalReachedLine(goal), voice: "celebrate", confetti: true },
    ];
  if (scene === "set")
    return [
      { at: 0, mood: "idle", action: "plant", say: "I\u2019m writing that on my flag!", voice: "cheer", sound: playPlant },
      { at: 900, mood: "idle", action: "plant", confetti: true },
    ];
  if (scene === "pick") return [{ at: 0, mood: "curious", say: "How far shall we take it?", voice: "curious" }];
  return [
    { at: 0, mood: "idle", action: "look", say: "Ooh, what\u2019s this?", voice: "curious" },
    { at: 1100, mood: "love", say: "A freeze! I\u2019ll keep it cold.", voice: "love", sound: playHello },
    { at: 3600, mood: "happy", action: "dance" },
  ];
}

const dayWord = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
/** The next freeze, once it is near. */
const freezeNext = ({ freezes, freezeProgress }: Streak) => {
  const left = FREEZE_RUN - freezeProgress;
  return freezes >= MAX_FREEZES || left > 2 ? "" : ` ${left} more ${left === 1 ? "day earns" : "days earn"} a streak freeze.`;
};
const freezeWord = (n: number) => `${n} ${n === 1 ? "freeze" : "freezes"}`;

/** What he does about each choice, nearest first, while they are still choosing. */
const PICK_ACTS: BuddyAction[] = ["nod", "hop", "flap", "startle"];

export interface Moment {
  kind: MomentKind;
  streak: Streak;
  /** A goal was just reached: the trophy comes before the next one is picked. */
  reached: boolean;
  /** Ends with picking a goal. */
  asks: boolean;
  /** Shown while the focus timer or the room's is still running. */
  live?: boolean;
}

/** The day's snapshot follows in the same pop-up, so the last button leads on. */
interface Extras {
  more?: boolean;
  /** What a day gained brought them closer to, if anything. */
  closer: Closer | null;
  /** The student's name. */
  name: string | null;
}

/**
 * Buddy's pop-up for the streak: a day gained, a freeze earned with it, a day granted, a freeze that covered a missed day, and the
 * streak goal. The words and the button are there from the start, so nobody has to wait for the scene to finish.
 */
export function StreakMoment({ kind, streak, reached, asks, live = false, more = false, closer, name, onScene, onGoal, onClose }: Moment & Extras & {
  onScene: (scene: Scene) => void;
  /** Saves the goal. False when it didn't work. */
  onGoal: (days: number) => Promise<boolean>;
  onClose: () => void;
}) {
  const goalFirst = reached ? "reached" : "pick";
  const [scene, setScene] = useState<Scene>(kind === "goal" ? goalFirst : kind);
  const [options] = useState(() => goalChoices(streak.streak));
  const [picked, setPicked] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const today = streak.days.at(-1);
  const gainedDay = kind === "granted" ? justGranted(streak.days) : streak.todayDone ? today : streak.days.at(-2);

  const reduce = useReducedMotion();
  const [fived, setFived] = useState(false);
  const day = scene === "gained" || scene === "closer" || scene === "granted";
  const next = () => {
    if (scene === "gained" && closer) return setScene("closer");
    if (day && gainedDay?.freezeEarned) return setScene("earned");
    if ((day || scene === "earned") && asks) return setScene(goalFirst);
    if (scene === "reached") return setScene("pick");
    onClose();
  };
  // The button on "closer" is a high five: his hand is up, theirs comes in, and then it goes on.
  const five = () => {
    if (reduce) return next();
    setFived(true);
  };
  const onward = useEffectEvent(next);
  useEffect(() => {
    if (!fived) return;
    const clap = window.setTimeout(playClap, 270);
    const on = window.setTimeout(() => onward(), FIVE_MS);
    return () => {
      window.clearTimeout(clap);
      window.clearTimeout(on);
    };
  }, [fived]);
  const commit = async () => {
    if (!picked || saving) return;
    setSaving(true);
    setFailed(false);
    const ok = await onGoal(picked);
    setSaving(false);
    if (ok) setScene("set");
    else setFailed(true);
  };
  const shown = useEffectEvent(() => onScene(scene));
  useEffect(() => shown(), [scene]);

  useEffect(() => {
    root.current?.querySelector<HTMLElement>("input:checked, [data-primary]:not(:disabled), input")?.focus({ preventScroll: true });
  }, [scene]);

  const missed = justFrozen(streak.days);
  const need = formatMinutes(dayMinutes(streak));
  const follows = streak.mode === "goal";
  const minutes = formatMinutes(gainedDay?.minutes ?? dayMinutes(streak));
  const first = firstName(name);
  const badge = gainedBadge(streak);
  const words = {
    gained: {
      title: `${streak.streak} day streak!`,
      text: `You did it${first ? `, ${first}` : ""}. ${minutes} studied.${freezeNext(streak)}`,
    },
    closer: { title: closer?.title ?? "", text: closer?.text ?? "" },
    granted: {
      title: `Buddy kept your ${streak.streak} day streak`,
      text: `You came so close to your daily goal ${gainedDay?.day === streak.days.at(-2)?.day ? "yesterday" : "last time"}. All that hard work shouldn\u2019t wash away, so I\u2019m granting you the day. Please don\u2019t count on me next time: showing up fully every day is what gets you there. Have a great day!`,
    },
    earned: {
      title: "You earned a streak freeze",
      text: `${FREEZE_RUN} study days in a row. If you miss a day, it keeps your streak safe.${streak.freezes >= MAX_FREEZES ? " That\u2019s all three!" : ""}`,
    },
    frozen: {
      title: `A freeze saved your ${streak.streak} day streak`,
      text: `You missed ${missed > 1 ? dayWord(missed) : "yesterday"}, so ${missed > 1 ? `${freezeWord(missed)} covered them` : "a freeze covered it"}. ${streak.freezes ? `${freezeWord(streak.freezes)} left.` : streak.todayDone ? "None left for now." : "None left, so today counts."}`,
    },
    reached: {
      title: `You reached your ${streak.goal?.days} day goal!`,
      text: `${(streak.goalsReached ?? 1) > 1 ? `That\u2019s ${streak.goalsReached} streak goals reached.` : "Your first streak goal, done."} Ready for the next one?`,
    },
    pick: {
      title: streak.goal ? "Pick your next streak goal" : "Pick a streak goal",
      text: streak.streak ? `You\u2019re on ${dayWord(streak.streak)}. How far do you want to go?` : `How many days in a row do you want to reach? ${follows ? "A day counts when you study as long as your daily goal." : `${need} of study a day counts.`}`,
    },
    set: {
      title: `${picked} days. It\u2019s a deal!`,
      text: `${dayWord((picked ?? 0) - streak.streak)} to go. ${follows ? "Reach your daily goal" : `Study ${need}`} every day and you\u2019re there on ${examDay(goalDay(picked ?? 0, streak), streak.today)}.`,
    },
  }[scene];
  const goalNow = streak.goal && (reached || !streak.goal.reachedOn) ? streak.goal.days : null;

  // Escape passes one scene by, so a goal reached is still followed by the next one to pick.
  return (
    <MomentFrame ref={root} className={`is-${scene}`} title="streak-moment-title" text="streak-moment-text" onEscape={next}>
      {scene === "gained" ? (
        <GainedStage streak={streak} name={first} />
      ) : scene === "closer" && closer ? (
        <CloserStage closer={closer} days={streak.todayDone ? streak.days : streak.days.slice(0, -1)} fived={fived} />
      ) : (
        <Stage key={scene} scene={scene} streak={streak} picked={picked} options={options} />
      )}
      {scene === "gained" && badge && (
        <span className="sd-badge">
          <Icon name="trophy" size={14} />
          {badge}
        </span>
      )}
      <h2 id="streak-moment-title">{words.title}</h2>
      <p id="streak-moment-text">{words.text}</p>
      {(scene === "gained" || scene === "granted") && <StreakWeek streak={streak} />}
      {(scene === "set" || (scene === "gained" && closer?.kind !== "streak")) && (scene === "set" ? picked : goalNow) && <GoalTrack streak={streak.streak} goal={(scene === "set" ? picked : goalNow)!} />}
      {scene === "closer" && closer?.minutes != null && closer.days != null && <Facts closer={closer} />}
      {scene === "frozen" && (
        <>
          <StreakWeek streak={streak} />
          <FreezeSlots held={streak.freezes} />
        </>
      )}
      {scene === "earned" && <FreezeSlots held={streak.freezes} />}
      {scene === "pick" ? (
        <>
          <GoalChoices options={options} value={picked} onPick={setPicked} />
          <GoalWhen goal={picked} streak={streak} />
          {failed && (
            <p role="alert" className="sg-error">
              That didn&rsquo;t save. Check your connection and try again.
            </p>
          )}
          <Button data-primary fullWidth className={cx("sk-go", picked !== undefined && "sb-next")} disabled={!picked || saving} onClick={() => void commit()}>
            {saving ? "Saving\u2026" : picked ? `Commit to ${picked} days` : "Pick one to go on"}
          </Button>
          <button type="button" className="sk-later" onClick={onClose}>
            Not now
          </button>
        </>
      ) : scene === "frozen" && !streak.todayDone && !more ? (
        <>
          <Button
            data-primary
            fullWidth
            className="sk-go sb-next"
            onClick={() => {
              onClose();
              router.push("/today");
            }}
          >
            Study {need} today
          </Button>
          <button type="button" className="sk-later" onClick={onClose}>
            Got it
          </button>
        </>
      ) : (
        <Button data-primary fullWidth className="sk-go sb-next" onClick={scene === "closer" ? five : next} aria-disabled={(scene === "closer" && fived) || undefined}>
          {scene === "closer" ? "High five!" : scene === "reached" ? "Pick my next goal" : more || (day && (closer || gainedDay?.freezeEarned || asks)) ? "Continue" : scene === "set" ? "Let\u2019s go" : scene === "gained" ? "Keep it going" : scene === "granted" ? "I\u2019ll be there, Buddy" : "Thanks, Buddy"}
        </Button>
      )}
      {live && <p className="sd-live">Your timer is still running.</p>}
    </MomentFrame>
  );
}

/** Everything that went into it, with today's share landing on top. */
function Facts({ closer }: { closer: Closer }) {
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setLanded(true), FACTS_MS);
    return () => window.clearTimeout(t);
  }, []);
  const { gained } = closer;
  const [minutes, days] = [closer.minutes ?? 0, closer.days ?? 0];
  return (
    <dl className="sd-facts">
      <div>
        <dt>Studied so far</dt>
        <dd>
          <CountUp from={Math.max(0, minutes - gained)} to={minutes} run={landed} format={formatMinutes} />
          {minutes > gained && <em>+{gained}</em>}
        </dd>
      </div>
      <div>
        <dt>Study days</dt>
        <dd>
          <CountUp from={Math.max(0, days - 1)} to={days} run={landed} ms={400} />
          {days > 1 && <em>+1</em>}
        </dd>
      </div>
    </dl>
  );
}

function Stage({ scene, streak, picked, options }: { scene: Scene; streak: Streak; picked: number | undefined; options: number[] }) {
  const { at, beat, said } = useScript(() => script(scene, streak.goal?.days ?? 0));

  // While they choose a goal, he has something to say about each one.
  const choice = scene === "pick" && picked !== undefined ? options.indexOf(picked) : -1;
  const [acted, setActed] = useState(-1);
  const react = useEffectEvent(() => {
    playPop();
    playVoice(GOAL_PICK_LINES[choice], "happy", 0.15);
  });
  useEffect(() => {
    if (choice < 0) return;
    react();
    const t = window.setTimeout(() => setActed(choice), actionMs(PICK_ACTS[choice]));
    return () => window.clearTimeout(t);
  }, [choice]);
  const chosen = choice >= 0;
  const mood = chosen ? "happy" : beat.mood;
  const action = chosen ? (acted === choice ? undefined : PICK_ACTS[choice]) : beat.action;
  const say = chosen ? GOAL_PICK_LINES[choice] : said;

  const flame: FlameState = beat.flame ?? "lit";
  const alone = scene === "reached" || scene === "set";
  return (
    <div className={cx("sk-stage", (scene === "pick" || scene === "set" || flame === "freed" || (flame === "lit" && (scene !== "reached" || at > 0) && !beat.rain)) && "is-warm")}>
      {scene === "reached" && <span className="sk-rays" aria-hidden="true" />}
      {(scene === "frozen" || scene === "earned") && (
        <span className="sk-snow" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-((i * 0.83) % 5)}s`, scale: `${0.6 + (i % 3) * 0.3}` }} />
          ))}
        </span>
      )}
      {scene === "granted" && (
        <span className={cx("sk-rain", !beat.rain && "is-over", at > 0 && "is-kept")} aria-hidden="true">
          {Array.from({ length: 26 }, (_, i) => (
            // The ones over the flame stop at the umbrella.
            <i key={i} className={(i * 37) % 100 > 46 && (i * 37) % 100 < 88 ? "is-over-flame" : undefined} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-(((i * i * 7 + i * 3) % 23) / 29)}s` }} />
          ))}
        </span>
      )}
      {beat.confetti && <Confetti />}
      <p key={say} className="sk-bubble" aria-live="polite">
        {say}
      </p>
      <div className={cx("sk-pair", alone && "is-alone")}>
        <Buddy
          size={132}
          mood={mood}
          action={action}
          flag={scene === "set" ? String(picked) : undefined}
          look={action || scene === "earned" || scene === "reached" ? undefined : [2.4, 0.4]}
          className={scene === "frozen" && at === 0 ? "sk-cold" : undefined}
        />
        {scene === "earned" ? (
          <span className={cx("sk-gift", at > 0 && "is-caught")} aria-hidden="true">
            <Icon name="snowflake" size={44} />
          </span>
        ) : scene === "pick" ? (
          <span className="sk-prize" aria-hidden="true">
            {/* The longer the goal, the bigger the flame. */}
            <BigFlame key={picked ?? 0} state={chosen ? "lit" : "out"} size={68 + Math.max(0, choice) * 12} />
            <b key={`n${picked ?? 0}`}>{picked ?? "?"}</b>
          </span>
        ) : (
          !alone && (
            <span className="sk-prize" aria-hidden="true">
              <BigFlame key={flame === "out" ? "out" : "in"} state={flame} size={104} />
              <b>{streak.streak}</b>
            </span>
          )
        )}
      </div>
    </div>
  );
}
