"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Buddy, type BuddyAction, type BuddyMood } from "@/components/buddy/Buddy";
import { Confetti } from "@/components/buddy/Confetti";
import { useReducedMotion } from "@/components/buddy/useReducedMotion";
import { useAimWords } from "@/components/shell/useAimWords";
import { useViewer } from "@/components/shell/ViewerProvider";
import { useBeat } from "@/components/streak/useBeat";
import { Button, Icon } from "@/components/ui";
import { muteBuddy, playFinish, playGasp, playSob, playVoice, useBuddyMuted, type VoiceMood } from "@/lib/buddy-sounds";
import { cx } from "@/lib/cx";
import { useStreak } from "@/lib/study-loop/streak-store";
import { goodbyeWords, signName, type Together } from "./goodbye-lines";
import "@/components/streak/streak.css";
import "./goodbye.css";

/** When he bursts into tears, and when he pulls out his sign. */
const BEATS = [1300, 5600];
/** How long he is happy that they stayed before the page comes back. */
const STAYED_MS = 2600;

interface Look {
  mood: BuddyMood;
  action?: BuddyAction;
  say: string;
  voice: VoiceMood;
  sound?: () => void;
}

/**
 * The one question before an account is deleted, asked by Buddy, who takes it badly: a jolt, tears under a small rain
 * cloud, then a sign with their name on it. Both answers work from the first moment, and what is deleted is spelled out.
 */
export function Goodbye({ together, leaving, onStay, onLeave }: {
  together: Together;
  /** The account is being deleted. */
  leaving: boolean;
  onStay: () => void;
  onLeave: () => void;
}) {
  const words = goodbyeWords(useViewer().name, useAimWords(), together, useStreak()?.streak ?? null);
  const { name } = words;
  const reduce = useReducedMotion();
  const muted = useBuddyMuted();
  const beat = useBeat(BEATS);
  const [stayed, setStayed] = useState(false);
  /** The answer under the pointer: he sees it coming. */
  const [eyeing, setEyeing] = useState<"stay" | "leave" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);

  const crying: Look = { mood: "idle", action: "wail", say: words.sob, voice: "sad", sound: playSob };
  const look: Look = stayed
    ? { mood: "love", say: name ? `You stayed! Thank you, ${name}.` : "You stayed! Thank you.", voice: "love", sound: playFinish }
    : leaving
      ? { mood: "idle", action: "farewell", say: name ? `Goodbye, ${name}. I\u2019ll miss you.` : "Goodbye. I\u2019ll miss you.", voice: "sad" }
      : eyeing === "stay" && beat > 0
        ? { mood: "curious", say: "Really? You mean it?", voice: "curious" }
        : eyeing === "leave" && beat > 0
          ? { ...crying, say: "No no no, not that one!" }
          : beat === 0
            ? { mood: "idle", action: "startle", say: "Wait\u2026 what?", voice: "curious", sound: playGasp }
            : beat === 1
              ? crying
              : { mood: "idle", action: "plead", say: "One more page? Please?", voice: "sad" };
  // Without motion there are no acts: his sad face says it.
  const mood = reduce && look.action ? "sad" : look.mood;

  const speak = useEffectEvent(() => {
    look.sound?.();
    playVoice(look.say, look.voice, look.sound === playSob ? 1.7 : look.sound ? 0.6 : 0.1);
  });
  useEffect(() => speak(), [look.say]);

  const stay = () => {
    if (leaving || stayed) return;
    setStayed(true);
    // The button that had the keyboard is gone.
    card.current?.focus({ preventScroll: true });
  };
  const close = useEffectEvent(onStay);
  useEffect(() => {
    if (!stayed) return;
    const t = window.setTimeout(() => close(), STAYED_MS);
    return () => window.clearTimeout(t);
  }, [stayed]);

  // The page underneath waits, and gets the keyboard back after.
  useEffect(() => {
    const app = document.querySelector<HTMLElement>(".sb-app");
    const before = document.activeElement as HTMLElement | null;
    if (app) app.inert = true;
    root.current?.querySelector<HTMLElement>("[data-primary]")?.focus({ preventScroll: true });
    return () => {
      if (app) app.inert = false;
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape" && !leaving) return onStay();
    if (e.key !== "Tab") return;
    const buttons = Array.from(root.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? []);
    const i = buttons.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    buttons[(i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const raining = !stayed && (beat > 0 || leaving);
  return createPortal(
    <div ref={root} className={cx("sk gb", stayed && "is-staying")} onClick={stayed ? onStay : undefined}>
      <div ref={card} tabIndex={-1} className="sk-card" role="alertdialog" aria-modal="true" aria-labelledby="goodbye-title" aria-describedby="goodbye-text">
        <button type="button" className="sb-sound sk-sound" aria-label={muted ? "Turn Buddy\u2019s sounds on" : "Turn Buddy\u2019s sounds off"} onClick={(e) => { e.stopPropagation(); muteBuddy(!muted); }}>
          <Icon name={muted ? "sound-off" : "sound"} size={16} />
        </button>
        <div className={cx("sk-stage", raining && "is-raining")}>
          {raining && <RainCloud />}
          {stayed && <Confetti />}
          <p key={look.say} className="sk-bubble" aria-live="polite">
            {look.say}
          </p>
          <div className="sk-pair is-alone" aria-hidden="true">
            <Buddy size={140} mood={mood} action={look.action} flag={signName(name)} trackPointer={!look.action} />
          </div>
        </div>
        {stayed ? (
          <>
            <h2 id="goodbye-title">{name ? `Welcome back, ${name}` : "Welcome back"}</h2>
            <p id="goodbye-text">Nothing was deleted. Everything is right where you left it.</p>
          </>
        ) : (
          <>
            <h2 id="goodbye-title">{leaving ? "Deleting your account\u2026" : words.title}</h2>
            <div id="goodbye-text">
              <p className="gb-plea">{words.plea}</p>
              {words.done.length > 0 && (
                <ul className="gb-done" aria-label="What you\u2019ve done so far">
                  {words.done.map((d) => (
                    <li key={d.icon}>
                      <Icon name={d.icon} size={16} />
                      {d.text}
                    </li>
                  ))}
                </ul>
              )}
              <p className="gb-facts">
                Deleting your account removes your syllabus, notes, slots, study history and the rooms you created. This can&rsquo;t be undone.
              </p>
            </div>
            <Button data-primary fullWidth className="sk-go" disabled={leaving} onClick={stay} onPointerMove={(e) => e.pointerType === "mouse" && setEyeing("stay")} onPointerLeave={() => setEyeing(null)}>
              Stay with Buddy
            </Button>
            <Button variant="danger" fullWidth className="gb-leave" disabled={leaving} onClick={onLeave} onPointerMove={(e) => e.pointerType === "mouse" && setEyeing("leave")} onPointerLeave={() => setEyeing(null)}>
              {leaving ? "Deleting\u2026" : "Delete account"}
            </Button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** A little cloud of his own. Decoration only. */
function RainCloud() {
  return (
    <span className="gb-weather" aria-hidden="true">
      <svg className="gb-cloud" width="150" height="62" viewBox="0 0 150 62">
        <path d="M34 58 C10 58 6 34 26 30 C24 10 52 2 64 16 C78 -2 112 4 112 26 C140 22 146 58 118 58 Z" />
      </svg>
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 41) % 100}%`, animationDelay: `${-((i * 0.37) % 1.1)}s` }} />
      ))}
    </span>
  );
}
