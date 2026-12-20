"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { LogOut } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { useToaster } from "@/components/study-loop/Toaster";
import { useRain } from "@/lib/study-loop/rain";
import { cx } from "@/lib/cx";
import "./rooms.css";

/**
 * Rooms, built from the Stitch "StudyBuddy — Rooms" screen. Live video (LiveKit) and room presence (Supabase
 * Realtime) aren't built yet, so the rooms, the people in them and the study mates are sample data shown in the
 * real layout. What is live: your own camera tile, your desk note, the room timer, rain sound and room switching.
 * Replace SAMPLE_ROOMS / SEATS / MATES with the rooms queries when live rooms land.
 */

type Tone = "brand" | "success" | "streak";
type Privacy = "globe" | "lock" | "clock";

interface RoomInfo {
  key: string;
  title: string;
  /** Under the card title in the directory. */
  blurb: string;
  /** Next to the title in the header. */
  meta: string;
  privacy: Privacy;
  /** Seconds left in the current block, and the block's length. */
  left: number;
  block: number;
  rhythm: string;
  phase: string;
  studying: number;
  faces: { initials: string; tone: Tone }[];
  /** Shown in the switcher pills. */
  switcher: boolean;
  /** Scheduled rooms aren't open yet. */
  startsIn?: string;
  reserved?: number;
}

const SAMPLE_ROOMS: RoomInfo[] = [
  {
    key: "mcat",
    title: "MCAT Silent Hall",
    blurb: "Pomodoro 50 / 10 · Silent focus",
    meta: "24 studying live · Silent focus",
    privacy: "globe",
    left: 34 * 60 + 12,
    block: 50 * 60,
    rhythm: "Pomodoro 50 / 10 · Block 2 of 4",
    phase: "Silent focus",
    studying: 24,
    faces: [
      { initials: "PR", tone: "brand" },
      { initials: "LK", tone: "streak" },
    ],
    switcher: true,
  },
  {
    key: "pomodoro",
    title: "Pomodoro 50 / 10",
    blurb: "Synchronized blocks · Cameras on",
    meta: "41 studying live · Synchronized",
    privacy: "globe",
    left: 18 * 60 + 45,
    block: 50 * 60,
    rhythm: "Pomodoro 50 / 10 · Block 1 of 3",
    phase: "Deep work",
    studying: 41,
    faces: [
      { initials: "AK", tone: "brand" },
      { initials: "MJ", tone: "success" },
      { initials: "SL", tone: "brand" },
    ],
    switcher: true,
  },
  {
    key: "latenight",
    title: "Late Night Desk",
    blurb: "60m open session · Calm ambient",
    meta: "16 studying live · Calm ambient",
    privacy: "globe",
    left: 42 * 60 + 8,
    block: 60 * 60,
    rhythm: "Open session · 60 min block",
    phase: "Quiet desk",
    studying: 16,
    faces: [
      { initials: "ER", tone: "brand" },
      { initials: "DK", tone: "streak" },
    ],
    switcher: true,
  },
  {
    key: "group",
    title: "MedBio Group",
    blurb: "Private study group · 50 / 10",
    meta: "6 studying live · Private room",
    privacy: "lock",
    left: 27 * 60 + 30,
    block: 50 * 60,
    rhythm: "Pomodoro 50 / 10 · Group block",
    phase: "Group focus",
    studying: 6,
    faces: [
      { initials: "PR", tone: "brand" },
      { initials: "AK", tone: "success" },
    ],
    switcher: true,
  },
  {
    key: "cs",
    title: "CS & Algorithms",
    blurb: "Deep coding · 45 / 15 blocks",
    meta: "29 studying live · Deep coding",
    privacy: "globe",
    left: 21 * 60 + 5,
    block: 45 * 60,
    rhythm: "45 / 15 blocks · Block 3 of 4",
    phase: "Deep work",
    studying: 29,
    faces: [
      { initials: "MJ", tone: "success" },
      { initials: "TC", tone: "brand" },
    ],
    switcher: false,
  },
  {
    key: "evening",
    title: "Evening Revision Sprint",
    blurb: "Spaced recall · Starts at 18:00",
    meta: "",
    privacy: "clock",
    left: 0,
    block: 0,
    rhythm: "",
    phase: "",
    studying: 0,
    faces: [],
    switcher: false,
    startsIn: "In 25m",
    reserved: 12,
  },
];

