---
version: alpha
name: StudyBuddy
description: Calm, warm and focused design system for StudyBuddy, a study progress tracker with streaks, revision, a focus timer, accountability groups, live study rooms and Buddy, a living book mascot.
colors:
  # Top-level colours are the light-theme values. Theme-specific sets are under light and dark.
  primary: "#1e5fd4"
  on-primary: "#ffffff"
  surface: "#ffffff"
  on-surface: "#10223d"
  light:
    surface-100: "#ffffff"
    surface-200: "#f4f8fd"
    ink: "#10223d"
    ink-muted: "#4a5d78"
    border: "#d6e2f0"
    primary: "#1e5fd4"
    primary-deep: "#163f8f"
    on-primary: "#ffffff"
    primary-tint: "#dbe9fb"
    sky: "#7fb2f0"
    streak: "#f29d38"
    on-streak: "#10223d"
    success: "#17784e"
    danger: "#c63a3a"
  dark:
    surface-100: "#0e1726"
    surface-200: "#152238"
    ink: "#eaf1fb"
    ink-muted: "#a3b3c9"
    border: "#2a3a55"
    primary: "#6ea4f5"
    primary-deep: "#9cc2fa"
    on-primary: "#0e1726"
    primary-tint: "#1d3560"
    sky: "#3d6aa8"
    streak: "#f5a94e"
    on-streak: "#10223d"
    success: "#4cc48a"
    danger: "#f07a7a"
  buddy:
    # Mascot only, identical in both themes. Never use for UI.
    body: "#6a9cf8"
    shade: "#3e70e0"
    page: "#ffffff"
    face: "#0b1230"
    spark: "#fcc94a"
typography:
  display:
    fontFamily: Plus Jakarta Sans
    fontSize: 40px
    fontWeight: 800
    lineHeight: 48px
    letterSpacing: -0.5px
  headline:
    fontFamily: Plus Jakarta Sans
    fontSize: 36px
    fontWeight: 500
    lineHeight: 44px
    letterSpacing: -0.5px
  timer:
    fontFamily: Plus Jakarta Sans
    fontSize: 72px
    fontWeight: 800
    lineHeight: 72px
    letterSpacing: -2px
    fontFeature: '"tnum" 1'
  stat:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: 800
    lineHeight: 36px
  h1:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: 800
    lineHeight: 36px
  h2:
    fontFamily: Plus Jakarta Sans
    fontSize: 20px
    fontWeight: 700
    lineHeight: 28px
  body:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
  body-strong:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: 700
    lineHeight: 24px
  caption:
    fontFamily: Plus Jakarta Sans
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
  eyebrow:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 1.2px
rounded:
  sm: 8px
  md: 12px
  lg: 20px
  full: 999px
spacing:
  space-1: 4px
  space-2: 8px
  space-4: 16px
  space-6: 24px
  space-8: 32px
  space-12: 48px
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  bubble-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: ease-out
  live-pulse:
    duration: 1600ms
    delay: 0ms
    timingFunction: ease-in-out
  buddy-breathe:
    duration: 2600ms
    delay: 0ms
    timingFunction: ease-in-out
  buddy-fidget:
    duration: 1200ms
    delay: 0ms
    timingFunction: ease-in-out
  buddy-walk-step:
    duration: 500ms
    delay: 0ms
    timingFunction: ease-in-out
components:
  button-primary:
    backgroundColor: "{colors.light.primary}"
    textColor: "{colors.light.on-primary}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.md}"
    height: 40px
    padding: 0 16px
  button-primary-hover:
    backgroundColor: "{colors.light.primary-deep}"
  button-soft:
    backgroundColor: "{colors.light.primary-tint}"
    textColor: "{colors.light.primary}"
    rounded: "{rounded.md}"
    height: 40px
    padding: 0 16px
  button-ghost:
    backgroundColor: transparent
    textColor: "{colors.light.primary}"
    rounded: "{rounded.md}"
    height: 40px
    padding: 0 16px
  button-ghost-hover:
    backgroundColor: "{colors.light.primary-tint}"
  button-danger:
    backgroundColor: transparent
    textColor: "{colors.light.danger}"
    rounded: "{rounded.md}"
    height: 40px
    padding: 0 16px
  button-sm:
    rounded: "{rounded.sm}"
    height: 32px
    padding: 0 12px
  input:
    backgroundColor: "{colors.light.surface-100}"
    textColor: "{colors.light.ink}"
    rounded: "{rounded.sm}"
    height: 40px
    padding: 0 12px
  card:
    backgroundColor: "{colors.light.surface-100}"
    rounded: "{rounded.lg}"
    padding: 16px
  focus-timer:
    backgroundColor: "{colors.light.ink}"
    textColor: "{colors.light.surface-100}"
    rounded: "{rounded.lg}"
    padding: 24px
  focus-timer-digits:
    typography: "{typography.timer}"
  agenda-item-open:
    backgroundColor: "{colors.light.primary-tint}"
    rounded: "{rounded.md}"
    padding: 10px 12px
  chip:
    rounded: "{rounded.full}"
    height: 24px
    padding: 0 10px
  live-badge:
    backgroundColor: "{colors.light.danger}"
    textColor: "{colors.light.surface-100}"
    rounded: "{rounded.full}"
    height: 24px
    padding: 0 10px
  streak-badge:
    backgroundColor: "{colors.light.streak}"
    textColor: "{colors.light.on-streak}"
    rounded: "{rounded.full}"
    height: 24px
    padding: 0 10px
  avatar-md:
    backgroundColor: "{colors.light.primary-tint}"
    textColor: "{colors.light.primary}"
    rounded: "{rounded.full}"
    size: 40px
  dialog:
    backgroundColor: "{colors.light.surface-100}"
    rounded: "{rounded.lg}"
    padding: 24px
    width: 400px
  toast:
    backgroundColor: "{colors.light.surface-100}"
    rounded: "{rounded.md}"
    padding: 12px 16px
    width: 420px
  speech-bubble:
    backgroundColor: "{colors.light.surface-100}"
    textColor: "{colors.light.ink}"
    rounded: 16px
    padding: 10px 14px
    width: 220px
  buddy:
    size: 96px
