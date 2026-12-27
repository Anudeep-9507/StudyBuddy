"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Buddy } from "@/components/buddy/Buddy";
import { useAimWords } from "@/components/shell/useAimWords";
import { useViewer } from "@/components/shell/ViewerProvider";
import { Button, Icon, Modal, Skeleton, type IconName } from "@/components/ui";
import { loadWeekCard } from "@/lib/share/actions";
import type { ShareCard } from "@/lib/share/card";
import { CARD_HEIGHT, CARD_WIDTH, drawCard } from "@/lib/share/draw";
import { deviceOf, install, useCanInstall, type Device } from "@/lib/share/install";
import { inviteText, siteLink, whatsApp } from "@/lib/share/site";
import type { ShareRequest } from "@/lib/share/store";
import { reach } from "@/lib/study-loop/reach";
import "./share.css";

interface Common {
  /** They shared, copied, saved or bookmarked. */
  onDone: () => void;
  onClose: (done: boolean) => void;
}

/** The share windows: a picture of their focus, an invite to send, and how to keep StudyBuddy close. */
export function ShareDialog({ request, onDone, onClaim, onClose }: Common & { request: ShareRequest; onClaim: () => void }) {
  const done = useRef(false);
  const common: Common = {
    onDone: () => {
      done.current = true;
      onDone();
    },
    onClose: () => onClose(done.current),
  };
  if (request.kind === "stats") return <Picture card={request.card} {...common} />;
  if (request.kind === "keep") return <Keep claimed={request.claimed ?? false} onClaim={onClaim} {...common} />;
  return <Invite kind={request.kind} {...common} />;
}

/** True when the phone or browser has a share menu of its own that takes this. */
const canShare = (data: ShareData) => typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare(data));

/** The browser's share menu. False when it was closed without choosing. */
async function share(data: ShareData): Promise<boolean> {
  try {
    await navigator.share(data);
    return true;
  } catch (e) {
    if ((e as Error).name === "AbortError") return false;
    throw e;
  }
}

function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="sb-hint sb-hint-error">
      <Icon name="alert" size={14} />
      {children}
    </p>
  );
}

// ----------------------------------------------------------------------------- the picture

