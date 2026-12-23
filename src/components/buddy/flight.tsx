"use client";

import { createRoot, type Root } from "react-dom/client";
import { playFly } from "@/lib/buddy-sounds";
import { Buddy } from "./Buddy";

/**
 * Buddy flying from one screen to the next on his head copter: introduction to sketchpad, last question to the tour,
 * tour to his perch on the page. He hangs on the body, outside every page, so a page change doesn't interrupt him.
 * While he is up, `data-buddy-aloft` on <html> hides the Buddies who are waiting for him to land (buddy.css).
 */
interface Spot {
  x: number;
  y: number;
  w: number;
}
interface Flight {
  host: HTMLElement;
  mover: HTMLElement;
  bob: HTMLElement;
  root: Root;
  at: Spot;
  /** The stretch he is on now. */
  leg: Promise<void>;
  landing?: Promise<void>;
  giveUp: number;
}

/** Drawn at this size and scaled to fit whoever he takes over from. */
const SIZE = 160;
/** He never stays up longer than this, whatever became of the page he was heading for. */
const GIVE_UP_MS = 6000;
const GIVE_UP_COVERED_MS = 30_000;

let flight: Flight | null = null;

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));
const pose = (s: Spot) => `translate(${s.x}px, ${s.y}px) scale(${s.w / SIZE})`;

export function spotOf(el: Element): Spot {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width };
}
export const isBuddyAloft = () => flight !== null;

async function glide(f: Flight, to: Spot, ms: number) {
  const from = f.at;
  f.at = to;
  f.mover.style.transform = pose(to);
  const lean = Math.sign(Math.round(to.x - from.x)) * 12;
  f.bob.animate([{ transform: "none" }, { transform: `translateY(-46px) rotate(${lean}deg)`, offset: 0.45 }, { transform: "none" }], { duration: ms, easing: "ease-in-out" });
  await f.mover.animate([{ transform: pose(from) }, { transform: pose(to) }], { duration: ms, easing: "cubic-bezier(.45, .05, .25, 1)" }).finished.catch(() => undefined);
}

function end(f: Flight) {
  if (flight !== f) return;
  flight = null;
  window.clearTimeout(f.giveUp);
  delete document.documentElement.dataset.buddyAloft;
  f.host.remove();
  f.root.unmount();
}

/**
 * Takes off from `from`. A cover hides the page behind him: `night` carries on from the dark first scene, `say` puts
 * him in the middle of the screen with a line until the next page is ready for him.
 */
export function liftBuddy(from: Spot, cover?: { night?: boolean; say?: string }) {
  if (flight) end(flight);
  const calm = still();
  if (calm && !cover?.say) return;
  const host = document.createElement("div");
  host.className = "bd-flight";
  if (cover) {
    const sheet = host.appendChild(document.createElement("div"));
    sheet.className = cover.night ? "bd-flight-cover is-night" : "bd-flight-cover";
    if (cover.say) {
      const line = sheet.appendChild(document.createElement("p"));
      line.setAttribute("role", "status");
      line.textContent = cover.say;
    }
  }
  const mover = host.appendChild(document.createElement("div"));
  mover.className = "bd-flight-buddy";
  mover.setAttribute("aria-hidden", "true");
  mover.style.transform = pose(from);
  const bob = mover.appendChild(document.createElement("div"));
  const root = createRoot(bob);
  root.render(<Buddy size={SIZE} mood="happy" action="leap" />);
  document.body.appendChild(host);
  document.documentElement.dataset.buddyAloft = "true";

  const f: Flight = { host, mover, bob, root, at: from, leg: Promise.resolve(), giveUp: 0 };
  f.giveUp = window.setTimeout(() => end(f), cover?.say ? GIVE_UP_COVERED_MS : GIVE_UP_MS);
  flight = f;
  playFly();
  if (cover?.say) {
    f.leg = glide(f, { x: (window.innerWidth - SIZE) / 2, y: window.innerHeight * 0.42 - SIZE / 2, w: SIZE }, calm ? 0 : 800);
  }
}

/** Brings him down on whatever `find` finds, and resolves when that Buddy can take over. At once if he isn't up. */
export function landBuddy(find: () => Element | null | undefined, ms = 950): Promise<void> {
  if (!flight) return Promise.resolve();
  return (flight.landing ??= descend(flight, find, ms));
}
async function descend(f: Flight, find: () => Element | null | undefined, ms: number) {
  await f.leg;
  let el = find();
  for (let i = 0; i < 10 && !el; i++) {
    await wait(60);
    el = find();
  }
  f.host.classList.add("is-clearing");
  if (el && !still()) {
    if (f.host.querySelector(".bd-flight-cover:not(.is-night)")) playFly();
    await glide(f, spotOf(el), ms);
  }
  end(f);
}
