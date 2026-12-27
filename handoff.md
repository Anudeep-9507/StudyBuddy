# StudyBuddy handoff

Start here if you are an AI agent (Codex, Gemini, Claude or any other) or a person picking up this project. This file
holds the standing rules, the current state and the known gaps. Details live in the documents linked below.

Last updated: 27 December 2026. Check `git log` for anything newer.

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
- Vercel for hosting, live at https://studybuddy-space.vercel.app. **A push to `main` deploys it**, so rule 2 covers pushing too.

## Hosted Supabase

- Account **Alpha**, project **StudyBuddy**, ref `xgiwkxrhknuubuqkulvw`.
- This project does not grant table privileges automatically. Every new table or view needs explicit `GRANT`s as well as
  RLS policies, or the app can't read it. See `supabase/migrations/20261219193009_api_grants.sql`.
- Migration filenames in the repo match the versions applied to the hosted project. Keep them matching.
- All migrations in the repo were applied as of 27 December 2026, checked against the hosted schema.
- Anudeep's account holds sample data from `supabase/seed/demo_profile.sql`. They may have added real data since, so
  confirm before clearing it.
- Leaked password protection is off because it needs the Supabase Pro plan.

## What works today

| Screen | Route | State |
| --- | --- | --- |
| Landing page | `/` | Signed out only; signed in, `/` goes to Today. `/?landing=1` shows it while signed in |
| Today | `/today` | Focus timer that runs the next slot for that slot's length (no slot, no timer), with restart, breaks and alarms, study slots for any day up to 30 days ahead that can be reordered, past days to look back on, copying a day's schedule to an empty one, daily goal, what is left for today's streak. Its room panel shows the room you're in, or rooms to join |
| Syllabus | `/syllabus` | Add and delete subjects, chapters and topics; topics move through To Study, In progress and Done |
| Revision | `/revision` | Table of studied topics and their revision rounds, with filters, search and Add Topic |
| Calendar | `/calendar` | Month view of revision rounds; mark as revised or schedule a round. `/planner` redirects here |
| Rooms | `/rooms` | Create, join, leave and rejoin public or private rooms; a tile per person, live presence, a shared focus timer, sprints, cheers, studying side by side, a shared total, badges, desk notes, study mates, privacy choices and host tools. No audio or video |
| Analysis | `/analysis` | Focus of a day, week, month or year: total, bar chart, subjects, time of day, slots and topics done, and what to do next. Opened from the goal card on Today |
| Test tracker | `/tests` | Table of tests with date, taken tick and result. Only for students who said they take tests |
| Settings | `/settings` | Eight sections: account, goal and streak, exam and tests, study rooms, notifications, sounds, appearance, Buddy (see "Settings sections") |
| Auth | `/login`, `/signup` and others | Login with a password, sign up with a confirmation email, password reset. Google login is built but switched off (see "Google login"). Temporary emails are refused; `/sign-in` and `/sign-up` redirect here |
| Legal pages | `/privacy`, `/terms` | Privacy Policy and Terms of Service, open to everyone. Linked from the landing footer, login and signup |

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
- Changing the usual daily goal counts at once, today included, when the streak mode is 30 minutes. In daily goal mode it
  counts today only until today is started (any focus, or the timer on); then it starts tomorrow and today is pinned to the old
  goal, so nobody lowers a goal to save the streak (`setDailyGoal` in `plan-actions.ts`, Anudeep, 26 Dec 2026). The goal window,
  its card, the goal card on Today and the streak mode window say so. It never rewrites past days.