---

## Overview

StudyBuddy is a study progress tracker for students: a study tracker for the syllabus, spaced revision, a focus timer, a daily planner, accountability with friends and small groups, live study rooms, and progress with streaks. The product should feel **calm, warm and focused**, like a quiet desk with a friend beside you, not a game screaming for attention. It should look premium but not luxurious, minimal without being empty, academic without looking like a school management system, and friendly without becoming childish or gamified. It has to suit both casual learners and serious competitive-exam aspirants.

**Brand assets.** The logo is the StudyBuddy app icon: a navy rounded tile with a smiling light-blue open book and three amber sparks. There's no wordmark yet, so set "StudyBuddy" beside the icon in Plus Jakarta Sans 800, in `ink` or `primary`. The book in the logo is also **Buddy**, the product's living mascot (see Components).

### MVP scope

Build only these seven capabilities:

1. **Study tracker:** subjects, chapters, topics, subtopics and syllabus coverage.
2. **Revision:** a revision calendar with due, upcoming and completed revisions.
3. **Study sessions:** stopwatch, Pomodoro, custom timers, breaks and alarms.
4. **Daily planner:** to-dos, study targets and task scheduling.
5. **Accountability:** friends, small study groups, shared progress and study commitments.
6. **Live study rooms:** public or private co-study rooms with avatars, desk notes and one shared focus timer. No audio or video.
7. **Progress and streaks:** consistency, daily goals, weekly summaries and revision performance.

**Out of scope for the MVP:** AI tutors, note-taking beyond a one-line task note, badges, XP, levels, coins or any virtual currency, leaderboards and rankings, streak multipliers, likes, comments, reactions, public profiles and activity feeds.

### UX principles

- **Starting is one tap.** Start on the next agenda block or on a due revision opens the timer with the subject and topic already filled in.
- **Done flows everywhere.** Marking a topic done updates its chapter's and subject's coverage and schedules its revisions. Confirm it with a Toast; don't ask first.
- **Revision is never hidden.** Due revisions sit on Today. Overdue ones are flagged, but grouped and collapsed.
- **Less on screen.** If a number doesn't change what the student does next, leave it off Today.
- **Predictable navigation.** Five destinations (Today, Syllabus, Revision, Planner, Rooms), the same on every screen size.
- **Casual and serious.** Defaults suit a casual learner (a goal, a timer, a few topics). Exam aspirants get depth one level down: full syllabus trees, revision rounds and custom timers.
- **Accessible by default.** Text at 4.5:1 or more in both themes, meaning never carried by colour alone, visible focus, reduced motion respected, and comfortable touch sizes.

## Colors

The palette is blue and white with one warm note. Light is the default theme; dark is for late-night study. Every UI colour has a light and a dark value (`colors.light.*` and `colors.dark.*`). Implement them as CSS variables named after the token (`--surface-100`, `--primary`…), switched by `data-theme="light" | "dark"` on `<html>`, and never hard-code a hex in a component.

| token | light | dark | use |
| --- | --- | --- | --- |
| `surface-100` | #ffffff | #0e1726 | Page background and card faces; the default ground for `ink` |
| `surface-200` | #f4f8fd | #152238 | App shells, grouped lists, small panels, hover rows |
| `ink` | #10223d | #eaf1fb | Primary text and headings (10:1 or more on every surface) |
| `ink-muted` | #4a5d78 | #a3b3c9 | Captions, timestamps, helper text; also input and checkbox borders (3:1) |
| `border` | #d6e2f0 | #2a3a55 | Hairline dividers and card outlines; decorative only, never a control's only edge |
| `primary` | #1e5fd4 | #6ea4f5 | The single action colour: primary buttons, links, focus rings, active tabs, filled beads |
| `primary-deep` | #163f8f | #9cc2fa | Hover and pressed state of primary (darker in light, lighter in dark) |
| `on-primary` | #ffffff | #0e1726 | Text and icons on `primary` and `primary-deep` fills |
| `primary-tint` | #dbe9fb | #1d3560 | Soft buttons, selected rows, chips, highlights, the open agenda block |
| `sky` | #7fb2f0 | #3d6aa8 | Decoration, empty beads, progress tracks; never text, never the only cue |
| `streak` | #f29d38 | #f5a94e | Streak flame, streak badge, celebrations; fill only |
| `on-streak` | #10223d | #10223d | Text and icons on a `streak` fill (never `ink`, which turns light in dark) |
| `success` | #17784e | #4cc48a | Done, on track; always with a check icon or a word |
| `danger` | #c63a3a | #f07a7a | Overdue, errors, destructive actions, the Live badge fill; always with an icon or a word |

**Mascot colours** (`colors.buddy.*`): `body` #6a9cf8, `shade` #3e70e0, `page` #ffffff, `face` #0b1230, `spark` #fcc94a. They are identical in both themes so Buddy always matches the logo. Use them for Buddy only.

**Contrast rules.**

- Body text is `ink` on `surface-100`, `surface-200` or `primary-tint`. Secondary text is `ink-muted`. Every text pair above reaches 4.5:1 in both themes.
- `primary` as text reads on `surface-100`, `surface-200` and `primary-tint`. On a `primary` fill, use `on-primary`.
- Text on `danger` fill is `surface-100`. Never put text on `sky`.
- Control edges (inputs, checkboxes, outline buttons) use `ink-muted`, `primary` or `danger` to reach 3:1. `border` is for decoration.
- **Focus ring:** a solid 2px `primary` outline, offset 2px, on every interactive element (5.4:1 or more on both surfaces, both themes). Inside the dark focus slab, the ring is `surface-100`.

