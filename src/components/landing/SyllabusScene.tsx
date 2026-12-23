"use client";

import { useState } from "react";
import { Confetti } from "@/components/buddy/Confetti";
import { Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { playFinish, playStop } from "@/lib/tour/sounds";
import { cueBuddy } from "./guide-bus";

const TOPICS = ["Cell structure", "Respiration", "Photosynthesis", "Genetics", "Evolution", "Ecosystems"];
const LEFT = ["", "One to go!", "Two left. Easy.", "Halfway there!", "Nice. Keep going.", "First one down!"];

/** A small syllabus to tick through. */
export function SyllabusScene() {
  const [done, setDone] = useState<string[]>(["Cell structure"]);
  const share = Math.round((done.length / TOPICS.length) * 100);
  const all = done.length === TOPICS.length;

  /** The next one to tick, which pulses. */
  const next = TOPICS.find((t) => !done.includes(t));

  const toggle = (topic: string) => {
    const on = !done.includes(topic);
    const now = on ? [...done, topic] : done.filter((t) => t !== topic);
    const left = TOPICS.length - now.length;
    setDone(now);
    if (!on) return cueBuddy({ stop: "syllabus", action: "nod", hint: "*Tick* it again when you\u2019re ready." });
    if (left === 0) {
      playFinish();
      cueBuddy({ stop: "syllabus", hint: null, say: "Whole subject, done! Feel that?", mood: "celebrate" });
    } else {
      playStop(now.length);
      cueBuddy({ stop: "syllabus", hint: `*Tick* the ${left === 1 ? "last one" : `other ${left}`} too.`, say: LEFT[left], mood: "cheer" });
    }
  };

  return (
    <div className="ld-syllabus" data-perch data-size="120" data-size-phone="72" data-x="0.94">
      {all && <Confetti />}
      <div className="ld-syllabus-head">
        <h3>Biology</h3>
        <p>
          <strong>{share}%</strong> covered
        </p>
      </div>
      <div className="ld-cover" aria-hidden="true">
        <i style={{ transform: `scaleX(${done.length / TOPICS.length})` }} />
      </div>
      <ul>
        {TOPICS.map((t) => {
          const on = done.includes(t);
          return (
            <li key={t}>
              <button type="button" className="ld-topic" aria-pressed={on} onClick={() => toggle(t)}>
                <span className={cx("ld-tick", t === next && "ld-ask")}>
                  <Icon name="check" size={16} />
                </span>
                <span className="ld-topic-name">{t}</span>
                <span className="ld-topic-state">{on ? "Done" : "To study"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
