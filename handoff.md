# StudyBuddy handoff

Start here if you are an AI agent (Codex, Gemini, Claude or any other) or a person picking up this project. This file
holds the standing rules, the current state and the known gaps. Details live in the documents linked below.

Last updated: 21 December 2026. Check `git log` for anything newer.

## What it is

StudyBuddy is a calm study tracker for students: syllabus coverage, spaced revision, a focus timer, study slots, and
later live study rooms and friends. Buddy, a living book, is the mascot. The owner is Anudeep.

## Read these first

| File | What it covers |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Coding rules. This Next.js version differs from what models remember, so read its bundled docs before writing code |
| [README.md](README.md) | Setup, checks and folder layout |
| [docs/DESIGN.md](docs/DESIGN.md) | Design system, voice, accessibility and MVP scope. Read before any UI change |
| [docs/architecture.md](docs/architecture.md) | Stack, auth, data model, security and Postgres functions |
| [supabase/README.md](supabase/README.md) | Local database, schema checks and sample data |
| [src/lib/supabase/README.md](src/lib/supabase/README.md) | Supabase clients, type generation and auth URL settings |

Where documents disagree, Anudeep's latest instruction wins, then this file, then the others. Known stale spots:

- `README.md` shows port 3000 in one comment. The port is 3100.
- `docs/DESIGN.md` calls the Calendar tab "Planner" and describes the layout used before the Stitch redesign.
- `AGENTS.md` says `npx skills install` restores the design skills. It failed when tried (see "Design skills").

## Standing rules from Anudeep

1. **Work directly on `main`.** No branches and no pull requests. Pull before you start.
2. **Never deploy to production** without Anudeep's approval.
3. **Ask before changing the hosted database**, including applying migrations and deleting data.
4. **Implement Stitch screens exactly.** Today, Syllabus, Revision, Calendar and Rooms come from Anudeep's Stitch
   project "Study Tracker Design System" (ID `3157238264160503536`). Their layout takes priority over `docs/DESIGN.md`.
5. **Never redesign Buddy**, the mascot and web companion. His white mitten hands, and the glasses and pointer while the
   timer runs, are the only additions Anudeep has asked for (21 December 2026); see `docs/DESIGN.md`.
6. **Use the existing design system.** No Tailwind, component library or dashboard template.
7. **Keep it simple.** One Next.js app and one database, with no extra services or needless abstractions. Build features
   in steps, not all at once.
8. **Never commit secrets** or a real email address. Keys belong in `.env.local`, which git ignores.

Several agents may edit this folder at once. Check `git status` first, commit only your own files, and leave changes you
didn't make alone.

## Run it

Needs Node 22.13 or later in the 22 line, 24, or 26 and up. Copy `.env.example` to `.env.local` and fill in the Supabase
URL and publishable key.

```bash
npm install
npm run dev        # http://localhost:3100
```

Run these before pushing. CI runs the same checks on every push to `main`.

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Stack

- Next.js 16 (App Router), React 19 and TypeScript. Styles are plain CSS, with design tokens in `src/styles/tokens.css`.
- Supabase for Postgres, Auth and Row Level Security. Realtime is planned but not used yet.
- Vercel for hosting, later. LiveKit Cloud for video rooms, later.

## Hosted Supabase

- Account **Alpha**, project **StudyBuddy**, ref `xgiwkxrhknuubuqkulvw`.
- This project does not grant table privileges automatically. Every new table or view needs explicit `GRANT`s as well as
  RLS policies, or the app can't read it. See `supabase/migrations/20261219193009_api_grants.sql`.
- Migration filenames in the repo match the versions applied to the hosted project. Keep them matching.
- All nine migrations in the repo were applied as of 20 December 2026.
- Anudeep's account holds sample data from `supabase/seed/demo_profile.sql`. They may have added real data since, so
  confirm before clearing it.
- Leaked password protection is off because it needs the Supabase Pro plan.

## What works today

| Screen | Route | State |
| --- | --- | --- |
| Today | `/today` | Focus timer (Pomodoro, custom, stopwatch), with restart, breaks and alarms, study slots for today and the next six days that can be reordered, daily goal, streak. Its live room panel is sample data |
| Syllabus | `/syllabus` | Add and delete subjects, chapters and topics; topics move through To Study, In progress and Done |
| Revision | `/revision` | Table of studied topics and their revision rounds, with filters, search and Add Topic |
| Calendar | `/calendar` | Month view of revision rounds; mark as revised or schedule a round. `/planner` redirects here |
| Rooms | `/rooms` | Full layout, but the rooms and people are sample data. Your own camera preview, timer, rain sound and desk note work locally |
| Settings | `/settings` | Theme and Buddy preferences, alarm and slot reminders, exam, account |
| Auth | `/sign-in` and others | Password, emailed sign-in link, sign-up and password reset |

