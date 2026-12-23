# StudyBuddy handoff

Start here if you are an AI agent (Codex, Gemini, Claude or any other) or a person picking up this project. This file
holds the standing rules, the current state and the known gaps. Details live in the documents linked below.

Last updated: 22 December 2026. Check `git log` for anything newer.

## What it is

StudyBuddy is a calm study tracker for students: syllabus coverage, spaced revision, a focus timer, study slots,
and study rooms with friends. Buddy, a living book, is the mascot. The owner is Anudeep.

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
- Supabase for Postgres, Auth and Row Level Security. Realtime carries study rooms.
- Vercel for hosting, later.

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
| Landing page | `/` | Signed out only; signed in, `/` goes to Today. `/?landing=1` shows it while signed in |
| Today | `/today` | Focus timer that runs the next slot for that slot's length (no slot, no timer), with restart, breaks and alarms, study slots for today and the next six days that can be reordered, daily goal, streak. Its room panel shows the room you're in, or rooms to join |
| Syllabus | `/syllabus` | Add and delete subjects, chapters and topics; topics move through To Study, In progress and Done |
| Revision | `/revision` | Table of studied topics and their revision rounds, with filters, search and Add Topic |
| Calendar | `/calendar` | Month view of revision rounds; mark as revised or schedule a round. `/planner` redirects here |
| Rooms | `/rooms` | Create, join, leave and rejoin public or private rooms; a tile per person, live presence, a shared focus timer, desk notes, study mates and friend requests. No audio or video |
| Test tracker | `/tests` | Table of tests with date, taken tick and result. Only for students who said they take tests |
| Settings | `/settings` | Theme and Buddy preferences, alarm and slot reminders, exam, tests, account |
| Auth | `/login`, `/signup` and others | Login with a password, sign up with a confirmation email, password reset. Temporary emails are refused; `/sign-in` and `/sign-up` redirect here |

Exam countdown (Anudeep, 21 Dec 2026): a strip across the top of Today asks once whether the student is preparing for an
exam, then shows the days left on a timeline from the day they started to exam day. "Not now" hides it; Settings can add
or change the exam. Code is in `src/components/exam` and `src/lib/study-loop/exam.ts`, data in `exam_plans` (applied to
the hosted project).

Test tracker (Anudeep, 22 Dec 2026): Syllabus asks once, under the subjects, "Do you take any tests?". Yes puts a card
there with the next tests and a "Go to test tracker" button, which opens `/tests`: a table of tests to add, tick as taken
and give a result. Nothing about it shows on Today. Add a test can also add a subject, which joins the syllabus. No hides
all of it, and `/tests` then goes back to Syllabus; Settings can change the answer and the tests are kept. Code is in `src/components/tests`,
`src/app/(app)/tests` and `src/lib/study-loop/test-tracker.ts`, data in `test_settings` and `tests`.

Behaviour to preserve:

- Finishing a topic in Syllabus does not schedule revisions. Topics are added to revision only from the Revision page
  (Add Topic: pick a subject, then its chapters' topics). Every add shows the schedules to pick from: Balanced (Day 1,
  3, 7, 14, 30, recommended), Intensive (Day 1, 2, 4, 7, 14) or Custom intervals, with the subject's last choice
  picked. The one used is saved on `subjects.revision_ladder` as that subject's default (Anudeep, 21 Dec 2026).
- Calendar uses the same schedule per subject. A subject without one is Balanced (`DEFAULT_LADDER`).
- Two subjects can't share a name, whatever their capitals. Renaming a subject or topic (the pencil in Syllabus) also renames
  its planned slots and daily repeats that carry its name.
- A session counts for the day it started on. A page left open past midnight reloads itself (`shell/DayChange.tsx`).
- Rounds are completed in order. When a slot's topic has a revision due, finishing it asks
  "How did it go?": Got it, or Add revision, which also marks it done and then opens `/revision?add=…&subject=…&topic=…`
  with the "Add topics to revision" form prefilled. A topic already in revision starts its schedule again from today,
  numbered on from the rounds already done. "Shaky" is no longer offered; old results keep it (Anudeep, 22 Dec 2026).
- Un-marking a topic in Syllabus leaves its revision rounds alone.
- Changing the usual daily goal does not rewrite past days or the streak.
- Ticking a topic holds its new state on screen until the refreshed page has it, so the Syllabus bars never step back
  (`mark` in `SyllabusStudio.tsx`).
- A slot can be mandatory (optional tick in Add a slot). A day counts towards the streak only when its goal is met and
  every mandatory slot of that day is done; skipped is not done. Today's mandatory slots can be started out of turn.
- "Repeat daily" in the slot form puts that one slot in the daily routine (`routines.blocks`) and on every planned day
  after it; editing it carries the change to later copies, and unticking it asks, then removes later ones not done yet.
  Slots are matched to the routine by what they are (`matchDaily` in `daily.ts`, `saveDaily` in `server/daily-slot.ts`).