- The day's snapshot (Anudeep, 25 Dec 2026) is a pop-up with Buddy. Goal reached: he takes a photo, with confetti, as soon as the
  slot that got there has ended. Goal missed: he reads his notes the next time the app is opened, no confetti and no scolding. It
  shows focus per subject, what is left or what comes tomorrow, and revisions due. "Add to today" copies leftover slots into
  today's free time as optional ones (`bringToToday`); "Plan tomorrow" opens the slot form on tomorrow (`plan-request.ts`).
  - Overdoing (Anudeep, 25 Dec 2026): a quarter more than the goal, at least 15 minutes and at most an hour (`overFrom`), so 45 min on
    a 30 min goal and 2h 30m on a 2h goal. Buddy gets a cape and the photo a second lap, a star and the extra time. He ends on a
    rest, never on "do more". A day already shown at its goal comes back once when it gets there (`over` in the device's notes).
  - Rules: `src/lib/study-loop/goal-day.ts`, data: `server/goal-day.ts`, screen: `components/streak/DaySnapshot.tsx`.
  - A missed day is shown before today's focus starts. It is yesterday, or the last day with focus within a week; a day with
    neither focus nor slots shows nothing. Each day shows once per account and device (`sb-goal-days:` in localStorage).
  - The goal card on Today has "See your day" once the goal is reached.
  - `?snapshot=done`, `over`, `missed` or `none` (no focus) on any app page shows it with a made-up day and saves nothing.
- Ticking a topic holds its new state on screen until the refreshed page has it, so the Syllabus bars never step back
  (`mark` in `SyllabusStudio.tsx`).
- A slot can be mandatory (optional tick in Add a slot). It is done only after its full time, and is locked on its
  day. It no longer affects the streak (Anudeep, 24 Dec 2026). Today's mandatory slots can be started out of turn.
- "Repeat daily" in the slot form puts that one slot in the daily routine (`routines.blocks`) and on every planned day
  after it; editing it carries the change to later copies, and stopping it asks, then removes later ones not done yet.
  A new slot has it as a tick. Editing a slot, the button says "Repeat" and opens the same Repeat sheet as the slot's row (`SlotRepeat.tsx`: Tomorrow or Every day), which
  saves at once (Anudeep, 25 Dec 2026). Tomorrow copies what the form shows, unsaved changes too.
  Slots are matched to the routine by what they are (`matchDaily` in `daily.ts`, `saveDaily` in `server/daily-slot.ts`).
- Repeating a schedule for the next day (`repeatNextDay`, `planRepeat` in `daily.ts`) leaves the slots that repeat daily
  where they are, and a copy whose time is taken starts at the next free time, so slots never overlap. "Replace" removes
  the day's other planned slots, mandatory or not. The `copy_plan_day` function in the database is no longer called.
- Focus mode has small sounds of its own (`timer-sounds.ts`, made with WebAudio, no files): a slot starting, a break, going on,
  restart, a longer break, stopping early, a slot added, something ticked off, and a rising chord when a slot is done, once, on whichever
  screen is open (`slot-done.ts`). A room's shared timer uses them, too. Settings > Sounds > Timer sounds turns them off, and they
  follow the alarm volume. The looping alarm is still only for breaks (Anudeep, 22 and 25 Dec 2026).
- The volume goes from 10% to 200%, 100% by default (`MAX_VOLUME` in `settings.ts`, Anudeep, 25 Dec 2026). Timer and Buddy sounds are twice as
  loud at 200%, through a soft limiter (`soft-limit.ts`). The alarm is already at the speaker's peak at 100%, so over that it is made denser
  and brighter with shorter pauses (`loud` and `synth` in `alarm.ts`).
- Copter mishaps (`components/buddy/copter-mishaps.ts`, played by `stall`, `crashed` and `caught` in `BuddyRoamer.tsx`, Anudeep, 25 Dec 2026): about
  one long flight in four goes wrong, never while focus runs. There are six ways, picked at random with no repeat: `drop` (the first one), `bounce`, `whirl`,
  `chute`, `dive` and `catch`. Each has its own trouble, way down and landing; add another as an entry there, with lines in `copter-lines.ts`. To watch
  them, open a page with `?buddy=falls` (all in turn) or `?buddy=chute` (that one only).
- Poking Buddy (`components/buddy/pokes.ts`, played by `poke` in `BuddyRoamer.tsx`, Anudeep, 25 Dec 2026): the answer depends on where he is
  poked and is never one of the last five. Quick pokes tickle; the fifth is too much, and he huffs off, faints or hides. Sometimes he
  offers a high five, and the next poke takes it. While focus runs he stays stern and silent. A new answer is an entry in `POKES`, with its
  act in `Buddy.tsx`, its moves in `buddy.css` and its sound in `POKED` (`buddy-sounds.ts`). Settings > Buddy > Buddy's sounds is the same
  mute as the speaker button in the tour, welcome screens and streak pop-ups.
- A slot stopped within its first minute stays planned, so a slip doesn't use it up. More time on a finished slot that is stopped
  early gives the unused minutes back (`finishSession`).
- The timer can run in several tabs or on several devices. Today reads it again when another tab changes it or after a minute away, and
  `finishSession(id, true)`, the timer running out by itself, is refused while the server's clock says there is time left.
- While the timer runs a slot, `savePlanItem` and `deletePlanItem` refuse to change its length or day or delete it. A new subject or topic
  goes to the running session as well. A finished slot can't move to another day, and nothing can be saved on a day that is over.
- Slots may overlap when the student sets the time by hand; the form and the +10 button say so (`overlapping` in `today.ts`).
- Slots have no Rename in their forms (Anudeep, 25 Dec 2026): a slot is called after its topic or subject, a break after its kind, and only "Something
  else" asks for a name. A name given before that stays until the slot's subject or topic changes.
- What used to be called a block is a slot, in the UI and code (Anudeep, 22 Dec 2026). The database keeps its old names:
  `activity_log.kind` values start with `block_` and the routine stores `blocks`.
- A slot needs a start time. "Start now" in Add a slot saves the current minute as the start and runs the timer.
- Adding a slot takes one choice, the subject. `SlotForm.tsx` starts at 50 minutes and at the day's next free time (`nextFreeStart` in
  `today.ts`), and the student can change either. Mandatory and Repeat daily are one tap; Mandatory still asks first.
