"use client";

import { useEffect, useState } from "react";
import { Avatar, Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { playHello } from "@/lib/tour/sounds";
import { cueBuddy } from "./guide-bus";

const COLS = 6;
const ROWS = 3;
/** Who sits where in the example room, by window number. */
const DESKS: Record<number, { name: string; note: string }> = {
  1: { name: "Priya", note: "Organic, chapter 4" },
  4: { name: "Sam", note: "Essay draft" },
  8: { name: "Mei", note: "Kanji, 20 more" },
  12: { name: "Liam", note: "Past paper 2" },
  17: { name: "Noor", note: "Circuits" },
};
const YOURS = 9;
const ROOM_SECONDS = 25 * 60;

const two = (n: number) => String(n).padStart(2, "0");

/** A study room as a building at night: one window per desk, one clock for everyone. */
export function RoomScene() {
  const [seated, setSeated] = useState(false);
  const [left, setLeft] = useState(ROOM_SECONDS);

  useEffect(() => {
    if (!seated) return;
    const iv = window.setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(iv);
  }, [seated]);

  const sit = () => {
    if (seated) {
      setSeated(false);
      setLeft(ROOM_SECONDS);
      return cueBuddy({ stop: "rooms", hint: "Your desk is free again. Tap *Take a seat*.", say: "Leaving? I\u2019ll keep your chair warm.", mood: "sad" });
    }
    setSeated(true);
    playHello();
    cueBuddy({ stop: "rooms", hint: null, say: "You\u2019re in! Same clock for everyone.", mood: "celebrate" });
  };

  return (
    <div className="ld-building" data-perch data-size="124" data-size-phone="72" data-x="0.9" data-x-phone="0.95">
      <div className="ld-roof">
        <p>
          Quiet room <span>(an example)</span>
        </p>
        <p className="ld-roof-clock">
          <Icon name="timer" size={20} />
          <span role="timer">
            {two(Math.floor(left / 60))}:{two(left % 60)}
          </span>
        </p>
        <p>{seated ? "6 at their desks" : "5 at their desks"}</p>
      </div>
      <ul className="ld-windows">
        {Array.from({ length: COLS * ROWS }, (_, i) => {
          const who = DESKS[i];
          if (i === YOURS)
            return (
              <li key={i} className={cx("ld-window is-yours", seated && "is-lit")}>
                <button type="button" className={seated ? undefined : "ld-ask"} aria-pressed={seated} onClick={sit}>
                  {seated ? <Avatar name="You" size="md" presence="studying" /> : <Icon name="plus" size={24} />}
                  <strong>{seated ? "You" : "Take a seat"}</strong>
                  <span>{seated ? "Tap to leave" : "One desk free"}</span>
                </button>
              </li>
            );
          return (
            <li key={i} className={cx("ld-window", who && "is-lit")} aria-hidden={!who || undefined}>
              {who && (
                <>
                  <Avatar name={who.name} size="md" presence="studying" />
                  <strong>{who.name}</strong>
                  <span>{who.note}</span>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
