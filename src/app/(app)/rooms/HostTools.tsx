"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { Avatar, Button, Dialog } from "@/components/ui";
import { hostApi } from "@/lib/rooms/api";
import { readRemoved } from "@/lib/rooms/reads";
import { roomStore } from "@/lib/rooms/store";
import type { RoomPerson, RoomRules, StudyRoom } from "@/lib/rooms/types";
import { createClient } from "@/lib/supabase/client";

/** What only the host decides: who gets in, who invites, who runs the timer, and reactions. Every choice saves at once. */
export function HostTools({ room, rules, busy, onRun }: { room: StudyRoom; rules: RoomRules; busy: boolean; onRun: (change: () => Promise<unknown>, done?: string) => Promise<boolean> }) {
  const [renewing, setRenewing] = useState(false);
  const [removed, setRemoved] = useState<RoomPerson[]>([]);
  const load = useCallback(async () => {
    try {
      setRemoved(await readRemoved(createClient(), room.id));
    } catch {
      // The list stays as it was; opening this again reads it again.
    }
  }, [room.id]);
  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const set = (change: Partial<RoomRules>) => void onRun(() => roomStore.act(() => hostApi.rules(room.id, { ...rules, ...change })));
  const who = [
    { value: "everyone", label: "Everyone" },
    { value: "host", label: "Only me" },
  ] as const;
  return (
    <div className="rm-form">
      <Choice
        label="New people"
        hint={rules.locked ? "Locked. Whoever has been here can still come back." : room.privacy === "private" ? "Anyone with the code can join." : "Anyone can join."}
        value={rules.locked ? "no" : "yes"}
        options={[
          { value: "yes", label: "Can join" },
          { value: "no", label: "Locked" },
        ]}
        disabled={busy}
        onPick={(v) => set({ locked: v === "no" })}
      />
      <Choice label="Who can invite" hint="Who sees the code and the link." value={rules.invitesBy} options={who} disabled={busy} onPick={(invitesBy) => set({ invitesBy })} />
      <Choice label="Who runs the timer" hint={"While you\u2019re away, anyone here can."} value={rules.timerBy} options={who} disabled={busy} onPick={(timerBy) => set({ timerBy })} />
      <Choice
        label="Cheers and nudges"
        hint="Turn them off for a silent room."
        value={rules.reactions ? "on" : "off"}
        options={[
          { value: "on", label: "On" },
          { value: "off", label: "Off" },
        ]}
        disabled={busy}
        onPick={(v) => set({ reactions: v === "on" })}
      />
      <div className="rm-host-row">
        <div className="st-min0">
          <p className="sb-label">Invite code</p>
          <p className="sb-hint">A new one stops the links you sent before.</p>
        </div>
        <Button size="sm" variant="soft" disabled={busy} onClick={() => setRenewing(true)}>
          New code
        </Button>
      </div>
      <div className="rm-people">
        <h3 className="rm-kicker">Removed</h3>
        {removed.length === 0 ? (
          <p className="rm-mate-empty">Nobody. Open someone{"\u2019"}s desk to remove them or make them the host.</p>
        ) : (
          <ul>
            {removed.map((p) => (
              <li key={p.id}>
                <span className="rm-mate">
                  <Avatar name={p.name} src={p.avatarUrl ?? undefined} size="sm" />
                  <span className="rm-mate-name">{p.name}</span>
                </span>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void onRun(() => hostApi.letBack(room.id, p.id), `${p.name} can come back.`).then(load)}>
                  Let back in
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Dialog
        open={renewing}
        title="Make a new invite code?"
        body="Links and codes you sent before stop working. Whoever is in the room stays."
        cancelLabel="Keep the old one"
        confirmLabel="Make a new code"
        onCancel={() => setRenewing(false)}
        onConfirm={() => {
          setRenewing(false);
          void onRun(() => roomStore.act(() => hostApi.renewCode(room.id)), "The room has a new code.");
        }}
      />
    </div>
  );
}

function Choice<T extends string>({ label, hint, value, options, disabled, onPick }: { label: string; hint: string; value: T; options: readonly { value: T; label: string }[]; disabled: boolean; onPick: (value: T) => void }) {
  const id = useId();
  return (
    <div className="rm-host-row" role="group" aria-labelledby={id}>
      <div className="st-min0">
        <p className="sb-label" id={id}>
          {label}
        </p>
        <p className="sb-hint">{hint}</p>
      </div>
      <div className="sb-option-row">
        {options.map((o) => (
          <Button key={o.value} size="sm" variant="ghost" selected={value === o.value} disabled={disabled} onClick={() => value !== o.value && onPick(o.value)}>
            {o.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