- Today's Schedule goes from day to day with an arrow on each side of the day on show; the day itself opens a month to pick any other
  (`DayGrid.tsx`, Anudeep, 26 Dec 2026). Past days are view only. Yesterday to the sixth day ahead come with the page; other days load a month at a
  time (`usePlanMonths.ts`, `server/plan-month-actions.ts`), which also lays the daily routine onto them. `PLAN_REACH` (30 days) stays
  under the 31 days `fill_routine` allows.
- An empty day offers "Copy a schedule" (`CopySchedule.tsx`, `copySchedule` in `routine-actions.ts`; Anudeep, 26 Dec 2026). It starts on the last planned
  day before it (`copySource` in `plan-days.ts`), keeps the times, makes every slot planned again, and can be undone from the toast. On today
  mandatory slots come over as optional, since they would be locked at once.
- "Add break" in Today's Schedule plans a break as a slot of its own (`plan_items.kind = 'break'`, Anudeep, 25 Dec 2026). Taking a break must stay
  simple (Anudeep, same day): one tap on a length adds it, or Custom takes any from 1 to 120 minutes (`AddBreak.tsx`). Its kind (Walk, Snack, …, or "Something else", which
  asks for a name) is only its title and starts as "Just a break", titled "Break". Then `breakPlace` in `today.ts` works out where it goes. Slots it
  runs into start later (`makeRoom` in `today.ts`, `roomForBreak` in `plan-actions.ts`; for a daily break also in the routine and on later
  days, `makeDailyRoom`). Its length, time and repeat are in its edit form. It runs on the same timer as a plan with one break segment
  (`isBreakSlot`) with only End break and +5 min; a break taken inside a focus slot keeps its fuller controls. The alarm rings at its end
  and offers the next slot (`offerNextUp`). It logs no focus time and is never mandatory. Skip break starts the slot after it and marks the
  break skipped (`passedBreaks`). Breaks take no number in "Slot 2 of 3" and their
  minutes count nowhere: not in the goal, the schedule's total, the streak or the day's snapshot (Anudeep, 25 Dec 2026).
- The goal card shows one numbered step per slot of today (`SlotSteps.tsx`), not hours of the goal. A step opens its slot. The running one
  fills from left to right with its focus time, and slots without room fold into "+2 more".
- Schedule history is the day from first to last (`day-story.ts`; Anudeep, 26 Dec 2026): not a copy of the schedule and not a log of every click.
  Runs of the same slot in a row are one entry, and its focus and breaks sit under it on a wire (dotted where the timer was stopped). Runs under a
  minute fold into one step. Break slots are entries of their own. Changes to the plan are one line for each kind. Renames stay out, and totals
  belong to Analysis. A slot's edit form has one line about it, only when there is something to say.
- A Server Action called from the browser goes through `reach()` (`src/lib/study-loop/reach.ts`) or has its own `catch`. The call itself fails without a
  connection, and a screen that doesn't expect that stays busy until it is reloaded.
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
  Rows keep their place in the page during a drag and only shift visually; the new order is saved on drop.
- During a break the timer card turns red and shows break controls only: Resume focus, +5 min, +10 min and a
  minutes box (1 to 120) that sets the break counting down from that length.
  Finish comes back with focus (Anudeep, 21 Dec 2026).

## Streaks and freezes