type SeatState = "focus" | "break";
interface Seat {
  name: string;
  subject: string;
  initials: string;
  tone: Tone;
  state: SeatState;
  /** Sample camera frame; no frame means camera off. */
  cam?: string;
}

const SEATS: Seat[] = [
  { name: "Priya", subject: "Biochemistry", initials: "PR", tone: "success", state: "focus", cam: "/rooms/cam-priya.jpg" },
  { name: "Liam", subject: "Linear Algebra", initials: "LK", tone: "brand", state: "focus", cam: "/rooms/cam-liam.jpg" },
  { name: "Sam", subject: "Thermodynamics", initials: "SM", tone: "brand", state: "focus", cam: "/rooms/cam-sam.jpg" },
  { name: "Aisha", subject: "Cell Biology", initials: "AK", tone: "success", state: "focus" },
  { name: "Noah", subject: "Calculus II", initials: "NP", tone: "streak", state: "break" },
  { name: "Elena", subject: "Neurobiology", initials: "ER", tone: "brand", state: "focus" },
  { name: "Marcus", subject: "Algorithms", initials: "MJ", tone: "success", state: "focus" },
  { name: "Sofia", subject: "Physics II", initials: "SL", tone: "brand", state: "focus" },
];

const MATES: { name: string; initials: string; note: string; tone: Tone; state: "studying" | "break" }[] = [
  { name: "Priya Nair", initials: "PR", note: "1h 40m today", tone: "success", state: "studying" },
  { name: "Liam Kim", initials: "LK", note: "2h 15m today", tone: "brand", state: "studying" },
  { name: "Noah Patel", initials: "NP", note: "On 5m break", tone: "streak", state: "break" },
];

