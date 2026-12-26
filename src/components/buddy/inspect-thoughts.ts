/**
 * What Buddy thinks while he inspects something with his specs on: a random, slightly fussy thought that fits
 * what he is standing on. Shown in a thought cloud, not a speech bubble (see BuddyRoamer).
 */

type Kind =
  | "button"
  | "field"
  | "heading"
  | "timer"
  | "revision"
  | "syllabus"
  | "calendar"
  | "goal"
  | "analysis"
  | "streak"
  | "room"
  | "settings"
  | "table"
  | "form"
  | "chip"
  | "card";

const THOUGHTS: Record<Kind | "any", string[]> = {
  any: [
    "Hmm. This one\u2019s a pixel off.",
    "Who left this here?",
    "Ugh, a smudge. Right there.",
    "Dusty. Very dusty.",
    "I\u2019d have aligned this better.",
    "Is this level? It\u2019s not level.",
    "Tsk. Somebody needs a tidy.",
    "Fingerprints. Everywhere.",
    "I\u2019m not judging. I\u2019m inspecting. Loudly.",
    "Who designed this? Oh. Hmm.",
    "Squint harder, Buddy\u2026",
    "Smells like procrastination.",
  ],
  button: [
    "Press me, press me\u2026 so needy.",
    "Shinier than it needs to be.",
    "This button has seen things.",
    "One click and it\u2019s all over.",
    "Who keeps poking this?",
    "Rounded corners. How fancy.",
  ],
  field: [
    "An empty box. Fill it, maybe?",
    "Typos lurk in here. I can feel it.",
    "Blinking cursor, judging us both.",
    "Write neatly, please.",
  ],
  heading: [
    "Big letters. Big ego.",
    "This title could use a comma.",
    "Bold. Very bold. Too bold?",
    "Reads well. I\u2019ll allow it.",
  ],
  timer: [
    "Tick, tock. I\u2019m counting too.",
    "Clocks make me nervous.",
    "Is it fast? It feels fast.",
    "Who\u2019s watching who here?",
    "Twenty-five minutes. Allegedly.",
  ],
  revision: [
    "Forgetting curve. Spooky stuff.",
    "Revise now, thank me later.",
    "Overdue? Tsk tsk tsk.",
    "Round three already? Hmm.",
    "Memories, filed and labelled.",
  ],
  syllabus: [
    "So many chapters. So little snack time.",
    "Mastered? Prove it.",
    "This topic\u2019s been waiting a while.",
    "Ticked boxes. Very satisfying.",
    "Chapter count: way too many.",
  ],
  calendar: [
    "Who booked Saturday?",
    "Days, days, days. Busy, busy.",
    "Plans look nice. Do them.",
    "A free slot? Suspicious.",
    "Tomorrow-you is going to be busy.",
  ],
  goal: [
    "That goal looks ambitious.",
    "Almost there? Don\u2019t slack.",
    "Big goal. I like it. Nervously.",
  ],
  analysis: [
    "Tall bars, short bars. I like them all.",
    "Yes, I measured these twice.",
    "Numbers in my pages? How modern.",
    "This one leans. Or do I?",
  ],
  streak: [
    "One flame, many good days.",
    "Is it hot in here? Oh, the flame.",
    "Streaks are fragile. Like me.",
  ],
  room: [
    "Everyone\u2019s studying. Are you?",
    "So many desks. Which one has snacks?",
    "Quiet room. Shh.",
  ],
  settings: [
    "So many switches. Don\u2019t touch mine.",
    "Medium size suits me best.",
    "Dark mode? Fancy.",
  ],
  table: [
    "Rows and rows. My eyes.",
    "Neat columns. Mostly.",
    "Who sorted this? Not me.",
  ],
  form: [
    "Paperwork. My favourite. Not.",
    "Fill it in properly, okay?",
  ],
  chip: [
    "Tiny label, big opinions.",
    "So small. So important.",
  ],
  card: [
    "Corners look sharp. Ish.",
    "This card needs a wipe.",
    "Hmm, what\u2019s inside\u2026",
    "Pretty card. A bit crowded.",
  ],
};

const TOPICS: [Kind, RegExp][] = [
  ["analysis", /\ban-focus\b/],
  ["timer", /\b(timer|focus|pomodoro|break|restart)\b/i],
  ["revision", /\b(revision|revise|overdue|due)\b/i],
  ["syllabus", /\b(syllabus|chapter|topic|mastered|subject)\b/i],
  ["calendar", /\b(calendar|schedule|monday|tuesday|wednesday|thursday|friday|saturday|sunday|week)\b/i],
  ["goal", /\bgoal\b/i],
  ["streak", /\bstreak\b/i],
  ["room", /\b(room|live|camera)\b/i],
  ["settings", /\b(settings|appearance|alarm|theme)\b/i],
];

function kindOf(el: Element): Kind | null {
  const tag = el.tagName;
  const classes = typeof el.className === "string" ? el.className : "";
  if (tag === "BUTTON" || el.getAttribute("role") === "button") return "button";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return "field";
  if (/^H[1-3]$/.test(tag)) return "heading";
  if (/chip/.test(classes)) return "chip";
  const text = (el.textContent ?? "").slice(0, 400);
  for (const [kind, re] of TOPICS) if (re.test(`${classes} ${text}`)) return kind;
  if (tag === "TABLE") return "table";
  if (tag === "FORM") return "form";
  return /card|panel|strip/.test(classes) || tag === "SECTION" || tag === "ARTICLE" ? "card" : null;
}

const recent: string[] = [];

/** A random thought about the element he is inspecting, never one of the last few he had. */
export function inspectThought(el: Element | null): string {
  const kind = el ? kindOf(el) : null;
  // Mostly about what he is on; now and then just general fussiness.
  const pool = kind && Math.random() < 0.75 ? THOUGHTS[kind] : THOUGHTS.any;
  const fresh = pool.filter((t) => !recent.includes(t));
  const list = fresh.length ? fresh : pool;
  const thought = list[Math.floor(Math.random() * list.length)];
  recent.push(thought);
  if (recent.length > 6) recent.shift();
  return thought;
}