## Typography

One family: **Plus Jakarta Sans** (Google Fonts; in Next.js load it with `next/font/google`, weights 400, 500, 600, 700 and 800). Fallback stack: `"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif`.

| style | size / line | weight | use |
| --- | --- | --- | --- |
| `display` | 40 / 48, -0.5px | 800 | Onboarding and empty-state headlines; one per screen |
| `headline` | 36 / 44, -0.5px | 500 | The dashboard's commitment sentence and editorial lead lines; facts inside it in 800. 26 / 34 under 720px |
| `timer` | 72 / 72, -2px | 800 | Focus timer digits only, tabular numbers. 56 / 56 under 720px |
| `stat` | 32 / 36 | 800 | Big numbers on the Progress screen only, never on Today |
| `h1` | 28 / 36 | 800 | Screen titles |
| `h2` | 20 / 28 | 700 | Section and card titles |
| `body` | 16 / 24 | 400 | Reading text, task names, messages |
| `body-strong` | 16 / 24 | 700 | Button labels and emphasis |
| `caption` | 13 / 18 | 600 | Timestamps, due dates, helper text, chips; usually `ink-muted` |
| `eyebrow` | 12 / 16, 1.2px | 700 | Uppercase section labels on the dashboard, in `ink-muted`; never sentences |

**The editorial voice.** The contrast between a medium-weight sentence (`headline`, 500) and heavy facts inside it (800) is the system's signature typography. Times and numbers in lists and timers use tabular figures (`font-variant-numeric: tabular-nums`).

## Layout

Spacing steps: `space-1` 4px, `space-2` 8px, `space-4` 16px, `space-6` 24px, `space-8` 32px, `space-12` 48px. Card padding is `space-4` on mobile and `space-6` from 640px. Gaps between page sections are `space-8`, and between dashboard zones on desktop `space-12`. Generous whitespace is part of the look, not left-over space.

Breakpoints: **desktop** 1100px and up, **tablet** 720 to 1099px, **mobile** under 720px. Touch targets are at least 40px tall; 32px small buttons only inside dense rows, with 8px or more between them.

**Phones (under 768px, where the tab bar shows; Anudeep, 23 Dec 2026).** A phone gets its own layout, not a squeezed desktop. Desktop and tablet stay as drawn.

- The top bar is the page title, streak, bell and avatar. The freezes are in the streak's panel. A page without a tab (Tests, Settings, a note) shows a back arrow instead of the logo.
- Forms, dropdowns and notifications are bottom sheets with a grab handle. Pull the head down, tap outside or press the close button to shut one. The main button stays at the bottom, above the keyboard and the home bar.
- Sizes are a native app's, one step under desktop's (Anudeep, 25 Dec 2026): main buttons and fields 42px, small buttons and filters 34px, badges 24 to 28px, cards 14px of padding, text 15, 14 and 12px. Small controls that stand alone catch a finger a few pixels outside their edge. Typed text stays 16px (smaller makes iPhones zoom in), and nothing scrolls the page sideways. Only rows meant to swipe do: subjects, filters, settings tabs.
- Tables become rows. A calendar day shows up to three dots, and its revisions are listed below the month. Swipe the month to change it.
- While a slot or break runs, the timer comes first on Today.
- Nothing says or does the same thing twice on one screen. Today has one Start button, the timer's; what is due counts on the tabs; links to a screen that has its own tab are left out; an empty study rooms card is not shown.
- A planned slot shows its length and a three-dot sign. Tapping that opens the length, repeat and delete buttons under it.
- Rename and delete buttons on Syllabus wait behind Edit. Every delete still asks first.

### The dashboard: the Desk spread

The Today screen is a study desk, not an analytics dashboard. On desktop it is an open notebook: two pages either side of a 1px `border` **spine**, which echoes the open book in the logo. Maximum width is 1280px, with `space-12` side padding. The grid is `7fr 1px 5fr` with `space-12` column gaps.

- **Top bar:** the logo icon (32px, 9px corners) and "StudyBuddy" in 18px 800; five text tabs (Today, Syllabus, Revision, Planner, Rooms) as pills, with the active one in `primary` on `primary-tint`; then reminders and the user's avatar. **No sidebar.**
- **Left page, today:**
  - **A. Commitment** (DayHeader): the date as an eyebrow, the greeting in `h2` style using `ink-muted`, then the commitment as one `headline` sentence, such as "You've done **2h 05m** of today's **4h**. You're on track." Below it: one bead per committed hour, filling as minutes are studied, a status chip ("On track", "Behind plan", "Goal done") and the streak as a small caption ("12-day streak") with a `streak` flame.
  - **B. Today's plan:** AgendaItems on a vertical timeline. Sessions, revisions and tasks share one timeline. Done blocks are muted, the current block is open in `primary-tint`, and the next block shows a primary Start.
  - **E. This week:** one sentence summary ("**14h 20m** over 6 days, **2h more** than last week."), one SubjectItem per subject with coverage beads, and one insight panel with one action.
- **Right page, the work:**
  - **D. Focus timer:** the FocusTimer slab, the only dark block on the page and its visual anchor. Buddy sits on its top edge.
  - **C. Revision inbox:** today's due topics as slips, overdue topics collapsed into one disclosure line ("2 overdue, review these first"), and upcoming ones as a single caption line.
  - **F. Desk mates:** a GroupPulse, up to three PartnerItems and two or three RoomPreviews, with your group's room first.