Asked for by Anudeep on 24 Dec 2026; replaces the goal and mandatory slot rule. How it works in the database is in
docs/architecture.md, "Streaks and freezes".

- A day counts at 30 minutes of study in the student's time zone, with their own timer or a room's. Since 25 Dec 2026 focus
  counts only in a study room (see "Focusing in a study room" below). Breaks, pauses,
  time marked away and time offline don't count.
- Streak mode (Anudeep, 25 Dec 2026), Settings > Goal and streak: 30 minutes a day, which everyone starts with, or the daily goal.
  Once set it can't be changed for a month, and the card says until when. It counts from today when nothing was studied
  yet, otherwise from tomorrow. Study rooms count in both. A daily goal is at least 30 minutes everywhere
  (`MIN_GOAL_MINUTES`), but can still be changed at any time, and the streak follows it, from tomorrow once today is started. After the month only the lock ends: the mode
  stays on until it is changed. `StreakModeSettings.tsx`; without
  the migration the card is left out. `dayMinutes(streak)` is what today needs: use it instead of a fixed 30.
- Granted streak (Anudeep, 25 Dec 2026): in daily goal mode, a day that ended just short of the goal can still count. The
  rule is confidential and its numbers are only in the live database (docs/architecture.md, "Granted streaks"); nothing in the
  app may hint at them. The next time the app is opened Buddy keeps the rain off the flame with an umbrella and says why, in
  the `granted` scene of the streak pop-up. The bell says it too. Preview: `?streak=granted`.
- One freeze to start, three at most, and one more for every five completed days in a row. A missed day uses one by
  itself: the streak stays, the day isn't counted, and the five start over. With none left the streak ends. A day missed
  with no streak running uses nothing.
- `StreakPill` (top bar) shows it and opens the week, today's minutes and the freezes. It reads again every five
  minutes, when today should be done, and when a timer or room status changes. Types and words are in
  `src/lib/study-loop/streak.ts`; `useStreak()` gives any client component the latest reading.
- The bell says so on the day after a freeze was used.
- Buddy shows each day gained, and each freeze used the first time the app is open after it, in a pop-up
  (`src/components/streak`, asked for by Anudeep on 25 Dec 2026). A freeze earned with the day is a second scene of the
  same pop-up. `StreakMoments` decides when: never over the tour, an open form or someone typing. A day gained shows the moment
  the 30 minutes are in, also in the middle of a slot or a room's focus, with the timer running on underneath (Anudeep,
  25 Dec 2026; it used to wait for the break, which a 90 minute slot or a room could put off for an hour). Everything else
  waits for the end of the focus. The day's snapshot uses the same pop-up and follows the streak in it. During a break and until its
  alarm is answered, only a day gained or a freeze used is shown; the snapshot and the streak goal's questions wait, and
  whatever is open closes when the alarm rings. What was shown is kept per account on the device (`sb-streak-moments:` in
  localStorage), so a second device shows it once too. Rules and lines: `src/lib/study-loop/streak-moments.ts`.
- A day gained has two scenes (Anudeep, 25 Dec 2026: Duolingo style, a personal achievement). `GainedStage`: at dusk Buddy
  swings a torch at the flame, it goes up, the number rolls over, and his line uses the student's first name. A badge
  marks a first day, a round number or the longest streak yet. `CloserStage`: he climbs today's step towards a flag with
  their exam or goal on it, the days to go tick down by one, and the button is a high five. Without a named exam or goal
  the flag is their streak goal; without that the scene is left out. The tiles add up all study since the day they
  started on it. Words and rules: `src/lib/study-loop/closer.ts` (tested), data: `server/closer.ts`, which reads
  `exam_plans` and `study_days`. Every number is their own; no migration was needed.
- Streak goals (Anudeep, 25 Dec 2026): 7, 14, 30 or 50 days, picked in the welcome screens. Reaching one shows a trophy
  and asks for the next, four at a time, always at least three days ahead. Whoever has no goal is asked when they open
  the app, once a day until they pick; the streak's panel shows the goal, or "Pick one" without one. A goal can't be changed
  until it is reached (Anudeep, 25 Dec 2026). A streak that ends keeps its goal. `src/lib/study-loop/streak-goal.ts` has the choices, the table is `streak_goals`, and `set_streak_goal()` saves.
  Without the migration `my_streak` says nothing about goals and nobody is asked.
