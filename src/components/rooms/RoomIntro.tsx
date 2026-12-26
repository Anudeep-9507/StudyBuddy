"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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

const KEY = "sb-room-told-2";
/** Those who saw the first one know why they are in a room. */
const EARLIER = "sb-room-told";
/** The screen has to be free this many looks in a row, a second apart. */
const LOOKS = 2;

function told(user: string, key = KEY): boolean {
  try {
    return window.localStorage.getItem(`${key}:${user}`) !== null;
  } catch {
    // Without storage it would come back with every page.
    return true;
  }
}

/** The first time a focus timer seats someone in a room: where they are, who sees them and what it does for the streak. Once per device. */
export function RoomIntro() {
  const { id: user, name: account } = useViewer();
  const router = useRouter();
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

  const close = () => {
    try {
      window.localStorage.setItem(`${KEY}:${user}`, "1");
    } catch {
      // Asked for storage above, so this is a full disk at worst.
    }
    setOpen(false);
  };
  const first = account.trim().split(" ")[0];
  const name = room?.members.find((m) => m.id === user)?.name ?? first;
  /** Saves the name if they changed it, and only then goes on. */
  const leave = async (then?: () => void) => {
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
    close();
    then?.();
  };
  if (!room) return null;
  if (choosing) return <PrivacyModal open onClose={() => setChoosing(false)} />;
  const again = open && told(user, EARLIER);
  return (
    <Modal
      open={open}
      size="sm"
      title={again ? "Study rooms have come alive" : `You\u2019re in ${room.name}`}
      description={again ? "You now see each other study, and can cheer each other on." : room.ownerId === null ? "Everyone is welcome here, whatever they study, train or work on." : "From now on you focus in a study room, next to others."}
      onClose={close}
    >
      <Input
        className="sb-room-intro-name"
        label="Your display name in rooms"
        hint={"You can change it any time in \u201cWhat others see\u201d."}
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
      <ul className="sb-room-intro">
        {!again && (
          <li>
            <Icon name="flame" size={18} />
            <span>Focusing in a room is what keeps your streak alive.</span>
          </li>
        )}
        {!again && room.ownerId === null && (
          <li>
            <Icon name="globe" size={18} />
            <span>You join when you start focusing. Move to another room any time; you still show up here, with that room&rsquo;s name.</span>
          </li>
        )}
        <li>
          <Icon name="users" size={18} />
          <span>Others see this name, your picture, study time, streak and badges. Your subject shows only to study mates and in private rooms. No camera, no sound.</span>
        </li>
        <li>
          <Icon name="clap" size={18} />
          <span>They can cheer you or ask to study side by side. While you focus, that waits for your break.</span>
        </li>
        <li>
          <Icon name="shield" size={18} />
          <span>
            Rather keep something to yourself?{" "}
            <button
              type="button"
              className="sb-link"
              disabled={busy}
              onClick={() => void leave(() => setChoosing(true))}
            >
              Choose what others see
            </button>
          </span>
        </li>
      </ul>
      <div className="sb-room-intro-actions sb-sheet-actions">
        <Button data-autofocus className="sb-sheet-main" disabled={busy} onClick={() => void leave()}>
          Got it
        </Button>
        <Link
          href="/rooms"
          className="sb-btn sb-btn-ghost sb-sheet-cancel"
          onClick={(e) => {
            e.preventDefault();
            void leave(() => router.push("/rooms"));
          }}
        >
          See the room
        </Link>
      </div>
    </Modal>
  );
}
