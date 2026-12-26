"use client";

import { useEffect, useRef, useState } from "react";
import { FIST } from "@/components/buddy/BuddyHands";
import { useReducedMotion } from "@/components/buddy/useReducedMotion";
import { actionMs, Buddy, type BuddyAction, type BuddyMood } from "@/components/ui";
import { playPencil } from "@/lib/buddy-sounds";
import { cx } from "@/lib/cx";
import { nextStroke, NOTE_IDS, NOTE_LABEL, type NoteId, type Notes } from "@/lib/onboarding/plan";
import { PETTED, type Cue } from "./lines";

/** Long enough to see a mood, short enough that he is ready for the next answer. */
const MOOD_MS = 2600;
/** He keeps his specs on this long after the last letter, so fast typing doesn't make them flicker. */
const SPECS_OFF_MS = 450;
/** These leave his hands free to keep hold of the pad and pencil. */
const HANDS_FREE: (BuddyAction | BuddyMood)[] = ["nod", "idle", "focused"];
const FIDGETS: BuddyAction[] = ["look", "nod", "think", "scratch", "hop", "wave"];

export interface KeyedCue extends Cue {
  key: number;
}

/**
 * Buddy on the welcome screens: he stands behind a big sketchpad and writes the answers down as they are given, then
 * reacts to them. Everything he writes is also in the form, so the pad is hidden from screen readers.
 */
export function BuddyNotes({ notes, cue, onPet }: { notes: Notes; cue: KeyedCue; onPet: (say: string) => void }) {
  const reduce = useReducedMotion();
  const [page, setPage] = useState<{ text: Notes; at: NoteId }>({ text: {}, at: "name" });
  const [restedOn, setRestedOn] = useState("{}");
  const [playedKey, setPlayedKey] = useState(-1);
  const [fidget, setFidget] = useState<BuddyAction | null>(null);
  const [pets, setPets] = useState(0);
  const caretRef = useRef<HTMLSpanElement>(null);
  const handRef = useRef<HTMLDivElement>(null);

  // One pencil stroke at a time, on the first line that isn't right yet. Long lines go faster.
  const due = NOTE_IDS.find((id) => (page.text[id] ?? "") !== (notes[id] ?? ""));
  useEffect(() => {
    if (!due) return;
    const shown = page.text[due] ?? "";
    const target = notes[due] ?? "";
    const wait = reduce ? 0 : target.startsWith(shown) ? (target.length - shown.length > 12 ? 24 : 38) : 16;
    const t = setTimeout(
      () => setPage((p) => ({ text: { ...p.text, [due]: reduce ? target : nextStroke(p.text[due] ?? "", target) }, at: due })),
      wait,
    );
    return () => clearTimeout(t);
  }, [due, page, notes, reduce]);

  // The pencil can be heard, a few strokes a second.
  const scratching = !!due && !reduce;
  useEffect(() => {
    if (!scratching) return;
    playPencil();
    const t = setInterval(playPencil, 95);
    return () => clearInterval(t);
  }, [scratching]);

  const wanted = JSON.stringify(notes);
  useEffect(() => {
    if (due || restedOn === wanted) return;
    const t = setTimeout(() => setRestedOn(wanted), SPECS_OFF_MS);
    return () => clearTimeout(t);
  }, [due, restedOn, wanted]);
  const writing = !!due || restedOn !== wanted;

  // He says it at once, and acts it out when the pencil is down.
  const acting = !writing && cue.key !== playedKey && !!(cue.mood || cue.action);
  useEffect(() => {
    if (!acting) return;
    const t = setTimeout(() => setPlayedKey(cue.key), cue.action ? actionMs(cue.action) : MOOD_MS);
    return () => clearTimeout(t);
  }, [acting, cue]);

  // Small signs of life in between.
  const calm = !writing && !acting;
  useEffect(() => {
    if (!calm || reduce) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const plan = () =>
      timers.push(
        setTimeout(
          () => {
            const act = FIDGETS[Math.floor(Math.random() * FIDGETS.length)];
            setFidget(act);
            timers.push(setTimeout(() => setFidget(null), actionMs(act)));
            plan();
          },
          5000 + Math.random() * 4000,
        ),
      );
    plan();
    return () => {
      timers.forEach(clearTimeout);
      setFidget(null);
    };
  }, [calm, reduce]);

  // The pencil follows the last letter.
  useEffect(() => {
    const move = () => {
      const caret = caretRef.current;
      const hand = handRef.current;
      if (!caret || !hand) return;
      hand.style.transform = `translate(${caret.offsetLeft}px, ${caret.offsetTop + caret.offsetHeight * 0.72}px)`;
    };
    move();
    window.addEventListener("resize", move);
    return () => window.removeEventListener("resize", move);
  }, [page]);

  const mood: BuddyMood = writing ? "focused" : acting ? (cue.mood ?? "idle") : "idle";
  const action = writing ? null : acting ? (cue.action ?? null) : fidget;
  const handsOnPad = HANDS_FREE.includes(mood) && (!action || HANDS_FREE.includes(action));

  return (
    <div className="ob-scene">
      <p className="ob-bubble" key={cue.key} aria-live="polite">
        {cue.say}
      </p>
      <div className={cx("ob-figure", writing && "is-writing", handsOnPad && "has-hands-on")}>
        <button
          type="button"
          className="ob-buddy"
          aria-label="Pet Buddy"
          onClick={() => {
            onPet(PETTED[pets % PETTED.length]);
            setPets(pets + 1);
          }}
        >
          <Buddy mood={mood} action={action} flag={cue.flag} trackPointer={!writing} look={writing ? [0.4, 2.4] : undefined} size={240} />
        </button>
        <div className="ob-pad" aria-hidden="true">
          <span className="ob-pad-rings" />
          <div className="ob-pad-lines">
            {NOTE_IDS.map((id) => {
              const text = page.text[id] ?? "";
              const active = id === page.at;
              if (!text && !active) return null;
              return (
                <div key={id} className={cx("ob-note", active && "is-active", id === "goal" && "is-goal")}>
                  <span className="ob-note-label">{NOTE_LABEL[id]}</span>
                  <span className="ob-note-text">
                    {text}
                    {active && <span ref={caretRef} className="ob-caret" />}
                  </span>
                </div>
              );
            })}
          </div>
          <svg className="ob-grip" viewBox="-12 -12 24 24">
            <g transform="rotate(24) scale(-1 1)">{FIST}</g>
          </svg>
          <div ref={handRef} className="ob-pencil">
            <svg viewBox="0 -60 60 60">
              <g transform="rotate(32)">
                <path className="ob-pencil-tip" d="M0 0 L-3.6 -9 H3.6 Z" />
                <path className="ob-pencil-lead" d="M0 0 L-1.4 -3.5 H1.4 Z" />
                <rect className="ob-pencil-wood" x="-3.6" y="-46" width="7.2" height="37" />
                <rect className="ob-pencil-rubber" x="-3.6" y="-52" width="7.2" height="6.5" rx="2" />
              </g>
              <g transform="translate(15 -20) rotate(-24) scale(1.12)">{FIST}</g>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