- **Counts on the tabs** (Anudeep, 28 Dec 2026), in the top bar and the phone tab bar alike. A small pill on the tab's corner, never a wider tab. Each thing counts on one tab only: Today the slots left today, Syllabus the topics in progress, Revision what is due today, Calendar what is overdue, Rooms friend and study requests and people who reacted. Grey (`border` with `ink`) is how much is on your plate, `primary` waits for you, `danger` is late. No number at zero, and pointing at the tab says what it means. Don't count news that asks nothing of the student.
- **Tablet and mobile:** the spread folds into one column in the order commitment, focus, agenda, revision, progress, desk mates. The spine disappears, and the tabs move to a sticky bottom bar (icon and label, 56px minimum width each). The timer drops to 56px.

**Dashboard rules.** Zones are open sections under an `eyebrow` label with one text link each ("Open planner", "Calendar"), not cards. Only the focus slab and small panels (the insight, the group) get a ground. One primary button per zone, and Start is always one tap from Today. No grids of equal stat tiles, no charts, no more than one progress figure per subject, and no feed. Overdue revisions, upcoming revisions, more partners and the full syllabus sit one tap away, never on the page by default.

## Elevation & Depth

Flat by default: separation comes from grounds (`surface-100` vs `surface-200`) and hairline `border`s, not shadows. Two shadows exist:

- `shadow-card`: light `0 1px 2px rgba(16,34,61,.06), 0 4px 12px rgba(16,34,61,.06)`; dark `0 1px 2px rgba(0,0,0,.4), 0 4px 12px rgba(0,0,0,.3)`. Resting cards on a `surface-200` ground. On `surface-100`, prefer a border.
- `shadow-raised`: light `0 8px 24px rgba(16,34,61,.12)`; dark `0 8px 24px rgba(0,0,0,.5)`. Dialogs, toasts, menus, sheets and Buddy's speech bubbles.

Dialogs sit over a scrim of `rgba(16,34,61,.45)`. No gradients, no glows, no blur.

## Shapes

Soft and rounded throughout: `rounded.sm` (8px) for inputs, checkboxes (6px) and small buttons; `rounded.md` (12px) for buttons, rows and agenda blocks; `rounded.lg` (20px) for cards, the focus slab, dialogs and sheets; `rounded.full` for chips, badges, avatars, tabs and beads.

### Beads: the signature motif

A row of `rounded.full` beads shows anything counted against a commitment: streak days, committed hours, Pomodoro segments, syllabus chapters and group members. Every bead row uses the same three states: **done** (filled `primary`), **part** (`primary-tint` with a 1.5px `primary` edge, optionally part-filled from the left) and **empty** (a 1.5px `sky` ring). Sizes: 6px (xs), 8px (sm), 10px (md) and 14px (lg); "wide" beads are pills (16, 20, 28 or 44px wide) for hours and members. Beads always come with words ("3 of 5 kept today's commitment"), and they replace charts: no pie charts, rings or gauges for the same job.

## Motion & Micro-interaction

