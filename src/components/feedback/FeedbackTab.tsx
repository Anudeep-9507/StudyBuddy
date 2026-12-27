"use client";

import { Suspense, useState, type FormEvent } from "react";
import { Buddy, type BuddyAction, type BuddyMood } from "@/components/buddy/Buddy";
import { useAimWords } from "@/components/shell/useAimWords";
import { Button, Icon, Modal, Select, type IconName } from "@/components/ui";
import { sendFeedback } from "@/lib/feedback/actions";
import { FEEDBACK_COMMENT_MAX, FEEDBACK_KINDS, placeNames, placeOf, type Feedback, type FeedbackKind, type FeedbackPlace } from "@/lib/feedback/feedback";
import { useBuddyPreference } from "@/lib/preferences/store";
import { reach } from "@/lib/study-loop/reach";
import "./feedback.css";

/** Each type, what it asks, and what Buddy makes of it once it is sent. */
const KINDS: Record<FeedbackKind, { label: string; icon: IconName; ask: string; hint: string; mood: BuddyMood; act?: BuddyAction; says: string }> = {
  problem: { label: "Something\u2019s wrong", icon: "bug", ask: "What happened?", hint: "What you did, and what went wrong", mood: "happy", act: "nod", says: "Good catch. That page needs fixing." },
  idea: { label: "I have an idea", icon: "idea", ask: "What would help?", hint: "What you\u2019d add or change", mood: "happy", act: "flap", says: "Ooh, that goes in my margins!" },
  praise: { label: "I like this", icon: "heart", ask: "What do you like?", hint: "What works well for you", mood: "love", says: "Aww. My pages are blushing." },
  other: { label: "Something else", icon: "message-circle", ask: "What\u2019s on your mind?", hint: "Anything you want to tell us", mood: "happy", act: "nod", says: "Thanks! I like a good note." },
};

interface Draft {
  kind: FeedbackKind | null;
  place: FeedbackPlace | null;
  comment: string;
  share: boolean;
}
const EMPTY: Draft = { kind: null, place: null, comment: "", share: false };

/**
 * The Feedback tab on the right edge of every signed-in screen, and the side panel it opens (a bottom sheet on phones).
 * One tap on a type is enough to send. Closing the panel keeps what was written. Who is writing
 * goes along only when they tick it.
 */
export function FeedbackTab() {
  const [open, setOpen] = useState(false);
  /** The screen it was opened from, picked for them until they choose another. */
  const [here, setHere] = useState<FeedbackPlace>("app");
  const [draft, setDraft] = useState(EMPTY);
  const [sent, setSent] = useState<{ kind: FeedbackKind; shared: boolean } | null>(null);

  const close = () => {
    setOpen(false);
    setSent(null);
  };
  return (
    <>
      <button
        type="button"
        className="fb-tab"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setHere(placeOf(window.location.pathname));
          setOpen(true);
        }}
      >
        <span>Feedback</span>
      </button>
      <Modal
        open={open}
        className="fb-panel"
        title={sent ? "Thank you" : "Share your feedback"}
        description={sent ? (sent.shared ? "Your feedback is in, with your name and email." : "Your feedback is in, without your name.") : "Pick one. Everything else is optional."}
        onClose={close}
      >
        {sent ? (
          <Thanks kind={sent.kind} onDone={close} />
        ) : (
          <Suspense fallback={null}>
            <FeedbackForm
              draft={draft}
              here={here}
              onChange={setDraft}
              onSent={(kind, shared) => {
                setDraft(EMPTY);
                setSent({ kind, shared });
              }}
            />
          </Suspense>
        )}
      </Modal>
    </>
  );
}

function FeedbackForm({ draft, here, onChange, onSent }: { draft: Draft; here: FeedbackPlace; onChange: (draft: Draft) => void; onSent: (kind: FeedbackKind, shared: boolean) => void }) {
  const words = useAimWords();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { kind, comment, share } = draft;
  const place = draft.place ?? here;
  const left = FEEDBACK_COMMENT_MAX - comment.length;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!kind || busy) return;
    setBusy(true);
    setError(null);
    const feedback: Feedback = { kind, place, comment, share };
    const result = await reach(sendFeedback(feedback));
    setBusy(false);
    if (result.ok) onSent(kind, share);
    else setError(result.error);
  };

  return (
    <form className="fb-form" onSubmit={send}>
      <fieldset className="fb-kinds" disabled={busy}>
        <legend className="sr-only">Type of feedback</legend>
        {FEEDBACK_KINDS.map((k, i) => (
          <label key={k} className="fb-kind">
            <input
              type="radio"
              className="sr-only"
              name="feedback-kind"
              value={k}
              checked={kind === k}
              data-autofocus={(kind ? kind === k : i === 0) || undefined}
              onChange={() => onChange({ ...draft, kind: k })}
            />
            <Icon name={KINDS[k].icon} size={20} />
            <span>{KINDS[k].label}</span>
          </label>
        ))}
      </fieldset>

      {kind && (
        <div className="fb-more">
          <div className="sb-field">
            <label className="sb-label" htmlFor="feedback-comment">
              {KINDS[kind].ask} <span className="fb-optional">Optional</span>
            </label>
            <textarea
              id="feedback-comment"
              className="sb-input fb-comment"
              rows={4}
              maxLength={FEEDBACK_COMMENT_MAX}
              placeholder={KINDS[kind].hint}
              value={comment}
              readOnly={busy}
              onChange={(e) => onChange({ ...draft, comment: e.target.value })}
            />
            {left <= 100 && <p className="sb-hint">{left === 1 ? "1 character left" : `${left} characters left`}</p>}
          </div>
          <div className="sb-field">
            <label className="sb-label" htmlFor="feedback-place">
              Where in StudyBuddy?
            </label>
            <Select id="feedback-place" value={place} options={placeNames(words)} disabled={busy} onChange={(value) => onChange({ ...draft, place: value as FeedbackPlace })} />
          </div>
        </div>
      )}

      {kind && (
        <label className="fb-share">
          <input type="checkbox" className="sb-check" checked={share} disabled={busy} onChange={(e) => onChange({ ...draft, share: e.target.checked })} />
          <span>
            <strong>Share my profile</strong> so we can get back to you
          </span>
        </label>
      )}
      <p className="fb-private" aria-live="polite">
        <Icon name="shield" size={18} />
        <span>
          {share ? "Your name and email are shared too." : "Your profile isn\u2019t shared. Only your feedback is."}
        </span>
      </p>

      {error && (
        <p className="sb-hint sb-hint-error" role="alert">
          <Icon name="alert" size={14} />
          {error}
        </p>
      )}
      {kind && (
        <div className="fb-actions sb-sheet-actions">
          <Button type="submit" fullWidth className="sb-sheet-main" disabled={busy}>
            {busy ? "Sending\u2026" : "Send feedback"}
          </Button>
        </div>
      )}
    </form>
  );
}

/** It arrived: Buddy answers in his own way for each type. Without him the title says it alone. */
function Thanks({ kind, onDone }: { kind: FeedbackKind; onDone: () => void }) {
  const [pref] = useBuddyPreference();
  const { mood, act, says } = KINDS[kind];
  return (
    <div className="fb-thanks">
      {pref !== "hidden" && (
        <div className="fb-buddy">
          {pref === "show" && <p className="fb-says">{says}</p>}
          <Buddy size={120} mood={mood} action={act} />
        </div>
      )}
      <Button variant="soft" fullWidth data-autofocus onClick={onDone}>
        Done
      </Button>
    </div>
  );
}