const NOTE_KEY = "sb-rooms-desk-note";
const NOTE_EVENT = "sb-rooms-desk-note";
function subscribeNote(onChange: () => void) {
  window.addEventListener(NOTE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(NOTE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
function readNote(): string {
  return window.localStorage.getItem(NOTE_KEY) ?? "";
}
const SEAT_AVATAR: Record<Tone, string> = { brand: "rm-av-brand", success: "rm-av-success", streak: "rm-av-streak" };

function initialsOf(name: string): string {
  return (
    (name || "?")
      .split(/\s+/)
      .filter(Boolean)
      .map((p) => p.charAt(0))
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?"
  );
}

function clock(seconds: number): string {
  const s = Math.max(0, seconds);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function RoomsStudio({ viewerName }: { viewerName: string }) {
  const toaster = useToaster();
  const [activeKey, setActiveKey] = useState("mcat");
  const room = SAMPLE_ROOMS.find((r) => r.key === activeKey) ?? SAMPLE_ROOMS[0];

  const first = viewerName.trim().split(/\s+/)[0] || "You";
  const youInitials = initialsOf(viewerName);

  // Room timer: counts down the room's current block; pausing only stops your copy.
  const [left, setLeft] = useState(room.left);
  const [running, setRunning] = useState(true);
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => window.clearInterval(id);
  }, [running, activeKey]);
  const progress = room.block ? Math.round(((room.block - left) / room.block) * 100) : 0;

  function switchRoom(key: string, scroll = false) {
    const next = SAMPLE_ROOMS.find((r) => r.key === key);
    if (!next || next.startsIn) return;
    setActiveKey(key);
    setLeft(next.left);
    setRunning(true);
    if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Desk note: what you're studying, shown on your tile. Kept on this device.
  const note = useSyncExternalStore(subscribeNote, readNote, () => "");
  const [draft, setDraft] = useState<string | null>(null);
  function saveNote(e: FormEvent) {
    e.preventDefault();
    const v = (draft ?? note).trim();
    window.localStorage.setItem(NOTE_KEY, v);
    window.dispatchEvent(new Event(NOTE_EVENT));
    setDraft(null);
  }

  // Your camera: a real local preview. Off until you turn it on, so the page never opens the camera by itself.
  const [camOn, setCamOn] = useState(false);
  const stream = useRef<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  /** False once the screen is left, so a camera allowed after that is switched straight off. */
  const here = useRef(true);
  const asking = useRef(false);
  async function toggleCam() {
    if (asking.current) return;
    if (camOn) {
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      setCamOn(false);
      return;
    }
    asking.current = true;
    try {
      const camera = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (!here.current) {
        camera.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = camera;
      setCamOn(true);
    } catch {
      toaster.show({ tone: "danger", title: "Camera unavailable", body: "Allow camera access in your browser to show your desk." });
    } finally {
      asking.current = false;
    }
  }
  useEffect(() => {
    if (camOn && video.current && stream.current) video.current.srcObject = stream.current;
  }, [camOn]);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const [rainOn, toggleRain] = useRain();
  const [reminded, setReminded] = useState<Record<string, boolean>>({});

  const switcherRooms = SAMPLE_ROOMS.filter((r) => r.switcher || r.key === activeKey);
  const shown = SEATS.length + 1;
  const totalStudying = SAMPLE_ROOMS.reduce((n, r) => n + r.studying + (r.reserved ?? 0), 0);

  return (
    <main id="main" className="rm-main">
      {/* Room header and switcher */}
      <section aria-label="Active study room" className="rm-head">
        <div className="rm-head-title">
          <span className="rm-live">
            <span className="rm-live-dot st-live-pulse" aria-hidden="true" />
            Live
          </span>
          <h1 className="rm-title">{room.title}</h1>
          <span className="rm-meta-pill">
            <Icon name={room.privacy === "lock" ? "lock" : "globe"} size={14} className="rm-brand" />
            <span>{room.meta}</span>
          </span>
        </div>
        <div role="tablist" aria-label="Switch live room" className="rm-switch">
          {switcherRooms.map((r) => (
            <button
              key={r.key}
              type="button"
              role="tab"
              aria-selected={r.key === activeKey}
              className={cx("rm-switch-tab", r.key === activeKey && "is-on")}
              onClick={() => switchRoom(r.key)}
            >
              {r.privacy === "lock" && <Icon name="lock" size={12} />}
              {r.title}
            </button>
          ))}
        </div>
      </section>

      <div className="rm-work">
        {/* Camera stage */}
        <section aria-label="Live participant cameras" className="rm-stage">
          <div className="rm-grid">
            <article className="rm-tile is-you">
              {camOn ? (
                <video ref={video} className="rm-tile-media rm-mirror" autoPlay muted playsInline aria-label="Your camera" />
              ) : (
                <div className="rm-tile-off">
                  <span className="rm-tile-av rm-av-brand">{youInitials}</span>
                  <span className="rm-tile-caption">Camera off · Focusing</span>
                </div>
              )}
              <TileBar dot="brand" label={`You (${first}) · ${note || "Focusing"}`} />
            </article>

            {SEATS.map((s) => (
              <article key={s.name} className="rm-tile">
                {s.cam ? (
                  <Image src={s.cam} alt={`${s.name} studying on camera`} width={800} height={446} className="rm-tile-media" />
                ) : (
                  <div className="rm-tile-off">
                    <span className={cx("rm-tile-av", SEAT_AVATAR[s.tone])}>{s.initials}</span>
                    <span className="rm-tile-caption">{s.state === "break" ? "Taking a 5m break" : "Camera off · Focusing"}</span>
                  </div>
                )}
                <TileBar dot={s.state === "break" ? "streak" : s.tone} label={`${s.name} · ${s.subject}`} />
              </article>
            ))}
          </div>

          {/* Control dock */}
          <div className="rm-dock">
            <div className="rm-dock-group">
              <button type="button" className={cx("rm-dbtn", camOn ? "is-cam-on" : "is-cam-off")} aria-pressed={camOn} onClick={toggleCam}>
                <Icon name={camOn ? "video" : "video-off"} size={16} />
                <span>{camOn ? "Cam on" : "Cam off"}</span>
              </button>
              <button type="button" className="rm-dbtn is-muted" aria-label="Microphone muted in silent focus room">
                <Icon name="mic-off" size={16} />
                <span>Muted</span>
              </button>
              <button type="button" className={cx("rm-dbtn is-rain", rainOn && "is-on")} aria-pressed={rainOn} onClick={toggleRain}>
                <Icon name="cloud-rain" size={16} />
                <span>{rainOn ? "Rain on" : "Rain sound"}</span>
              </button>
            </div>
            <div className="rm-dock-end">
              <span className="rm-more">+{Math.max(0, room.studying - shown)} more studying quietly</span>
              <Link href="/today" className="rm-dbtn is-leave">
                <LogOut size={16} strokeWidth={2} aria-hidden="true" focusable="false" className="sb-icon" />
                <span>Leave room</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Right rail */}
        <aside aria-label="Room timer and session goal" className="rm-rail">
          <section className="rm-timer">
            <div className="rm-row">
              <span className="rm-timer-kicker">Room timer</span>
              <span className="rm-phase">{running ? room.phase : "Paused"}</span>
            </div>
            <div className="rm-timer-read">
              <div className="rm-digits" role="timer" aria-live="off">
                {clock(left)}
              </div>
              <p className="rm-rhythm">{room.rhythm}</p>
            </div>
            <div className="rm-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Focus block progress">
              <div className="rm-track-fill" style={{ width: `${progress}%` }} />
            </div>
            <button type="button" className="rm-timer-btn" onClick={() => setRunning((r) => !r)}>
              <Icon name={running ? "pause" : "play"} size={16} />
              <span>{running ? "Pause my timer" : "Resume my timer"}</span>
            </button>
          </section>

          <section className="rm-card">
            <div className="rm-row">
              <h2 className="rm-card-title">Your desk note</h2>
              <span className="rm-meta">Visible on tile</span>
            </div>
            <form className="rm-note" onSubmit={saveNote}>
              <label htmlFor="session-goal-input" className="rm-sr">
                Current study topic
              </label>
              <input
                id="session-goal-input"
                type="text"
                maxLength={28}
                placeholder="What are you studying?"
                className="rm-input"
                value={draft ?? note}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="submit" className="rm-note-btn">
                Update desk note
              </button>
            </form>
            <div className="rm-rules">
              <span className="rm-kicker">Library rules</span>
              <ul>
                <li>
                  <Icon name="mic-off" size={14} className="rm-brand" />
                  <span>Mics stay muted during focus</span>
                </li>
                <li>
                  <Icon name="video" size={14} className="rm-brand" />
                  <span>Camera optional for presence</span>
                </li>
                <li>
                  <Icon name="coffee" size={14} className="rm-brand" />
                  <span>Quiet 10m break every 50m</span>
                </li>
              </ul>
            </div>
          </section>

          <section className="rm-card rm-mates">
            <div className="rm-row">
              <h2 className="rm-card-title rm-sm">Study mates here</h2>
              <span className="rm-meta">{MATES.length} friends</span>
            </div>
            <ul>
              {MATES.map((m) => (
                <li key={m.name}>
                  <div className="rm-mate">
                    <span className={cx("rm-mate-av", m.tone === "streak" ? "rm-av-streak" : "rm-av-brand")}>{m.initials}</span>
                    <div className="st-min0">
                      <p className="rm-mate-name">{m.name}</p>
                      <p className="rm-mate-note">{m.note}</p>
                    </div>
                  </div>
                  <span
                    className={cx("rm-dot", `is-${m.tone}`)}
                    role="img"
                    aria-label={m.state === "break" ? "On break" : "Studying"}
                  />
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      {/* Room directory */}
      <section aria-label="Explore live rooms" className="rm-explore">
        <div className="rm-explore-head">
          <div className="rm-explore-title">
            <h2 className="rm-h2">Explore live rooms</h2>
            <span className="rm-count">
              {totalStudying} studying across {SAMPLE_ROOMS.length} rooms
            </span>
          </div>
          <button
            type="button"
            className="rm-create"
            onClick={() => toaster.show({ tone: "info", title: "Creating rooms is coming", body: "You'll be able to open your own room when live video lands." })}
          >
            <Icon name="plus" size={14} />
            <span>Create room</span>
          </button>
        </div>

        <div className="rm-cards">
          {SAMPLE_ROOMS.map((r) => {
            const active = r.key === activeKey;
            return (
              <article key={r.key} className={cx("rm-room", active && "is-active")}>
                <div className="rm-room-top">
                  <div className="rm-room-id">
                    <div className="rm-room-name">
                      <Icon name={r.privacy} size={16} className={active ? "rm-brand" : "rm-muted"} />
                      <h3>{r.title}</h3>
                    </div>
                    <p>{r.blurb}</p>
                  </div>
                  {active ? (
                    <span className="rm-badge is-joined">
                      <Icon name="check" size={12} />
                      Joined
                    </span>
                  ) : r.startsIn ? (
                    <span className="rm-badge is-soon">{r.startsIn}</span>
                  ) : r.privacy === "lock" ? (
                    <span className="rm-badge is-private">Private</span>
                  ) : (
                    <span className="rm-badge is-live">
                      <span className="rm-live-dot" aria-hidden="true" />
                      Live
                    </span>
                  )}
                </div>
                <div className="rm-room-foot">
                  <div className="rm-room-people">
                    {r.startsIn ? null : (
                      <div className="rm-faces">
                        {active && <span className="rm-face rm-face-you">{youInitials}</span>}
                        {r.faces.map((f) => (
                          <span key={f.initials} className={cx("rm-face", SEAT_AVATAR[f.tone])}>
                            {f.initials}
                          </span>
                        ))}
                      </div>
                    )}
                    <span className="rm-meta">{r.startsIn ? `${r.reserved} reserved` : `${r.studying} studying`}</span>
                  </div>
                  {active ? (
                    <span className="rm-active">Active room</span>
                  ) : r.startsIn ? (
                    <button
                      type="button"
                      className={cx("rm-remind", reminded[r.key] && "is-on")}
                      aria-pressed={!!reminded[r.key]}
                      onClick={() => {
                        const on = !reminded[r.key];
                        setReminded((m) => ({ ...m, [r.key]: on }));
                        if (on) toaster.show({ tone: "success", title: "Reminder set", body: `We'll nudge you when ${r.title} starts.` });
                      }}
                    >
                      {reminded[r.key] ? "Reminder set" : "Remind me"}
                    </button>
                  ) : (
                    <button type="button" className="rm-join" onClick={() => switchRoom(r.key, true)}>
                      Join room
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}

function TileBar({ dot, label }: { dot: Tone; label: string }) {
  return (
    <div className="rm-tile-bar">
      <div className="rm-tile-name">
        <span className={cx("rm-dot", `is-${dot}`)} aria-hidden="true" />
        <span className="rm-truncate">{label}</span>
      </div>
      <Icon name="mic-off" size={14} className="rm-tile-mic" />
    </div>
  );
}