- `?streak=gained`, `earned`, `frozen`, `goal` (one reached) or `ask` (the first one) on any app page shows the pop-up with made-up days and saves nothing.
  With `gained`, `&aim=exam`, `soon`, `today`, `skill`, `habit` or `none` tries out what it says about the exam or goal.
- A streak that ended has no pop-up; the pill goes back to 0.
- The daily goal still counts focus mode only, so a day in a room can be done for the streak with the goal not met.
- Without the migration `my_streak` doesn't exist, and the pill is left out.
- `supabase/tests/local/streak_checks.sql` goes through every rule, including clock changes and time zone moves.

## Analysis

Asked for by Anudeep on 26 Dec 2026: simple, readable at a glance, no jargon. No migration.

- The "Analysis" button on Today's goal card opens it. It took the place of the "Behind plan" label, whose pace guess (8 AM to 10 PM)
  is gone from the code. `?view=day|week|month|year&day=<any day in it>` picks the period; without it, this week.
- It adds up `study_sessions.focus_seconds` like the goal card, so today's total is the same on both. A room's shared timer counts
  for the streak only, so it is not in here. The running slot joins when it ends.
- Each day is held against the goal it had (`daily_progress`). The page never mentions the streak or how its days were counted; keep it so.
- Hours of a day use `study_spans`, so pauses are left out; without spans, and in longer periods, a session runs on from its start.
- "What to do next" shows only for a period with today in it: revisions due, the subject without focus the longest (7 days or
  more, with topics left), and the topics a week the exam or goal date asks for.
- A gain over the period before is said as one; otherwise only the earlier number is shown. Buddy's note (`buddyNote`) says one true thing.
- Rules and words: `src/lib/study-loop/analysis.ts` (tested), data: `server/analysis.ts`, screen: `src/app/(app)/analysis`.

## Study rooms

Asked for by Anudeep, 22 December 2026. **No webcam, microphone, WebRTC, video service or recordings, ever.**

- How it works is in `docs/architecture.md` ("Study rooms"); the migration is `20261222180043_study_rooms.sql`, applied to the hosted project. Code is in
  `src/lib/rooms`, `src/app/(app)/rooms` and `src/components/shell/RoomSync.tsx`.
- The student keeps their seat on every screen, so they can run their own focus timer on Today while in a room. The two
  timers are separate: room time doesn't count towards the daily goal.
- `roomClock()` in `timer.ts` and `private.room_phase()` in SQL work out the same phase. Change them together.
- Clients can't broadcast. Only the database functions do, so a new room event needs a change there.
- Friends are found by exact username. Every account gets one when it is made, from the first name and four digits
  (`maya4821`, `private.new_username()` in `20261225151834_usernames.sql`); it can be changed in Settings > Account or
  Rooms > Study mates. Finding someone shows who it is before a request is sent, and the bell lists requests to answer.
- An invite link (`/rooms?invite=<code>`) opens `rooms/InviteModal.tsx`: the room, who is inside and the seat to accept. It
  reads `study_room_invite()` from `20261225150514_room_invites.sql`; without that function it still works, but can't show the room.
- `next` is carried through login, sign-up, the confirmation email and the welcome screens (`withNext` in `lib/auth/paths.ts`),
  so new people reach their invite too. They aren't offered the tour then; it is in Settings.
- `shell/RoomCues.tsx` plays and says what the room timer does, on every screen.

### Focusing in a study room

Asked for by Anudeep, 25 December 2026. Migration `20261225154209_focus_rooms.sql`.

- Starting the focus timer seats the student by itself, in the database: the room they are in, else The Common Room,
  also when a lost connection took them out of another room (Anudeep). If the page is still open and no timer is on, it takes the old seat back. Being in any room keeps the streak, private ones too.
- The Common Room ("Study hall" until migration `20261225180210_common_room.sql`) is a public room without a host (`ownerId` null, 20 seats). Everyone there runs their own timer, so it has no
  room timer or desk. Another one, "The Common Room 2", opens when they are full. What strangers see there is each person's choice, see
  "Lively rooms" below.