Exam countdown (Anudeep, 21 Dec 2026): a strip across the top of Today asks once whether the student is preparing for an
exam, then shows the days left on a timeline from the day they started to exam day. "Not now" hides it; Settings can add
or change the exam. Code is in `src/components/exam` and `src/lib/study-loop/exam.ts`, data in `exam_plans` (applied to
the hosted project).

Behaviour to preserve:

- Finishing a topic in Syllabus does not schedule revisions. Topics are added to revision only from the Revision page
  (Add Topic: pick a subject, then its chapters' topics). Every add shows the schedules to pick from: Balanced (Day 1,
  3, 7, 14, 30, recommended), Intensive (Day 1, 2, 4, 7, 14) or Custom intervals, with the subject's last choice
  picked. The one used is saved on `subjects.revision_ladder` as that subject's default (Anudeep, 21 Dec 2026).
- Rounds are completed in order. A shaky result brings the next round to tomorrow.
- Un-marking a topic in Syllabus leaves its revision rounds alone.
- Changing the usual daily goal does not rewrite past days or the streak.
- Ticking a topic holds its new state on screen until the refreshed page has it, so the Syllabus bars never step back
  (`mark` in `SyllabusStudio.tsx`).
- A slot can be mandatory (optional tick in Add a slot). A day counts towards the streak only when its goal is met and
  every mandatory slot of that day is done; skipped is not done. Today's mandatory slots can be started out of turn.
- What used to be called a block is a slot, in the UI and code (Anudeep, 22 Dec 2026). The database keeps its old names:
  `activity_log.kind` values start with `block_` and the routine stores `blocks`.
- A slot needs a start time. "Start now" in Add a slot saves the current minute as the start and runs the timer.
- The page behind the cards is light blue, and light red during a break on every screen (`--st-canvas` in `studio.css`).
- The bell lists slots about to start or late, revisions due and a timer that is over (`src/lib/study-loop/notices.ts`,
  `NotificationBell.tsx`). Browser alerts only work while StudyBuddy is open in a tab; there is no push server. Read and
  sent marks are per device. Slot reminder timing is in Settings.
- Slot start times are picked on the 12-hour clock with AM and PM (`StartTime.tsx`) and stored as 24-hour times.
- A break stops the focus clock. When it ends an alarm rings and the timer waits for Resume, so rest is never logged as focus.
- Restart starts over the clock on show; finished Pomodoro slots stay logged. It asks first if a minute or more would be lost.
- Reordering a day's slots keeps its start time and gaps, and gives the slots new times to match (`reorderSlots`).
- During a break the timer card turns red and shows break controls only: Resume focus, +5 min, +10 min and a
  minutes box (1 to 120) that sets the break counting down from that length.
  Finish comes back with focus (Anudeep, 21 Dec 2026).

## Not built yet
  Rows keep their place in the page during a drag and only shift visually; the new order is saved on drop.

- **Rename in Syllabus:** `renameSyllabusItem` exists on the server, but the rebuilt screen has no control for it.
- **Subtopics:** the database, loader and `addSyllabusItem` support them and the screen lists existing ones, but there is
  no way to add one.
- **To-dos and deadlines:** the database and `src/lib/study-loop/server/planner.ts` support them, but no screen does since
  Calendar replaced Planner.
- **Live rooms:** needs a `study_rooms` table, LiveKit tokens and video, and Realtime presence. Replace the sample data in
  `rooms/RoomsStudio.tsx` and `today/LiveRoom.tsx` under `src/app/(app)/`.
- **Friends and study groups:** tables, policies and functions exist, but no screens use them.
- **Revision ladder and time zone settings:** stored on the profile with no screen to edit them.
- **Production deployment:** not done.

Ask Anudeep which to build next; this list is not in priority order.

## Design skills

The design skills are pinned in `skills-lock.json` and are not committed. They are optional aids for reviewing UI.
On 20 December 2026 `npx skills install` failed with "Missing required argument: source", and
`npx skills experimental_install` rewrote the lockfile and restored only a few skills. If you need one, fetch it from its
source at the commit in `skills-lock.json`, outside this repo, and don't commit changes to the lockfile.

## Before you finish

- Run the four checks above, and look at UI changes in the browser in light and dark, on desktop and mobile widths.
- After a schema change, update `src/lib/supabase/database.types.ts` and the checks in `supabase/tests/local`.
- Update this file when a rule, the current state or a gap changes.