function Picture({ card: given, onDone, onClose }: Common & { card?: ShareCard }) {
  const w = useAimWords();
  const buddy = useRef<HTMLDivElement>(null);
  const [card, setCard] = useState(given ?? null);
  const [subjects, setSubjects] = useState(false);
  const [picture, setPicture] = useState<{ file: File; url: string } | null>(null);
  const [did, setDid] = useState<"copied" | "saved" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (given) return;
    let live = true;
    void reach(loadWeekCard()).then((read) => {
      if (!live) return;
      if (read.ok) setCard(read.card);
      else setError(read.error);
    });
    return () => {
      live = false;
    };
  }, [given]);

  useEffect(() => {
    if (!card) return;
    let live = true;
    let url: string | null = null;
    drawCard(card, { subjects, buddy: buddy.current?.querySelector("svg") ?? null }).then(
      (blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setPicture({ file: new File([blob], "studybuddy.png", { type: "image/png" }), url });
      },
      () => live && setError("The picture couldn\u2019t be made in this browser."),
    );
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [card, subjects]);

  const act = async (what: () => Promise<boolean>, said: "copied" | "saved" | null, failed: string) => {
    setError(null);
    try {
      if (!(await what())) return;
      setDid(said);
      onDone();
      if (!said) onClose(true);
    } catch {
      setError(failed);
    }
  };
  const save = () =>
    act(
      async () => {
        const a = document.createElement("a");
        a.href = picture!.url;
        a.download = "studybuddy.png";
        a.click();
        return true;
      },
      "saved",
      "Saving didn\u2019t work. Hold or right-click the picture to save it.",
    );
  const copy = () =>
    act(
      async () => {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": picture!.file })]);
        return true;
      },
      "copied",
      "Your browser didn\u2019t allow copying. Save the picture instead.",
    );
  const files = picture && { files: [picture.file], text: `Come study with us: ${siteLink()}` };
  const native = !!files && canShare(files);
  const copies = typeof ClipboardItem !== "undefined";

  return (
    <Modal open className="sh-modal" size="sm" title={given ? "Share your progress" : "Share your week"} description="Your name isn&rsquo;t on it." onClose={() => onClose(false)}>
      <div className="sh-form">
        <div className="sh-picture" style={{ aspectRatio: `${CARD_WIDTH} / ${CARD_HEIGHT}` }}>
          {picture && card ? (
            // eslint-disable-next-line @next/next/no-img-element -- drawn here in the browser, so there is nothing to optimise
            <img src={picture.url} alt={`${card.title}, ${card.when}: ${card.facts.join(", ") || "focus time"}`} />
          ) : (
            !error && <Skeleton lines={3} label="Drawing your picture" />
          )}
        </div>
        {/* The one that is copied onto the picture. */}
        <div ref={buddy} className="sh-model" aria-hidden="true">
          <Buddy mood="cheer" size={120} />
        </div>
        {!!card?.subjects.length && (
          <label className="sh-check">
            <input type="checkbox" className="sb-check" checked={subjects} onChange={(e) => setSubjects(e.target.checked)} />
            Show my {w.subject.many}
          </label>
        )}
        {error && <Problem>{error}</Problem>}
        <div className="sh-actions sb-sheet-actions">
          {native && (
            <Button fullWidth data-autofocus className="sb-sheet-main" icon="share" onClick={() => void act(() => share(files), null, "Sharing didn\u2019t work. Save the picture instead.")}>
              Share
            </Button>
          )}
          {!native && copies && (
            <Button fullWidth data-autofocus className="sb-sheet-main" icon={did === "copied" ? "check" : "copy"} disabled={!picture} onClick={() => void copy()}>
              {did === "copied" ? "Copied. Paste it in a chat" : "Copy picture"}
            </Button>
          )}
          <Button fullWidth variant="soft" className="sb-sheet-main" icon={did === "saved" ? "check" : "download"} disabled={!picture} onClick={() => void save()}>
            {did === "saved" ? "Saved" : "Save picture"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- the invite

function Invite({ kind, onDone, onClose }: Common & { kind: "mate" | "tell" }) {
  const { username } = useViewer();
  const [words, setWords] = useState(() => inviteText(kind, username));
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link] = useState(siteLink);
  const text = `${words.trim()}\n${link}`.trim();
  const native = canShare({ text });

  const copy = async () => {
    setError(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onDone();
    } catch {
      setError("Your browser didn\u2019t allow copying. Select the message and copy it yourself.");
    }
  };
  const send = async () => {
    setError(null);
    try {
      if (!(await share({ text }))) return;
      onDone();
      onClose(true);
    } catch {
      setError("Sharing didn\u2019t work. Copy the message instead.");
    }
  };

  return (
    <Modal
      open
      className="sh-modal"
      size="sm"
      title={kind === "mate" ? "Invite a friend to study" : "Tell a friend"}
      description={kind === "mate" ? "Once they add you, you can sit in a study room together." : "Change the words if you like. The link goes along."}
      onClose={() => onClose(false)}
    >
      <div className="sh-form">
        <div className="sh-message">
          <label className="sr-only" htmlFor="share-message">
            Message
          </label>
          <textarea
            id="share-message"
            className="sb-input"
            rows={4}
            maxLength={500}
            value={words}
            onChange={(e) => {
              setWords(e.target.value);
              setCopied(false);
            }}
          />
          <p className="sh-link">{link}</p>
        </div>
        {error && <Problem>{error}</Problem>}
        <div className="sh-actions sb-sheet-actions">
          <a data-autofocus className="sb-btn sb-btn-primary sb-btn-md sb-btn-full sb-sheet-main" href={whatsApp(text)} target="_blank" rel="noopener noreferrer" onClick={onDone}>
            <Icon name="message-circle" size={18} />
            Send on WhatsApp
          </a>
          <div className="sh-pair">
            <Button fullWidth variant="soft" icon={copied ? "check" : "copy"} onClick={() => void copy()}>
              {copied ? "Copied" : "Copy"}
            </Button>
            {native && (
              <Button fullWidth variant="soft" icon="share" onClick={() => void send()}>
                More
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- keeping it close

const STEPS: Record<Device, { icon: IconName; text: ReactNode }[]> = {
  iphone: [
    { icon: "share", text: <>Tap <b>Share</b> in your browser&rsquo;s bar.</> },
    { icon: "plus", text: <>Choose <b>Add to Home Screen</b>.</> },
    { icon: "check", text: <>Tap <b>Add</b>. I&rsquo;ll be right there with your apps.</> },
  ],
  android: [
    { icon: "more", text: <>Open your browser&rsquo;s <b>menu</b>, the three dots.</> },
    { icon: "plus", text: <>Choose <b>Add to Home screen</b> or <b>Install app</b>.</> },
    { icon: "check", text: <>Confirm. I&rsquo;ll be right there with your apps.</> },
  ],
  mac: [
    { icon: "bookmark", text: <>Press <kbd>&#8984;</kbd> <kbd>D</kbd> to bookmark this page.</> },
    { icon: "pin", text: <>Or right-click this tab and choose <b>Pin</b>, and I stay at the front.</> },
  ],
  computer: [
    { icon: "bookmark", text: <>Press <kbd>Ctrl</kbd> <kbd>D</kbd> to bookmark this page.</> },
    { icon: "pin", text: <>Or right-click this tab and choose <b>Pin</b>, and I stay at the front.</> },
  ],
};

/** The page can't see bookmarks, so they look themselves before Buddy stops asking. */
const LOOK: Record<Device, string> = {
  iphone: "Look at your home screen. Am I there?",
  android: "Look at your home screen. Am I there?",
  mac: "Look at your bookmarks or pinned tabs. Am I there?",
  computer: "Look at your bookmarks or pinned tabs. Am I there?",
};

function Keep({ claimed, onClaim, onDone, onClose }: Common & { /** They said so before, and haven't confirmed it. */ claimed: boolean; onClaim: () => void }) {
  const canInstall = useCanInstall();
  const [device] = useState(() => deviceOf(navigator.userAgent, navigator.maxTouchPoints));
  const [step, setStep] = useState<"how" | "check" | "kept">(claimed ? "check" : "how");
  const claim = () => {
    setStep("check");
    onClaim();
  };
  const keep = () => {
    setStep("kept");
    onDone();
  };

  // The browser does the bookmarking; the keys only say that it was asked to.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (step === "how" && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") claim();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // The browser itself says whether it was installed.
  const add = async () => {
    if (await install().catch(() => false)) keep();
  };
  return (
    <Modal open className="sh-modal" size="sm" title="Keep StudyBuddy close" description="Your plan, one tap away next time." onClose={() => onClose(step === "kept")}>
      <div className="sh-form">
        <div className="sh-buddy">
          <p className="sh-says" aria-live="polite">
            {step === "kept" ? "A bookmark, for me? I\u2019m honoured." : step === "check" ? LOOK[device] : "Books love bookmarks. Just saying."}
          </p>
          <Buddy size={104} mood={step === "kept" ? "love" : step === "check" ? "curious" : "happy"} />
        </div>
        {step === "how" && (
          <ol className="sh-steps">
            {STEPS[device].map((s) => (
              <li key={s.icon}>
                <span className="sh-step-icon">
                  <Icon name={s.icon} size={18} />
                </span>
                <span>{s.text}</span>
              </li>
            ))}
          </ol>
        )}
        <div key={step} className="sh-actions sb-sheet-actions">
          {step === "how" && canInstall && (
            <Button fullWidth className="sb-sheet-main" icon="download" onClick={() => void add()}>
              Add it for me
            </Button>
          )}
          {step === "how" && (
            <Button fullWidth data-autofocus className="sb-sheet-main" variant={canInstall ? "soft" : "primary"} onClick={claim}>
              I&rsquo;ve added it
            </Button>
          )}
          {step === "check" && (
            <>
              <Button fullWidth autoFocus className="sb-sheet-main" icon="check" onClick={keep}>
                Yes, it&rsquo;s there
              </Button>
              <Button fullWidth variant="soft" className="sb-sheet-main" onClick={() => setStep("how")}>
                No, show me how
              </Button>
            </>
          )}
          {step === "kept" && (
            <Button fullWidth autoFocus className="sb-sheet-main" onClick={() => onClose(true)}>
              Done
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
