"use client";

import { MicOff, VideoOff } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { useViewer } from "@/components/shell/ViewerProvider";
import { showToast } from "@/components/study-loop/Toaster";
import { Button, Icon, Input, Modal } from "@/components/ui";
import { privacyApi } from "@/lib/rooms/api";
import { cleanDisplayName, DISPLAY_NAME_MAX, displayNameProblem } from "@/lib/rooms/privacy";
import { useRoom } from "@/lib/rooms/store";
import { focusState, useSharedFocus } from "@/lib/study-loop/focus-store";
import { useTour } from "@/lib/tour/state";
import { PrivacyModal } from "./PrivacyModal";

/** The day it was last shown, or NEVER once they don't want it again. */
const KEY = "sb-room-intro";
const NEVER = "never";
/** The screen has to be free this many looks in a row, a second apart. */
const LOOKS = 2;

const today = () => new Date().toLocaleDateString("en-CA");

function told(user: string): boolean {
  try {
    const seen = window.localStorage.getItem(`${KEY}:${user}`);
    return seen === NEVER || seen === today();
  } catch {
    // Without storage it would come back with every page.
    return true;
  }
}

/** At the first focus of the day in a room: what a room is, and what others see. Until they say "Don't show again", on this device. */
export function RoomIntro() {
  const { id: user, name: account } = useViewer();
  const { room } = useRoom();
  const focus = useSharedFocus();
  const touring = useTour() !== null;
  const [open, setOpen] = useState(false);
  const [choosing, setChoosing] = useState(false);
  /** Null until they change it. */
  const [typed, setTyped] = useState<string | null>(null);
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const due = room?.events !== undefined && focus !== null && !touring;

  const free = useEffectEvent(() => {
    const typing = document.activeElement?.matches("input, textarea, [contenteditable]");
    return document.visibilityState === "visible" && !typing && !!focus && focusState(focus).phase === "focus" && !document.querySelector(".sb-modal-scrim, .sb-scrim, .gb, .bd-flight, .sb-notice-panel");
  });
  useEffect(() => {
    if (!due || open || told(user)) return;
    let looks = 0;
    const id = window.setInterval(() => {
      looks = free() ? looks + 1 : 0;
      if (looks >= LOOKS && !told(user)) setOpen(true);
    }, 1000);
    return () => window.clearInterval(id);
  }, [due, open, user]);

  const close = (seen = today()) => {
    try {
      window.localStorage.setItem(`${KEY}:${user}`, seen);
    } catch {
      // Asked for storage above, so this is a full disk at worst.
    }
    setOpen(false);
  };
  const first = account.trim().split(" ")[0];
  const name = room?.members.find((m) => m.id === user)?.name ?? first;
  /** Saves the name if they changed it, and only then goes on. */
  const leave = async ({ then, seen }: { then?: () => void; seen?: string } = {}) => {
    if (typed !== null && cleanDisplayName(typed) !== name) {
      const wrong = displayNameProblem(cleanDisplayName(typed));
      if (wrong) return setProblem(wrong);
      setBusy(true);
      try {
        await privacyApi.setDisplayName(user, typed);
      } catch (e) {
        return showToast({ tone: "danger", title: (e as Error).message });
      } finally {
        setBusy(false);
      }
    }
    close(seen);
    then?.();
  };
  if (!room) return null;
  if (choosing) return <PrivacyModal open onClose={() => setChoosing(false)} />;
  return (
    <Modal open={open} size="sm" title={`You\u2019re in ${room.name}`} onClose={() => close()}>
      <div className="sb-room-calm">
        <span className="sb-room-calm-icons" aria-hidden="true">
          <VideoOff size={20} strokeWidth={2} focusable="false" />
          <MicOff size={20} strokeWidth={2} focusable="false" />
        </span>
        <div>
          <p className="sb-room-calm-title">No video. No microphone.</p>
          <p>Just a virtual room to study together.</p>
        </div>
      </div>
      <Input
        className="sb-room-intro-name"
        label="Your name in rooms"
        value={typed ?? name}
        maxLength={DISPLAY_NAME_MAX}
        placeholder={first}
        autoComplete="off"
        error={problem}
        onChange={(e) => {
          setTyped(e.target.value);
          setProblem(undefined);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) void leave();
        }}
      />
      <p className="sb-room-intro">
        Others see this name, your picture, study time, streak and badges.{" "}
        <button type="button" className="sb-link" disabled={busy} onClick={() => void leave({ then: () => setChoosing(true) })}>
          Choose what they see
        </button>
      </p>
      <p className="sb-room-intro">
        <Icon name="flame" size={16} /> Focusing in a room keeps your streak alive.
      </p>
      <div className="sb-room-intro-actions sb-sheet-actions">
        <Button data-autofocus className="sb-sheet-main" disabled={busy} onClick={() => void leave()}>
          Got it
        </Button>
        <Button variant="ghost" disabled={busy} onClick={() => void leave({ seen: NEVER })}>
          Don{"\u2019"}t show again
        </Button>
      </div>
    </Modal>
  );
}