- **The Common Room is where everyone starts** (Anudeep, 26 December 2026, migration `20261226132136_common_room_default.sql`). It has no join
  button anywhere: the timer seats people, closing StudyBuddy takes them out. The app says they join by focusing; Anudeep had the line about leaving taken out. It has no "Leave room" either, but
  they can move to any other room. Whoever moves still shows up in The Common Room for the rest of that visit, following
  their privacy choices, with the name of the room they went to, private ones too (Anudeep, `20261226133125_moved_room_name.sql`; not for someone who can't see their name). The same goes for someone who opened another room
  first (`20261226133917_everyone_in_common_room.sql`), timer or not. The first common room is never tidied away.
- **Empty rooms are deleted** a day after the last person left (Anudeep, `20261226200113_empty_rooms.sql`), private ones too, by a job every ten minutes. Study time and streaks stay.
- Whoever focuses always finds their seat: until the page knows about it, Rooms and Today show loading tiles (`known` in the room store), and a page that lost sight of it looks again (`findSeat`, `RoomSync`). People who are not in your room have a card too (`FaceModal`).
- Rooms forms follow the room: settings, host tools and "Close room" only work on a room you host right now, and shut if you lose it. A card shuts when its person leaves. "Leave room" asks only while a timer or break is running, because only then you move to the common room.
- Today shows who is in The Common Room by default, also to someone who isn't in a room (`CommonPeople`), as video-call style tiles with pictures, as on Rooms; never a camera.
- Every other room, a student's own public one too, can be left. While the timer runs that asks first and leads back to The Common Room.
- Settings > Study rooms > "Focus in a study room" turns the automatic seat off (`profiles.auto_room`) and takes them out of The
  Common Room. Then focus outside a room doesn't count, and `OutsideNote` says so at the timer, on Rooms and in the
  streak panel.
- Nothing else costs a streak: not a locked phone, a lost connection, a full room or a room that closes. Everything
  studied before the migration stays counted.
- `RoomIntro` explains it once per device (`sb-room-told:` in localStorage), when a timer first seats someone.
- **A locked phone is not a closed app** (Anudeep, for people who study from books, migration `20261226130821_quiet_phones.sql`). It goes quiet
  without a goodbye, so it keeps its seat while the room's round goes on, through the break they set (5 minutes more for both), and for 15 minutes
  after their timer is over. The room's focus counts to the end of that round, never more, and the others see them focusing
  until then. A host who is quiet for 5 minutes doesn't keep the others from the room's timer.
- **Closing StudyBuddy leaves every room** (Anudeep, migration `20261225184430_exit_rooms.sql`): the page says goodbye on its way out
  (`/api/rooms/exit`), and the seat ends 5 minutes later unless they are back or have another tab open. Logging out does the
  same (`20261225191711_exit_rooms_grace.sql`). Room time in those 5 minutes doesn't count for the streak. While their focus timer runs the seat
  stays until the timer is over, and that time still counts. The next timer starts in The Common Room.
- **Private rooms have no priority** (Anudeep): the timer never puts anyone in one, and lists don't put them first. Whoever joins
  one stays there. From there they still see who is in The Common Room and what each does, on Today and Rooms at the large tiles (`CommonPeople` in `LiveRoom`, `CommonStage` in `RoomStage`: a picture, a name bar, dashed empty seats; never a camera).

### Lively rooms

Asked for by Anudeep, 25 December 2026. Migration `20261225164335_lively_rooms.sql`. Applied to the hosted project. Everything shown is real; nothing is simulated.

- **At a desk:** status with minutes, today's time, streak, top badge, who they study side by side with. The lamp glows while they
  focus. Clicking a desk opens `PersonModal`: cheer, nudge, study side by side, add friend, block, and the host's actions.
- **News** (`RoomNews`): the last things that happened, most with one tap to answer. While someone focuses, cheers only float over
  their desk; `RoomCues` tells them at the break, on every screen. A nudge only goes to someone who isn't focusing, once per ten minutes.
- **Together** (`Together`): everyone's study time in this room today, and the next hour mark (1, 2, 5, 10 and on). Reaching it is
  celebrated once. The line under it says who studies along, and how many days you have studied together.
- **Sprints:** 15, 25 or 50 minutes in The Common Room, each on their own timer, with a result at the end. Rooms with a host use
  their shared timer, with a line after each round about who did it with you.
- **Badges** (`badges.ts`, `private.room_badges()`): streaks, hours studied and sprints finished. The same steps are in both.
- **Privacy** ("What others see" in the room, `PrivacyModal`, and the same `PrivacyControls` in Settings): who sees name, subject, time, and streak, who can cheer and ask, and
  whether study mates see you studying. It is enforced in the database, for friends and hosts too. The room's total counts everyone.
- **Display name** (Anudeep, 27 December 2026, migration `20261226185855_room_display_name.sql`): `room_privacy.room_name`, edited at the top of
  "What others see" and in the first-time pop-up (`RoomIntro`). Rooms show it instead of the first name, everywhere `private.view_of()` gives a name.
  Empty goes back to the first name. The list of study mates and friend requests keep the account's name.
- **Host** (`HostTools`): lock, who invites, who runs the timer, cheers on or off, new invite code, remove and let back in, make
  someone else host. Blocking someone in a room you host also takes them out.
- The app also works without the migration: the new parts are then hidden.
- Tests: `supabase/tests/local/lively_room_checks.sql` and `src/lib/rooms/lively.test.ts`.

## Settings sections

Anudeep asked (27 Dec 2026) that each option sits only in the section it belongs to. The list is in `settings/page.tsx`; put
a new option in the section that fits, or add a section there.

| Section | Address | Holds |
| --- | --- | --- |
| Account | `#account` | Who is logged in, username, Advanced (log out, delete account) |
| Goal and streak | `#goal` | Daily goal, streak mode |
| Exam and tests | `#exam` | What they work towards, whether they take tests |
| Study rooms | `#rooms` | Joining a room on focus, what others see (`#room-privacy` goes straight to it) |
| Notifications | `#notifications` | Browser alerts, slot reminders. `#alarm`, its old address, still opens it |
| Sounds | `#sounds` | Volume, timer sounds, break alarm |
| Appearance | `#appearance` | Light or dark |
| Buddy | `#buddy` | How he looks, moves, talks and sounds; his tour |

Under 860px the sections show as columns above the open one, so none is out of sight.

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

## Emails

- Two are sent, both by Supabase Auth: the sign-up confirmation and the password reset. Designs, subjects and the dashboard steps
  are in `supabase/README.md`, "Emails".
- They go out through custom SMTP from a Gmail address (27 December 2026), at most 500 a day and 30 an hour. Gmail put every test
  in spam, whatever the design. Anudeep chose to stay on Gmail and tell people to look there (`EmailSent` in `FormBits.tsx`, the
  forgot password page, the login message) until there is a domain.
- A reset link is spent when the new password is saved, not when it is opened, so mail scanners can't use it up.

## Legal pages

- `/privacy` and `/terms` (`src/app/(legal)`) are static and share `src/components/legal/LegalPage.tsx`. Each is a list of
  sections; the contents list and numbers follow from it.
- `src/lib/legal/details.ts` holds the last updated dates and the facts only the owner knows (operator, contact email,
  minimum age, response time, governing law). A missing one shows as a marked placeholder on the page.
- They say what the code does. When a feature starts keeping, sharing or sending something new, change the policy and its date.
- Settings > Account ends with a closed Advanced section (`AdvancedSettings.tsx`) holding Log out and Delete account; Anudeep
  asked for both there (2026-12-25). Delete account (`DeleteAccount.tsx`) opens Buddy's
  goodbye (`Goodbye.tsx`), then `delete_my_account()` removes the
  login and, through the foreign keys, every row the person owns. Anudeep asked for a sad, crying Buddy who asks them to stay
  (2026-12-25; this replaces "no reasons to stay"). It is still one question: Delete account works from the first moment and
  what is deleted is always spelled out. Buddy only says true things (`goodbye-lines.ts`). A new table with user data needs `on delete cascade` to `profiles`;
  `supabase/tests/local/delete_account_checks.sql` looks through every table for leftovers.

## Google login (built, set aside)

Anudeep set this aside on 25 December 2026 until he buys a domain. **Don't delete it, build it again or switch it on**
until Anudeep says there is a domain.

- Why: to verify an app, Google wants its homepage and privacy policy on a domain the owner has verified as theirs, and
  says not to use a platform's address. `studybuddy-space.vercel.app` belongs to Vercel. Unverified, the Google screen can't show StudyBuddy's name.
- The switch is `GOOGLE_LOGIN` in `src/lib/auth/google.ts`, now `false`. Off, there is no button on `/login` or `/signup`,
  `/auth/callback` answers 404, and `/privacy` and `/terms` don't mention Google. Nothing else depends on it.
- The code: `GoogleForm.tsx` and `continueWithGoogle` in `src/app/(auth)`, `src/app/auth/callback/route.ts`,
  `src/lib/auth/google.ts` and its test, and the error redirect for `/` in `src/lib/supabase/proxy.ts`. How it works is in
  `docs/architecture.md`, Authentication. It needs no migration and no new environment variable.
- It worked with real Google accounts on `http://localhost:3100` on 24 December 2026. It has never been live.
- The Google provider is still on in Supabase, and nothing in the app uses it. Accounts made with Google keep their data. One
  without a password can get in through "Forgot password?", if the email reaches it.

To resume, once there is a domain:

1. Add the domain to the Vercel project and set `NEXT_PUBLIC_SITE_URL` there to it.
2. In Supabase, under Authentication > URL Configuration, make it the Site URL and add `https://<domain>/**` to the redirect
   URLs. Keep `http://localhost:3100/**`.
3. Fill in the placeholders in `src/lib/legal/details.ts`: Google checks the privacy policy.
4. Verify the domain in Google Search Console with an account that is an owner or editor of the Google Cloud project.
5. In Google Cloud, under Google Auth Platform > Branding, set the authorized domain, homepage, `/privacy` and `/terms`. Check
   under Audience that the app is published, not in Testing. The OAuth client keeps
   `https://xgiwkxrhknuubuqkulvw.supabase.co/auth/v1/callback` as its redirect URI.
6. Set `GOOGLE_LOGIN` to `true` and update both dates in `src/lib/legal/details.ts`.
7. Run the four checks. Then test on localhost: a new and a returning Google account, one that already has a password,
   cancelling, logging out, and password login.
8. Ask Anudeep before pushing: a push to `main` goes live. Then verify the branding in Google Cloud, since Google has to
   be able to open the homepage and the privacy policy.

## Welcome screens

- `/welcome` asks a new account seven questions (name, aim, target and date, first subjects, time now, daily goal, streak goal) and ends
  on what the goal adds up to. Every number shown comes from the person's own answers; don't add made-up statistics.
- After the goal, "30 minutes a day keeps your streak alive" (`StreakStep.tsx`) lets the person try a study day and a
  missed day with Buddy. It asks nothing and saves nothing. The first streak goal comes after it.
- It shows once: `profiles.onboarded_at` is set by finishing. Accounts made before it existed never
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

- Nine stops in the order of a day: syllabus, slots, timer, streak, streak freezes, revision, calendar, rooms, bell. Words,
  targets and Buddy's acts are data in `src/lib/tour/stops.ts`; a stop's `target` is a CSS selector, so renaming one of
  those classes means changing it there (without it the whole page is lit).
- `TourGuide` sits in `AppShell` and loads `TourStage` only while a tour is on. `src/lib/tour/state.ts` holds the step in
  sessionStorage, so it survives page changes and a refresh. Nothing is written to the account.
- `/welcome` calls `offerTour()` on its way to Today, so only new accounts are asked. Settings > Buddy starts it again.
- During the tour the page underneath is inert and `RoamingBuddy` is hidden. It ends by itself if a break alarm rings.
- `place.ts` decides where the card goes; the notes come from `src/lib/buddy-sounds.ts`.

## Phone layout

Asked for by Anudeep on 23 Dec 2026. Only widths under 768px change; the rules are in docs/DESIGN.md, Layout.

- `src/styles/mobile.css` holds the shell and kit rules and loads last of the global sheets. Each screen keeps its own phone rules in the last media query of its CSS file.
- `src/lib/phone.ts`: `isPhone`, `useKeyboardInset` (keeps a sheet above the keyboard) and `useSheetDrag` (pull down to close).
- `components/shell/MobileTitle.tsx` draws the title and back arrow, and keeps the browser bar the page colour. A page with unsaved work can stop back by cancelling the `sb-back` event, as the note editor does.
- A form in a `Modal` gives its button row `sb-sheet-actions`, and its buttons `sb-sheet-main` and `sb-sheet-cancel`.
- Leaving something out on phones is done in CSS, with a comment saying where else it can be found. `RevisionsDue` in `AppShell.tsx` is the number on the Revision tab.
- `src/app/manifest.ts` lets people add StudyBuddy to the home screen, where it opens without browser bars.

## Not built yet

- **Subtopics:** the database, loader and `addSyllabusItem` support them and the screen lists existing ones, but there is
  no way to add one.
- **To-dos and deadlines:** the database supports them, but no screen or loader does since Calendar replaced Planner.
- **Study groups:** tables, policies and functions exist, but no screens use them. Friends are added from Rooms.
- **Time zone setting:** stored on the profile with no screen to edit it. `profiles.revision_ladder` is no longer read by the app:
  the schedule is each subject's own.
- **Google login:** built but switched off until there is a domain. See "Google login".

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
