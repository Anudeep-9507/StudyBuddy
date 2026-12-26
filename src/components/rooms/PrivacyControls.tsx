"use client";

import { useId, useState, type FormEvent } from "react";
import { showToast } from "@/components/study-loop/Toaster";
import { Button, Dialog, Icon, Input, Select, SettingRow } from "@/components/ui";
import { privacyApi } from "@/lib/rooms/api";
import { AUDIENCE_LABEL, audiencesFor, cleanDisplayName, DISPLAY_NAME_MAX, displayNameProblem, PRIVACY_ROWS, seenBy, type Audience, type Onlooker, type RoomPrivacySettings } from "@/lib/rooms/privacy";

const ONLOOKERS: { who: Onlooker; label: string }[] = [
  { who: "stranger", label: "Someone you don\u2019t know" },
  { who: "private", label: "Someone in your private room" },
  { who: "mate", label: "A study mate" },
];

export interface RoomPrivacyData {
  viewer: { id: string; name: string };
  initial: RoomPrivacySettings;
  firstBlocked: { id: string; name: string }[];
}

/** Who sees what in study rooms, and who is blocked: in Settings and in the rooms themselves. Every choice saves at once and shows right away. */
export function PrivacyControls({ viewer, initial, firstBlocked }: RoomPrivacyData) {
  const id = useId();
  const [saved, setSaved] = useState(initial);
  const [blocked, setBlocked] = useState(firstBlocked);
  const [unblocking, setUnblocking] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const first = viewer.name.trim().split(" ")[0];
  const name = saved.displayName ?? first;
  const [typed, setTyped] = useState(name);
  const [problem, setProblem] = useState<string>();
  const renamed = cleanDisplayName(typed) !== name;

  async function rename(e?: FormEvent) {
    e?.preventDefault();
    if (!renamed || busy) return;
    const wrong = displayNameProblem(cleanDisplayName(typed));
    if (wrong) return setProblem(wrong);
    setBusy(true);
    try {
      const displayName = await privacyApi.setDisplayName(viewer.id, typed);
      setSaved((s) => ({ ...s, displayName }));
      setTyped(displayName ?? first);
      showToast({ tone: "success", title: `You\u2019re ${displayName ?? first} in rooms now.` });
    } catch (err) {
      showToast({ tone: "danger", title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function save(change: Partial<RoomPrivacySettings>) {
    const before = saved;
    const next = { ...saved, ...change };
    setSaved(next);
    setBusy(true);
    try {
      await privacyApi.save(viewer.id, next);
    } catch (e) {
      setSaved(before);
      showToast({ tone: "danger", title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function unblock(person: { id: string; name: string }) {
    setUnblocking(null);
    setBusy(true);
    try {
      await privacyApi.unblock(person.id);
      setBlocked((b) => b.filter((p) => p.id !== person.id));
      showToast({ tone: "success", title: `${person.name} is unblocked.` });
    } catch (e) {
      showToast({ tone: "danger", title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="sl-setting-list">
        <SettingRow id={`${id}-display`} label="Display name" hint={`What others call you in rooms. Leave it empty to go by ${first}.`}>
          <form
            className="sb-display-name"
            onSubmit={(e) => void rename(e)}
            // "Done" and the choices below keep what was typed, like every other choice here.
            onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && void rename()}
          >
            <Input
              aria-label="Display name"
              value={typed}
              maxLength={DISPLAY_NAME_MAX}
              placeholder={first}
              autoComplete="off"
              error={problem}
              onChange={(e) => {
                setTyped(e.target.value);
                setProblem(undefined);
              }}
            />
            <Button type="submit" variant="soft" disabled={busy || !renamed}>
              Save
            </Button>
          </form>
        </SettingRow>
        {PRIVACY_ROWS.map((row) => (
          <SettingRow key={row.key} id={`${id}-${row.key}`} label={row.label} hint={row.hint}>
            <Select
              size="sm"
              aria-label={row.label}
              value={saved[row.key]}
              disabled={busy}
              options={audiencesFor(row.key).map((a) => ({ value: a, label: AUDIENCE_LABEL[a] }))}
              onChange={(v) => void save({ [row.key]: v as Audience })}
            />
          </SettingRow>
        ))}
        <SettingRow id={`${id}-mates`} label="Show study mates when I study" hint={"They see it in their list, with the room you\u2019re in."}>
          <div className="sb-option-row">
            {([true, false] as const).map((on) => (
              <Button key={String(on)} variant="ghost" size="sm" selected={saved.showMates === on} disabled={busy} onClick={() => saved.showMates !== on && void save({ showMates: on })}>
                {on ? "On" : "Off"}
              </Button>
            ))}
          </div>
        </SettingRow>
      </div>
      <div className="sl-seen">
        <p className="sb-label">
          <Icon name="eye" size={16} /> How you look right now
        </p>
        <dl>
          {ONLOOKERS.map((o) => (
            <div key={o.who}>
              <dt>{o.label}</dt>
              <dd>{seenBy(saved, o.who, name)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="sl-seen">
        <p className="sb-label">
          <Icon name="shield" size={16} /> Blocked people
        </p>
        {blocked.length === 0 ? (
          <p className="sb-hint">Nobody. You can block someone from their desk in a room.</p>
        ) : (
          <ul>
            {blocked.map((p) => (
              <li key={p.id}>
                <span>{p.name}</span>
                <Button size="sm" variant="ghost" disabled={busy} aria-label={`Unblock ${p.name}`} onClick={() => setUnblocking(p)}>
                  Unblock
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Dialog
        open={unblocking !== null}
        title={`Unblock ${unblocking?.name}?`}
        body={"You can see each other in rooms again, and they can join yours. You aren\u2019t study mates until one of you asks."}
        cancelLabel="Keep blocked"
        confirmLabel="Unblock"
        onCancel={() => setUnblocking(null)}
        onConfirm={() => unblocking && void unblock(unblocking)}
      />
    </>
  );
}