- Repeating a schedule for the next day (`repeatNextDay`, `planRepeat` in `daily.ts`) leaves the slots that repeat daily
  where they are, and a copy whose time is taken starts at the next free time, so slots never overlap. "Replace" removes
  the day's other planned slots, mandatory or not. The `copy_plan_day` function in the database is no longer called.
- A completed slot plays a short two-note sound, once, on whichever screen is open (`slot-done.ts`); the alarm is still
  only for breaks (Anudeep, 22 Dec 2026).
- What used to be called a block is a slot, in the UI and code (Anudeep, 22 Dec 2026). The database keeps its old names:
  `activity_log.kind` values start with `block_` and the routine stores `blocks`.
- A slot needs a start time. "Start now" in Add a slot saves the current minute as the start and runs the timer.
- Adding a slot takes one choice, the subject. `SlotForm.tsx` starts at 50 minutes and at the day's next free time (`nextFreeStart` in
  `today.ts`), and the student can change either. Mandatory and Repeat daily are one tap; Mandatory still asks first.
- The goal card shows one numbered step per slot of today (`SlotSteps.tsx`), not hours of the goal. A step opens its slot. The running one
  fills from left to right with its focus time, and slots without room fold into "+2 more".
- A slot's edit form shows its history beside it only when there is some.
- Marking a revision done or not done, on Revision and Calendar, asks with `RevisionCheck` (a `Dialog` with the topic, its rounds and
  when it comes back). `nextAfterToday` must match the gap that `complete_revision` keeps (Anudeep, 22 Dec 2026).
- The page behind the cards is light blue, and light red during a break on every screen (`--st-canvas` in `studio.css`).
- The bell lists slots about to start or late, revisions due and a timer that is over (`src/lib/study-loop/notices.ts`,
  `NotificationBell.tsx`). Browser alerts only work while StudyBuddy is open in a tab; there is no push server. Read and
  sent marks are per device. Slot reminder timing is in Settings.
- Slot start times are picked on the 12-hour clock with AM and PM (`StartTime.tsx`), typed or from the lists, and stored as 24-hour times.
- A break stops the focus clock. When it ends an alarm rings and the timer waits for Resume, so rest is never logged as focus.
- Deleting, removing and marking a revision done or not done all ask first with `Dialog`; keep that for new screens
  (Anudeep, 22 Dec 2026).
- A topic has one note, a title and a description, on `/revision/notes?topic=<id>`, opened from the Revision table's
  Notes column.
- Focus always belongs to a slot of today: `startSession(planItemId)` reads its length, subject and topic on the server. With no slot left, Today offers "Add slots to focus".
- Restart starts over the clock on show, and always asks first: the time on it doesn't count toward today's goal.
- Mandatory asks first and is locked on its own day only: that day the form disables it, and `savePlanItem` and `deletePlanItem` refuse to take it off, delete it, move it to another day or make it shorter (reordering within the day is fine). Before its day comes it can still be changed or deleted. On any day `finishSession` marks it done only after its full time; ending early logs the time and leaves it planned (Anudeep, 22 Dec 2026).
- While the alarm rings, a click anywhere in the timer ring turns it off; the speaker then shows crossed out.
- Reordering a day's slots keeps its start time and gaps, and gives the slots new times to match (`reorderSlots`).
- During a break the timer card turns red and shows break controls only: Resume focus, +5 min, +10 min and a
  minutes box (1 to 120) that sets the break counting down from that length.
  Finish comes back with focus (Anudeep, 21 Dec 2026).

## Study rooms

Asked for by Anudeep, 22 December 2026. **No webcam, microphone, WebRTC, video service or recordings, ever.**

- How it works is in `docs/architecture.md` ("Study rooms"); the migration is `20261222180043_study_rooms.sql`, applied to the hosted project. Code is in
  `src/lib/rooms`, `src/app/(app)/rooms` and `src/components/shell/RoomSync.tsx`.
- The student keeps their seat on every screen, so they can run their own focus timer on Today while in a room. The two
  timers are separate: room time doesn't count towards the daily goal.
- `roomClock()` in `timer.ts` and `private.room_phase()` in SQL work out the same phase. Change them together.
- Clients can't broadcast. Only the database functions do, so a new room event needs a change there.
- Friends are found by exact username, which each student sets in Rooms > Study mates.

## Landing page

- `/` (`src/app/page.tsx`, `src/components/landing`) is a static page for signed-out visitors, told as one study day:
  morning, dusk, night in a study room, and the next morning. No library was added; the hero is plain WebGL.
- `HeroFade` and `dissolve.ts`: the headline crumbles and each Revise brings it back for longer. Without WebGL or with
  reduced motion the words stay whole.
- `Guide.tsx` is Buddy. He stands on the current section's `[data-perch]` (size and place in its data attributes) and
  waits in the corner when it is off screen, still saying what to press. His greeting (`say`) shows once; the `hint` shows
  until the demo is used, with the button's name between `*stars*` to highlight it. Both are in `stops.ts`, and the
  demos change the hint, his pose and his mood through
  `guide-bus.ts`.