Gentle and brief. Colour changes take 150ms ease-out (`motion.state-change`). Speech bubbles and toasts enter in 200ms with a 6px rise (`motion.bubble-enter`). The live dot and loading skeletons pulse opacity 1 → 0.35 over 1.6s (`motion.live-pulse`). In the welcome screens and the tour, the one control to use next wears a soft breathing ring (`.sb-next`), never two at a time. Celebrations are small and once per event. **Everything stops under `prefers-reduced-motion: reduce`**; script-driven motion (Buddy's walking, blinking and fidgets) must check the same setting and listen for it changing.

### Interaction states

Every control uses the same five states:

| state | how it looks |
| --- | --- |
| hover | rows and ghost buttons get a `surface-200` or `primary-tint` ground; filled buttons deepen to `primary-deep` |
| active (pressed) | `primary-deep` fill and a 1px move down (none under reduced motion) |
| selected | `primary-tint` ground with the label in `primary`, plus `aria-pressed`, `aria-current` or `aria-selected` |
| disabled | 50% opacity and a not-allowed cursor; never hidden, so the layout doesn't jump |
| focus | a solid 2px `primary` ring, offset 2px; `surface-100` inside the focus slab |

Actions that appear on hover also appear on keyboard focus, and are always visible on touch screens.

## Voice & Content Strategy

- **Voice:** a supportive study partner. Encouraging, never preachy or guilt-tripping. Address the student as "you".
- **Plain and short.** Lead with the action: "Start session", "Add deadline", "Join live".
- **Celebrate progress, not perfection.** "3 days in a row. Nice." beats "Don't break your streak!". When a streak ends: "Start a new streak today", never "You failed".
- **Deadlines are facts.** "Due Fri, 5:00 PM", "Overdue by 1 day". No alarmist copy, no exclamation marks.
- **Errors say how to fix it:** "That date does not exist. Pick another day."
- **Empty states** say what will appear and the next step: "Nothing to revise today. Your next one is Vectors, tomorrow." An empty filter or search says which one it was and has a button back. Buddy waves once at a page with nothing on it yet (`useEmptyPage`).
- Sentence case everywhere, including buttons and headings. Numbers as digits. Durations as "2h 05m", "50 min".
- Emoji only when a person posts them in live chat; never in UI chrome or Buddy's lines.

## Components

React components with these names and props make up the system. Interactive ones (FocusTimer, AgendaItem, SubjectItem, Dialog, Toast, Buddy, BuddyCompanion) are client components. Icons come from **Lucide** (`lucide-react`): 24px grid, stroke width 2, `currentColor`; 16px in chips and small buttons, 20px in buttons and rows, 24px in navigation. One icon per idea: `flame` streak, `trophy` milestone, `check` / `circle-check` done, `circle-alert` overdue and errors, `clock` due times, `timer` sessions, `book-open` subjects, `calendar` deadlines, `bell` reminders, `users` people, `message-circle` chat, `house`, `chart-column`, `settings`, `search`, `plus`, `x`, `chevron-right`. An icon never carries meaning alone, and icon-only buttons have an accessible label.

Not in the code since no screen uses them (23 Dec 2026): Beads, DayHeader, AgendaItem, FocusTimer, RevisionItem, CoverageMeter, SubjectItem, StreakTracker, DeadlineRow, PartnerItem, GroupPulse, LiveBadge and the BuddyCompanion component (`BuddyRoamer` replaced it). Their entries below stay as design notes.

### Foundations

- **Button**: `variant` primary | soft | ghost | danger; `size` md (40px) | sm (32px); `icon`, `selected` (toggle, sets `aria-pressed`), `fullWidth`. Primary is the one thing a screen or zone is for; soft for secondary actions; ghost inside cards and toolbars; danger is an outline for destructive or leaving actions. Labels are verb-first in sentence case.
- **Input**: `label` (always), `hint`, `error` (replaces the hint, turns the border `danger`, adds an alert icon, sets `aria-invalid`). 40px tall, `ink-muted` border.
- **Card**: `title` (h2), `subtitle` (caption), `action`, `elevated` (shadow instead of border). For secondary screens (Planner, Progress, Settings), not dashboard zones. Never nested, never with coloured side borders.

### Today

- **DayHeader**: `date`, `greeting`, `goalMinutes`, `doneMinutes`, `status` (on-track | behind | done | not-started), `streak`, optional `sentence`. One per screen, only on Today. The status chip: on-track and done are a `success` outline with a check; behind is `primary-tint` "Behind plan" and the copy offers the next step; not-started is an `ink-muted` outline.
- **AgendaItem**: `time`, `kind` (session | revision | task | break), `subject`, `duration`, `title`, `status` (done | now | next | planned | skipped), `note`, handlers `onStart`, `onComplete`, `onReschedule`, `onSkip`. Layout: time column (52px, right-aligned, tabular) · rail with node (24px) · body. Nodes: done = filled `primary` with a check; now = thick `primary` ring and the body open in `primary-tint` with "In focus" and a pulsing dot; next = `primary` ring, open, primary Start; planned = hollow `ink-muted` ring, actions on hover or focus; skipped = dashed ring, title struck through, a note saying where it went. Only `next` gets a primary button.

### Study sessions

- **FocusTimer**: `remaining` (seconds), `status` (idle | running | paused), `mode` (focus | break), `technique` ("Pomodoro 25 / 5"), `subject`, `topic`, `segments` [{kind, minutes, state, progress}], `breakNote`, `compact`, handlers `onStart`, `onPause`, `onFinish`, `onSubjectClick`. An `ink` slab with `surface-100` text, so it inverts with the theme; secondary lines at 75% opacity. Digits use `timer`. The subject button changes subject and topic without stopping the clock. The session track shows segments sized by minutes (focus 10px tall, breaks 6px; done fills, current fills as it runs) for Pomodoro, custom timers and stopwatch. Controls: Start focus (idle) · Pause or Resume plus Finish. The main button is a solid `surface-100` pill with `ink` text, the second an outline; both 44px tall. Controlled: app state drives the countdown. Confirm Finish with a Dialog only when ending early.

### Revision

- **RevisionItem**: `topic`, `subject`, `round` ("Revision 2 of 5"), `when`, `status` (due | overdue | upcoming | done), `onStart`. Slips separated by `border` hairlines, not cards. due: time in `primary` with a clock and a soft "Revise" button; overdue: "2 days" in `danger` with an alert icon; upcoming: plain `ink-muted`, no button; done: "Revised" in `success` with a check, topic muted. Overdue items go inside a collapsible disclosure; upcoming ones are summarised in one caption line.

### Syllabus

- **SubjectItem**: `name`, `meta`, `level` (subject | chapter | topic | subtopic), `coverage`, `status` (not-started | studied | revised | due), `expanded`, `selected`, `disabled`, `onClick`, children. Subjects in 16px 700, deeper levels 15px 600; children indent 22px with a 2px `border` guide. Topic status is a dot and a word: Not started (sky ring), Studied (tint with primary edge), Revised (filled primary), Revision due (thick primary ring).
- **CoverageMeter**: `total`, `studied`, `revised`, `unit` (chapters | topics), `variant` (beads | bar). Beads up to 40 units, otherwise a bar with the same three states. Always labelled: "60% 18 of 30 chapters · 11 revised". A meter, never a chart.

### Planner and progress

- **DeadlineRow**: `title`, `subject`, `due` (pre-formatted), `status` (upcoming | soon | overdue | done), `onToggle`. A 20px checkbox with an `ink-muted` border, filled `primary` with an `on-primary` tick when done. Chips: soon = `primary-tint` "Due soon"; overdue = `danger` outline "Overdue" with an alert, and the meta line turns `danger`; done = `success` "Done" with a check and the title struck through. For the Planner screen; on Today, scheduled tasks appear as AgendaItems.
- **StreakTracker**: `count`, `days` [{label, state: done | missed | today | future}], `label`, `compact`. Full form (Progress screen): count in `stat`, a `streak` badge with a flame, and a 28px dot per day (done = filled `primary` with a check; missed = `sky` ring; today = `primary` ring with a tinted centre; future = dashed `border` ring). Compact form (Today): one caption line "12-day streak" with a `streak` flame and xs beads. No streak freezes, multipliers or rewards.

### Accountability

- **Avatar**: `name`, `src`, `size` (sm 28px, one initial | md 40px | lg 56px), `presence` (studying = solid `primary` ring | break = dashed `streak` ring | done = solid `success` ring | away = 60% opacity). The accessible name says the presence in words.
- **AvatarStack**: `people`, `max` (default 4), `total` (shows "+211"). Overlap 8px with a 2px `surface-100` gap.
- **PartnerItem**: `name`, `presence`, `activity` ("Studying Organic chemistry, 1h 10m in"), `progress` {done, goal} shown as "3h 10m / 4h" with a check once met, optional `action`. No likes, comments or reactions. Three at most on Today.
- **GroupPulse**: `name`, `members` [{name, kept}], `commitment`. A `surface-200` panel; one wide bead per member, filled when they kept today's commitment, with the count in words. Never rank members.

### Live study rooms

- **RoomPreview**: `name`, `privacy` (public | private, with a `globe` or `lock` icon), `phase` (focus = "Silent focus" | break), `phaseLeft`, `people`, `count`, `primary`, `onJoin`. A row with an AvatarStack and a soft "Join" (primary only for the room you're expected in). Not on Today, which shows The Common Room only; never a browsing grid.
- **LiveBadge**: `label` (default "Live"), `viewers`. A `danger` pill with `surface-100` uppercase text and a pulsing dot, plus "8 studying". Only while actually live.

### States and feedback

- **EmptyState**: `icon`, `title`, `body`, `action`, `compact` (pop-ups and small cards: no outline, 40px disc). Dashed `border` outline, a 48px `primary-tint` icon disc, a 16px 700 title, an `ink-muted` body and one soft Button.
- **Skeleton**: `lines`, `avatar`, `label`. `border`-coloured pills that pulse; the last line is 60% wide. Only for loads over about 300ms, with the section heading still visible.
- **Dialog**: `title`, `body`, `confirmLabel`, `cancelLabel`, `tone` (default | danger), `onConfirm`, `onCancel`, `children` (what the question is about, under the body). An `alertdialog`, 400px wide; the title asks the question, the body states the consequence, the ghost safe action says what it keeps ("Keep going"), and the confirm names the action ("End session"), using danger when something is lost. Only for things that can't be undone.
- **Toast**: `tone` (info | reminder | success | danger), `title`, `body`, `action`, `onClose`. One at a time, bottom-centre on mobile and bottom-right on desktop. Success and info dismiss after about 5s; reminders and errors stay. Session alarms and revision reminders use the reminder tone. Undo lives here, not in Dialogs.
- **FeedbackTab**: a slab-coloured tab with the word Feedback, turned on its side, fixed to the middle of the right edge on every signed-in screen (34px wide, 24px on phones, so it stays off the controls). It opens a 400px side panel, a bottom sheet on phones: four types as cards, then an optional comment, the part of the app (already picked), a "Share my profile" tick that starts off, and one button. The line about privacy is always in sight and has to stay true.
- **Completed** items stay in place for the day in `ink-muted` with a check. **Overdue** is `danger` text with an alert icon and a plain fact, grouped and collapsed.

### Buddy, the study companion

Buddy is the open book from the logo, alive. He lives in the app like a pet on a desk: he wanders along the bottom of the screen, fidgets, naps when you leave, and reacts to how your studying goes. Draw him as an SVG built from the logo's shapes (a `colors.buddy.shade` back cover, white pages peeking above, a `colors.buddy.body` front cover with a `colors.buddy.face` face, three `colors.buddy.spark` sparks top-right) plus two small navy feet.

- **Buddy** (the character): `mood`, `size` (default 96px), `action` (look | flap | hop | stretch | spin | wave | scratch | nod | read | think | dance | adjust; one-shot, 1.3 to 2.3s), `walking`, `strict` (a focus timer is running), `flip`, `trackPointer`, `look`.
- **BuddyCompanion** (the living pet): `mood` (app base mood), `event` {type, id, say?}, `say` and `sayId`, `size`, `height`, `roam`, `startX`, `muted`, `chattiness` (minimum ms between unprompted lines, default 45000), `idleTimeout` (default 60000), `onPet`. It fills its parent's width.

**Ten moods:**

| mood | face and body |
| --- | --- |
| `idle` (relaxed) | open eyes, small smile; breathes and bobs |
| `happy` | happy-arc eyes, open grin; faster bob |
| `cheer` | grin; hops with pages flapping |
| `celebrate` | grin; jumps, sparks spin, confetti beads pop |
| `focused` | reading glasses, half-lidded scanning eyes; a page turns every few seconds |
| `curious` | wide eyes, small "o" mouth; head tilted |
| `sad` | brows up, frown; droops, sparks dim, a tear falls |
| `angry` (grumpy) | brows down, zig-zag mouth, flushed cheeks; shakes, two steam puffs |
| `sleepy` | closed eyes; sways, floating Zs |
| `love` | happy eyes, blush; squishes, hearts float |

**Hands:** two floating white mittens (`colors.buddy.page` with a `colors.buddy.shade` outline, a cuff, no arms). He has none at rest: they pop out for a mood or a fidget and tuck away after it. Happy waves, cheer pumps two fists, celebrate throws both hands up, curious holds his chin, sad clasps them, angry shakes his fists, love pats his cheeks.

**Fidgets:** each is a small act with its own body move, face and hands; no two may look alike, and he never does the same one twice in a row. They only run in the calm moods.

| action | what he does |
| --- | --- |
| `look` | wide eyes, hand over his brow, leans out one way and then the other |
| `flap` | his pages beat like wings and he flutters off the ground |
| `hop` | crouches, one big jump, one small, hands flung up |
| `stretch` | eyes shut, a tall yawn with both hands overhead, then a shake |
| `stir` | rolls over half asleep, one eye open |
| `startle` | shoots up off the ground, pages flapping, then grins |
| `giggle` | tickled: mittens on his cheeks and a quick wriggle |
| `highfive` | held: leans in with one big open palm until it is slapped |
| `shake` | held: one hand out to shake on a deal |
| `plant` | held: lifts a flagpole, drives it into the ground and stands proudly beside it; the `flag` prop is the number on it |
| `hoist` | held: crouches, jumps up with a gold cup, then bounces with it overhead |
| `torch` | shows a burning torch, swings it back and brings it down on the flame beside him |
| `climb` | crouches with a hiking stick, jumps up one step and digs the stick in |
| `snap` | held: lifts a camera to one eye, takes the picture with a flash, then lowers it |
| `cape` | held: a red cape swishes out, he jumps and hovers with his fists on his hips |
| `umbrella` | held: brings up a red umbrella, snaps it open over his neighbour and leans in to keep the rain off |
| `jot` | held: specs on, a notepad in one hand, ticking lines off with a pencil |
| `wobble` | the copter is loose: he swings under it like a bell, wider each time |
| `whirl` | the blades jam and he goes round instead, in the air and on the way down |
| `chute` | one of his pages pops open as a parachute and he swings down under it |
| `bonk` | the copter drops out of the sky onto his head and sits there crooked |
| `bounce` | lands on his spine like a rubber ball: three bounces, each smaller |
| `dive` | tipped over, flying head first towards the floor |
| `stuck` | upside down on his head, feet kicking, until he pops back up |
| `crank` | turns the copter's blades by hand on the way down |
| `spin` | two full turns showing his back cover, then a dizzy wobble |
| `wave` | tips towards you, beams and waves |
| `scratch` | head on one side, one brow up, scratches his pages |
| `nod` | eyes shut, three bows of the head |
| `read` | turns one of his own pages and follows it with his eyes |
| `think` | taps his cheek, looks up, then the sparks flare: an idea |
| `dance` | rocks from foot to foot, fists pumping in turn |
| `adjust` | timer only: nudges his glasses up |

While the timer runs only `adjust`, `look`, `nod` and `read` play, because his hands hold the pointer.

**Strict while the timer runs:** he puts his glasses on with both hands (1.7s), then holds a yellow pointer and taps it in his palm: four taps, a long rest, repeat every 7s. Now and then he nudges his glasses up. If the student switches tab he frowns and taps faster. A break or the end of the session puts it all away. The sternness is playful; his words stay kind.

**Always alive:** breathing and bobbing (2.6s), random blinks every 2 to 6s (sometimes a double blink), twinkling sparks, and eyes that follow the pointer. Roughly every few seconds he walks somewhere along his stage (about 42px/s, feet stepping every 0.5s, body rocking, facing his direction), fidgets, or rests.

**Reactions:**

| event | mood | example line |
| --- | --- | --- |
| `welcome` (first open of the day) | happy | "Good evening! Ready when you are." |
| `session-start` | focused: glasses on, then the pointer | "Let's do this. I'll keep quiet." |
| `distracted` (tab switched mid-focus) | angry, briefly | "Hey! The timer's still running." |
| `back` | happy | "There you are. Let's finish this block." |
| `session-done` | celebrate | "Session done. Nice work!" |
| `goal-done` | celebrate | "Today's goal: done! I'm so proud of you." |
| `break` | happy | "Break time. Look away from the screen for a bit." |
| `behind` | cheer | "One more session and we're back on plan." |
| `missed-day` | sad | "We missed yesterday. Today's a fresh page." |
| `revision-due` | curious | "Psst. Thermodynamics is due for revision." |
| `streak` | cheer | "12 days! Keep it going." |
| day gained (pop-up) | curious, startle, celebrate, dance | "Day one! Look, it's lit!" |
| freeze earned (pop-up) | curious, love, dance | "A freeze! I'll keep it cold." |
| streak goal picked | nod, hop, flap or startle by size, then `plant`: a flag with the number | "I'm writing that on my flag!" |
| streak goal reached (pop-up) | curious, then `hoist`: a jump with a gold cup | "You said a week. You did it!" |
| `plan-copied` (a day's schedule copied) | `flap` or `nod` | "Copied, page for page." |
| a sharing reminder (his bubble, a corner card or a window, two buttons) | `wave` bookmark, `gift` week, `look` invite, `nod` tell a friend; he stands still | "I'm a book, so… would you bookmark me?" |
| `reminder-no` ("Not now") | `nod` | "No problem. Back to the pages." |
| `shared` | love, then `dance` or `flap` | "Two readers are better than one." |
| `kept` (bookmarked or installed) | `spin` or `flap` | "See you on the next page!" |
| feedback sent (in its panel) | love for praise, `flap` for an idea, `nod` for the rest | "Ooh, that goes in my margins!" |
| daily goal reached (pop-up) | `snap`, then celebrate | "Hold still…", then "This one's for the album!" |
| daily goal passed by a quarter or more (pop-up) | `snap`, then `cape` | "You flew right past it!", then "Now rest. You earned it." |
| daily goal missed (pop-up, next day) | `jot` | "Let me check my notes…" |
| freeze used (pop-up) | worry, startle, cheer, giggle | "Brrr! The flame…", then "Phew! It's still burning!" |
| day granted (pop-up, next day) | worry, `umbrella`, love, nod | "Oh no, not the rain!", then "Your hard work won't wash away!" |
| no input for `idleTimeout` | sleepy | wakes curious: "Oh! You're back." |
| petted (click or tap) | love | "Hehe, that tickles." |
| petted 5 times in 2s | angry, playful | "Hey! My pages are getting crumpled." (ignores petting for 2.2s) |

Wire `distracted` and `back` to the page's `visibilitychange` event while a focus timer runs, and `missed-day` to the first visit after a broken streak. Real numbers come from the app via `say`, never invented.

**Floating timer** (Anudeep, 28 Dec 2026): in the small window over other sites he stands left of the clock at 46px. He says one short line under the clock, where the topic stands (about 32 characters, 6 seconds) when something changes, then keeps quiet: glasses and pointer during focus, small stretches on a break, a cheer when it is over, `celebrate` then `dance` when time is logged, `curious` while it asks about ending early. Never a scolding there: the other site may be what they study from. The window is `surface-100`, or a tint of `danger` on a break like the timer card, and opens at 300 by 80. Everything in it is measured in `--u`, 1px at that size, which follows the window from 0.8 to 1.7 times (Anudeep: small, and flexible when resized): side by side, stacked when the window is square or tall, and a single line without Buddy and the words under 68px. Its buttons are round icons in one row, 28px, the likely next step filled; the name shows in an `ink` pill under a button at once when it is pointed at (Anudeep: icons instead of words). Only the question before ending has words on its buttons. Restart is only on Today (Anudeep). With Settings > Notifications > Floating timer opacity below 100% everything in it fades until it is pointed at, but never while it asks, rings or shows what was logged. The window itself stays solid: no browser lets a site open a see-through one.

**Streak pop-ups** (Anudeep, 25 Dec 2026): Buddy and one large flame share the stage of a modal, warm rays for a day gained and snow for a freeze. The words, the week and the buttons are there from the start, so nobody waits for the scene. Once per event, never over the tour, an open form or someone typing. A day gained shows the moment it is, over a running timer too; the rest waits for the end of the focus. A day gained is the biggest celebration in the app: dusk, a torch, one flash and shockwave as the flame goes up, the number rolling over, then a second scene with a step up towards a flag that carries the student’s own exam or goal. It ends in a high five. Only their own numbers, never a made-up percentage. Under reduced motion the rays, snow and confetti are off.

**Day snapshot** (Anudeep, 25 Dec 2026): Buddy and an instant photo of the day's goal ring share the stage. Warm rays and confetti only when the goal was reached; a missed day gets a plain stage and plain facts, never a scolding. Below it, only what helps to plan: focus per subject, what is left or what comes next, and one main button. It follows the streak pop-up in the same card and waits for a break and its alarm. Under reduced motion the photo is already developed and there is no confetti.

**Goodbye** (Anudeep, 25 Dec 2026): Delete account opens Buddy's only plea. He is startled, sobs into a puddle under a small rain cloud, then holds up a sign with the student's name. He names their real goal, streak and work, never a made-up one. Both answers work from the first moment, and staying makes him happy again. This is the one exception to "never guilt-trips" below.

**Speech bubbles:** `surface-100` with a `border`, 16px radius, `shadow-raised`, 14/20 600 text, max 220px wide, a tail pointing at Buddy, positioned above him and kept inside the stage. Shown for 2.6s plus 45ms per character, one at a time, and mirrored to a polite live region for screen readers.

**Voice:** on the welcome screens and the tour he talks in a soft babble, one short blip per syllable or so, pitched to his mood (high when he cheers, low and slow when sleepy, falling when sad). Never words, never louder than the alarm setting, and always beside a mute button.

**Analysis page** (Anudeep, 26 Dec 2026): `/analysis` is the one screen with charts. One total, one bar chart in `primary` (days below the goal in `sky`, with a legend), then subjects as bars and parts of the day as circles that grow with the time. Only the tallest bar wears its number; the others show theirs when pointed at. A gain over the period before is said as a gain, a loss only as the earlier number. Buddy stands in the corner of his own note, which says one true thing.

**Placement:** perched on the top edge of the focus slab on Today (72px, focused and silent while the timer runs); beside the timer in a full-screen focus session; roaming along the bottom edge on other screens (a stage no taller than 160px that never covers controls); still, at 96px, in empty states and on the sign-in screens; at 240px (104px on phones) on the welcome screens, where he stands behind a sketchpad, writes the answers down and reacts to each one (`src/app/welcome`; Anudeep, 22 Dec 2026); at 84px (112px at its start and end) on the tour, where he flies to each part of the app and stands on the card that explains it (`src/components/tour`; Anudeep, 22 Dec 2026).

**Personality rules:**

- A loyal, slightly bookish study partner. He celebrates small wins and gets visibly sad when a streak breaks, but never guilt-trips.
- Grumpiness is aimed at the distraction, never at the student ("Eyes back on the page, please.", never "You're lazy."). Every sad or grumpy moment ends with a way back.
- Silent during focus: he speaks only when an event calls for it.
- Lines are under about 12 words, sentence case, no emoji. Unprompted lines at most once per 45s, and never while a Dialog or Toast is showing.
- He never blocks a click, and users can mute or hide him in Settings.
- Under reduced motion he doesn't walk, fidget, blink or animate, but his face, words and hands still respond, held still.
- Not a tamagotchi: no hunger, health, feeding, outfits to buy, levels or guilt when the student is away.

## Do's and Don'ts

- Do use CSS variables for every colour and switch themes with `data-theme`; don't hard-code hex values in components.
- Do keep one primary button per screen or zone; don't put two primaries side by side.
- Do pair every status colour with an icon or a word; don't let colour alone mean done, overdue or live.
- Do keep text at 4.5:1 and control edges at 3:1 in both themes, and keep the 2px focus ring visible.
- Do use beads with words for progress; don't add pie charts, donut rings, gauges or grids of stat tiles.
- Do make dashboard zones open sections under eyebrow labels; don't wrap every section in a card or add a sidebar.
- Do collapse overdue and secondary information one tap away; don't show everything at once.
- Do keep the streak subtle on Today; don't make it the headline or add XP, coins, badges or leaderboards. Streak freezes are in (Anudeep, 24 Dec 2026): a snowflake and a count beside the flame, the rest in the panel the pill opens.
- Do keep copy short, factual and kind; don't use exclamation marks for deadlines, guilt, or emoji in UI.
- Do let Buddy react and encourage; don't let him talk during focus, cover controls or scold the student.
- Do honour `prefers-reduced-motion` everywhere, including script-driven motion.
- Don't use the `buddy` colours for UI, or `sky` and `streak` for text.
- Don't introduce gradients, glows, blue-purple gradients, emoji decorations or coloured left-border cards.
