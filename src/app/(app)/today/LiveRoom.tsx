"use client";

import Image from "next/image";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";

/**
 * The live study room panel from the Studio design. Video rooms (LiveKit) aren't built yet, so the room, its
 * people and the room list are sample data shown in the real layout; only the student's own tile is live.
 * Replace SAMPLE_ROOMS with the rooms query when Rooms lands.
 */
type Dot = "brand" | "sky" | "streak";
interface Seat {
  name: string;
  subject: string;
  dot: Dot;
}
interface Room {
  name: string;
  mode: string;
  live: number;
  seats: Seat[];
}

const SAMPLE_ROOMS: Room[] = [
  {
    name: "MCAT Silent Hall",
    mode: "Silent focus",
    live: 12,
    seats: [
      { name: "Priya", subject: "Organic Chem", dot: "sky" },
      { name: "Liam", subject: "Linear Algebra", dot: "streak" },
      { name: "Sam", subject: "Thermodynamics", dot: "sky" },
      { name: "Aisha", subject: "Cell Biology", dot: "sky" },
      { name: "Noah", subject: "Calculus II", dot: "streak" },
      { name: "Chloe", subject: "Physics", dot: "sky" },
      { name: "Devon", subject: "Biochem", dot: "brand" },
    ],
  },
  {
    name: "Pomodoro 50 / 10",
    mode: "Pomodoro 50 / 10",
    live: 9,
    seats: [
      { name: "Arjun", subject: "Data Structures", dot: "brand" },
      { name: "Mei", subject: "Statistics", dot: "sky" },
      { name: "Tom", subject: "Microeconomics", dot: "streak" },
      { name: "Sara", subject: "Anatomy", dot: "sky" },
      { name: "Ravi", subject: "Electrostatics", dot: "sky" },
      { name: "Lena", subject: "Genetics", dot: "brand" },
      { name: "Omar", subject: "Discrete Math", dot: "streak" },
    ],
  },
  {
    name: "Late Night Desk",
    mode: "Silent focus",
    live: 10,
    seats: [
      { name: "Kai", subject: "Algorithms", dot: "sky" },
      { name: "Nina", subject: "Pharmacology", dot: "streak" },
      { name: "Leo", subject: "Mechanics", dot: "sky" },
      { name: "Zara", subject: "Physiology", dot: "brand" },
      { name: "Ben", subject: "Accounting", dot: "sky" },
      { name: "Ivy", subject: "Organic Chem", dot: "sky" },
      { name: "Max", subject: "Probability", dot: "streak" },
    ],
  },
];

export function LiveRoom({ viewerName, subject }: { viewerName: string; subject: string | null }) {
  const [roomIndex, setRoomIndex] = useState(0);
  const [camOn, setCamOn] = useState(true);
  const room = SAMPLE_ROOMS[roomIndex];
  const first = viewerName.trim().split(/\s+/)[0] || "You";
  const you: Seat = { name: `You (${first})`, subject: subject ?? "Studying", dot: "brand" };
  const shown = room.seats.length + 1;

  return (
    <section aria-label="Live study stream room" className="st-card st-room">
      <div className="st-room-head">
        <div className="st-room-title">
          <span className="st-live-badge">
            <span className="st-live-dot st-live-pulse" aria-hidden="true" />
            Live
          </span>
          <div className="st-min0">
            <h2 className="st-card-title st-truncate">{room.name}</h2>
            <p className="st-room-sub">
              {room.live} studying live · {room.mode}
            </p>
          </div>
        </div>
        <div className="st-room-controls">
          <button type="button" className="st-btn st-btn-primary st-btn-h9" aria-pressed={camOn} onClick={() => setCamOn((c) => !c)}>
            <Icon name={camOn ? "video" : "video-off"} size={16} />
            {camOn ? "Cam on" : "Cam off"}
          </button>
          <button type="button" className="st-mic" aria-label="Microphone muted">
            <Icon name="mic-off" size={16} />
          </button>
        </div>
      </div>

      <div className="st-room-grid">
        {[you, ...room.seats].map((s, i) => (
          <div key={`${room.name}-${s.name}`} className={i === 0 ? "st-tile is-you" : "st-tile"}>
            <Image src="/rooms/default-avatar.png" alt={`${s.name} default profile`} width={40} height={40} className="st-tile-img" />
            <div className="st-tile-bar">
              <div className="st-tile-label">
                <span className="st-tile-name">
                  <span className={`st-tile-dot is-${s.dot}`} aria-hidden="true" />
                  <span className="st-truncate">{s.name}</span>
                </span>
                <span className="st-truncate st-tile-subject" title={s.subject}>
                  {s.subject}
                </span>
              </div>
              <Icon name="mic-off" size={14} className="st-tile-mic" />
            </div>
          </div>
        ))}
      </div>

      <div className="st-room-foot">
        <div className="st-room-switch">
          {SAMPLE_ROOMS.map((r, i) => (
            <button
              key={r.name}
              type="button"
              className={i === roomIndex ? "st-btn st-btn-tint st-btn-h8" : "st-btn st-btn-quiet st-btn-h8"}
              aria-pressed={i === roomIndex}
              onClick={() => setRoomIndex(i)}
            >
              {r.name}
            </button>
          ))}
        </div>
        <span className="st-meta">+{Math.max(0, room.live - shown)} more in room</span>
      </div>
    </section>
  );
}