- From 1024px wide every section fits one screen (checked down to 1366 x 640; Anudeep's window is about 1516 x 729),
  except the research one, whose three rows Anudeep wants kept at full size. Sizes
  follow the window's height, so check a short window after adding anything.
- `ld-ask` is the pulse on the one thing to press next in a section. `LandingNav` narrows and attaches to the top once the
  hero has gone by. `Features.tsx` holds the six feature tiles.
- Every number is real or labelled. Ebbinghaus's results and the three reviews are linked on the page; the blue memory
  line says it is an illustration, and the room says it is an example. Don't add user counts, testimonials or a price
  that isn't true.
- Its words describe the app, so change them when a feature changes (revision schedules, rooms, reminders).
- The share picture is `src/app/opengraph-image.png`. Set `NEXT_PUBLIC_SITE_URL` when there is a public address.

## Welcome screens

- `/welcome` asks a new account six questions (name, aim, target and date, first subjects, time now, daily goal) and ends
  on what the goal adds up to. Every number shown comes from the person's own answers; don't add made-up statistics.
- It shows once: `profiles.onboarded_at` is set by finishing or by "Skip for now". Accounts made before it existed never
  see it (`ONBOARDING_SINCE` in `src/lib/onboarding/status.ts`). `/welcome?replay=1` shows it again without saving.
- New accounts are sent there by the sign-in actions, `/auth/confirm` and `WelcomeFirst` in the app layout.
- It saves the name, the usual daily goal, the subjects, and the exam when it has a name and date. Today's own goal is left
  open because it locks for the day. The aim (`{ kind, target, by }`) is kept in the auth user's metadata; no screen
  reads it yet.
- Before the questions the person meets Buddy (`MeetBuddy.tsx`): wake him, high five him, fly him to the three things he does, hand him four things he loves or
  can't stand, focus with him for five seconds, and shake on it. "Skip intro" goes to the questions. Saves nothing.
- The order is introduction, questions, tour, and Buddy flies between them on his head copter (`components/buddy/flight.tsx`):
  `liftBuddy` takes off from the Buddy on screen, `landBuddy` comes down on the next one. He hangs on the body, so the
  change of page to Today doesn't interrupt him. When the tour ends he flies to his perch on the page.
- Buddy's lines and reactions are in `src/app/welcome/lines.ts`; the sketchpad is `BuddyNotes.tsx`.
- Sounds for the introduction, the questions and the tour are in `src/lib/buddy-sounds.ts`, made with WebAudio, no files.
  `playVoice(line, mood)` is his babble. One mute covers them all and the landing page (`src/lib/tour/sounds.ts` only passes
  the tour's names on). They follow the alarm volume.

## Buddy's tour

- Eight stops in the order of a day: syllabus, slots, timer, goal and streak, revision, calendar, rooms, bell. Words,
  targets and Buddy's acts are data in `src/lib/tour/stops.ts`; a stop's `target` is a CSS selector, so renaming one of
  those classes means changing it there (without it the whole page is lit).
- `TourGuide` sits in `AppShell` and loads `TourStage` only while a tour is on. `src/lib/tour/state.ts` holds the step in
  sessionStorage, so it survives page changes and a refresh. Nothing is written to the account.
- `/welcome` calls `offerTour()` on its way to Today, so only new accounts are asked. Settings > Account starts it again.
- During the tour the page underneath is inert and `RoamingBuddy` is hidden. It ends by itself if a break alarm rings.
- `place.ts` decides where the card goes; the notes come from `src/lib/buddy-sounds.ts`.

## Phone layout

Asked for by Anudeep on 23 Dec 2026. Only widths under 768px change; the rules are in docs/DESIGN.md, Layout.

- `src/styles/mobile.css` holds the shell and kit rules and loads last of the global sheets. Each screen keeps its own phone rules in the last media query of its CSS file.
- `src/lib/phone.ts`: `isPhone`, `useKeyboardInset` (keeps a sheet above the keyboard) and `useSheetDrag` (pull down to close).
- `components/shell/MobileTitle.tsx` draws the title and back arrow, and keeps the browser bar the page colour. A page with unsaved work can stop back by cancelling the `sb-back` event, as the note editor does.
- A form in a `Modal` gives its button row `sb-sheet-actions`, and its buttons `sb-sheet-main` and `sb-sheet-cancel`.
- `src/app/manifest.ts` lets people add StudyBuddy to the home screen, where it opens without browser bars.

## Not built yet
  Rows keep their place in the page during a drag and only shift visually; the new order is saved on drop.

- **Subtopics:** the database, loader and `addSyllabusItem` support them and the screen lists existing ones, but there is
  no way to add one.
- **To-dos and deadlines:** the database supports them, but no screen or loader does since Calendar replaced Planner.
- **Study groups:** tables, policies and functions exist, but no screens use them. Friends are added from Rooms.
- **Time zone setting:** stored on the profile with no screen to edit it. `profiles.revision_ladder` is no longer read by the app:
  the schedule is each subject's own.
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
