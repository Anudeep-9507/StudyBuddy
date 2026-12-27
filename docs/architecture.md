# StudyBuddy architecture and data model

Status: proposed for the MVP (December 2026). Covers the stack, the module
layout, authentication and the database. The UI follows `DESIGN.md` and the
existing component kit; nothing here changes it.

## Stack

| Concern | Choice |
| --- | --- |
| App | Next.js (App Router) with TypeScript, deployed on Vercel |
| Database | Supabase Postgres, schema in `supabase/migrations` |
| Auth | Supabase Auth with cookie sessions through `@supabase/ssr` |
| Data isolation | Row Level Security on every table in `public` |
| Live presence | Supabase Realtime: Presence channels plus changes on `shared_status` |
| Study rooms | Supabase Realtime: private channels with Presence, and Broadcast sent by the database. No audio or video |

One Next.js app and one database. No separate API service: pages read with
the Supabase server client in Server Components, and writes go through
Server Actions or the browser client, with RLS as the security boundary.
Multi-step writes that must be atomic (completing a topic and scheduling its
revisions) are Postgres functions called with `rpc()`.

## Module layout

```
src/app/(auth)/        login, signup, forgot-password, update-password and their server actions
src/app/welcome/       the first-run questions, before the app
src/components/tour/   Buddy's one-minute tour, over the app
src/app/auth/confirm/  where links in auth emails land
src/app/auth/callback/ where Google logins land (switched off for now)
src/app/(app)/         today, analysis, syllabus, revision, calendar, rooms, settings
src/components/        the ported design-system kit and the shell
src/lib/supabase/      server.ts, client.ts, proxy.ts (session refresh), database.types.ts
src/lib/auth/          getViewer() (server), redirect rules, error copy
src/lib/<feature>/     queries and actions per feature: study loop, planner, social
src/proxy.ts           runs updateSession() on every request
supabase/migrations/   SQL, applied in filename order
supabase/tests/        schema checks
```

Features import from `lib/supabase` and their own folder only. No
repository layer or ORM on top of supabase-js.

## Authentication

- Supabase Auth with email and password, plus password reset. New addresses must be
  confirmed by email. Temporary ones are refused, by the sign-up page and by a trigger on `auth.users`
  (`20261223180000_block_temporary_emails.sql`, list refreshed nightly).
- Google login is built but switched off (`GOOGLE_LOGIN` in `src/lib/auth/google.ts`) until StudyBuddy has its own domain;
  see "Google login" in `handoff.md`. When on, "Continue with Google" on both screens starts in a server action (`signInWithOAuth`) and ends at
  `/auth/callback`, which swaps the code for the session cookie and opens the welcome screens or `next`. The same
  trigger makes the profile; the callback adds Google's picture and, for a new account, the browser's time zone.
  Supabase links a Google login to an existing account with the same email. Failures show on `/login?error=…`.
- `src/proxy.ts` (Next.js 16's replacement for middleware) refreshes the
  session cookie on each request, sends signed-out visitors to
  `/login?next=…`, and sends signed-in visitors away from the sign-in
  screens. `next` only accepts same-site paths.
- Server code checks the user with `supabase.auth.getUser()` (or
  `getClaims()`), never by trusting the cookie contents alone.
- A database trigger creates the `profiles` row when an auth user is
  created, reading `display_name` and `timezone` from sign-up metadata. The
  sign-up form sends the browser's time zone.
- Only the anon (publishable) key reaches the browser. The service role key
  is not needed by the app in the MVP.

## Data model

```
auth.users 1─1 profiles
profiles 1─* subjects 1─* chapters 1─* topics 1─* topics (subtopics, one level)
topics 1─* revisions                    (one row per round)
profiles 1─* plan_items                 (study slots, to-dos, breaks, deadlines)
profiles 1─* study_sessions             (links to subject, topic, plan item, revision)
profiles 1─* daily_targets              (per-day goal overrides)
profiles *─* profiles via friendships   (pending, accepted)
study_groups 1─* group_members *─1 profiles
profiles 1─* study_rooms 1─* study_room_members *─1 profiles
profiles 1─* study_spans, study_days    (counted study, and how each day went)
profiles 1─1 user_streaks               (streak, freezes, progress to the next freeze)
profiles 1─1 shared_status              (what friends and group mates see)
```

### Conventions

- `uuid` primary keys from `gen_random_uuid()`; `timestamptz` for instants,
  `date` for calendar days in the user's time zone.
- Every user-owned row has `user_id`, defaulting to `auth.uid()`, so the
  client never sends it.
- Children reference their parent by `(parent_id, user_id)`. A row can't
  point at another user's parent even if a policy had a bug. Optional links
  use `on delete set null (column)` so `user_id` is kept.
- Status values are `text` with check constraints rather than enums, so they
  are easy to extend in later migrations.
- States that depend on today (due, overdue, upcoming, now, next) are
  derived from dates, not stored.

### Tables

**profiles**: display name, unique `username` (for finding friends; made at
sign-up from the first name and four digits, and changeable), `timezone` (IANA, validated), `daily_goal_minutes` (default 120),
`revision_ladder` (no longer read by the app; the schedule is
`subjects.revision_ladder`, or 1, 3, 7, 14, 30 when it is empty),
`week_starts_on`, `theme`, `buddy_muted`, `buddy_hidden`, `onboarded_at`.

**subjects / chapters / topics**: ordered by `position`. A subtopic is a
topic with `parent_topic_id`; a trigger keeps it to one level and in its
topic's chapter, and moving a topic moves its subtopics. Topic `status` is
`not_started | in_progress | studied | revised` with `studied_at`. `subjects.exam_date`
and `archived_at` support exam aspirants and finished subjects. A topic holds one note:
`note` is its title (140 characters, shown in the Revision table) and `note_body` its description
(10,000 characters), both written on `/revision/notes?topic=<id>`.

**chapter_coverage / subject_coverage** (views): top-level topics count
toward coverage; a chapter counts as studied when all its topics are. These
feed the CoverageMeter ("18 of 30 chapters · 11 revised").

**revisions**: `topic_id`, `round`, `total_rounds`, `due_on`,
`completed_at`, `outcome` (`got_it | shaky`). Unique per topic and round,
with a partial index on open rounds by due date for the revision inbox.

**plan_items**: the daily planner. `kind` is `session | task | break`,
`status` is `planned | done | skipped`, with `plan_date`, optional
`start_time`, `duration_minutes`, optional `due_at` (a deadline), a one-line
`note` (140 characters) and optional subject and topic. A to-do without a
date sits in the planner inbox. `mandatory` marks a slot that is
done only after its full time. It does not affect the streak.

**study_sessions**: `technique` (`stopwatch | pomodoro | custom`),
`segments` (jsonb timer plan and progress), links to subject, topic, plan
item and revision, `started_at`, `paused_at` (while paused), `paused_ms`, `ended_at`, `focus_seconds`,
and `local_date` (set by trigger from the profile time zone). At most one
open session per user.

**daily_targets** and the **daily_progress** view: focus minutes against the
goal per day, for the commitment line, the day's snapshot and weekly
summaries. Changing the usual goal writes rows for past days, so they keep
the goal they had. Today gets one only in daily goal streak mode, once it
is started: a new goal then starts tomorrow. The streak does not use this table. `mandatory_left` is no longer read by the app.

**study_spans / study_days / user_streaks**: the streak. See
"Streaks and freezes" below. Students can read their own rows; only the
database writes them.

**test_settings / tests**: whether the student takes tests (no row means not
asked yet), and their tests: name, optional subject, date, `taken`, and
`score` out of `max_score`. A result needs a taken test, and a score can be
below zero for exams with negative marking.

**friendships**: one row per pair, requested then accepted. Only the
addressee can accept, and only `status` can change. Declining, cancelling
and unfriending delete the row.

**study_groups / group_members**: small groups (8 by default, 12 at most)
with a `daily_commitment_minutes` and an invite code. The creator becomes
the owner member; others join with `join_group(code)`. Members can leave and
the owner can remove members.

**shared_status**: one row per user with `presence`
(`studying | break | done | away`), a short `activity` line,
`today_minutes` and `goal_minutes`. It drives Study mates in Rooms
and is published to Realtime.

**announcements**: one line from the admins, readable by anyone signed in until `ends_at`.

**study_rooms / study_room_members**: co-study rooms. A room has a name, `privacy`,
`capacity` (2 to 20), `focus_minutes`, `break_minutes`, an invite code and its
timer as timestamps (`timer_phase`, `timer_started_at`, `timer_paused_at`,
`timer_round`). Focus and break follow from those, so nothing is written when a
phase ends. A member row is a seat plus the desk's `subject` and `note`; one
person has one seat at a time, and the row stays after they leave so they can
come back to a private room without its code. See "Study rooms" below.

### Study rooms

- **Writes** go through the functions below only. Each checks the caller and
  tells the room with `realtime.send()`; the tables are read-only to the API.
- **Channels** are private. `room:<id>` carries Presence and the `members`,
  `room` and `timer` broadcasts, for people seated there; clients may share
  presence but not broadcast. `rooms:lobby` tells the directory to read again,
  and study mates too when a friend request is sent, answered or withdrawn.
- **Presence** says who is connected and whether they are studying, on a break
  or away. The student's own choice is saved with their seat (`desk_status`),
  and a page that loads sets it back to
  studying: the buttons for a break and for being away are gone.
- **Seats are leases.** An open tab renews `last_seen_at` every two minutes. A
  seat not renewed for five is free again. `tidy_study_rooms()` clears
  stale seats and deletes rooms that have been empty for a day (`is_abandoned()`), all but the first common room. It runs
  when someone creates, joins or leaves a room, and every ten minutes (pg_cron job `tidy-study-rooms`). When the last person leaves, the timer stops.
- **Quiet seats.** A seat that isn't renewed but was never given a goodbye (`exiting_at`) is most likely a locked phone. `seat_taken()` keeps
  it through the round of the room's timer (`round_end()`), a break of their own timer (`pause_end()`) or 15 minutes after that
  timer, and `seat_ranges()` counts the room's focus to the end of that round. `my_study_room()` tells the others with
  `quiet` and `hereUntil`.
- **The host runs the timer.** While the host isn't in the room, or is quiet, anyone there can.
- In the app, `src/lib/rooms/store.ts` holds the connection for every screen;
  `RoomSync` in the top bar starts it, and `RoomCues` plays and says what the
  timer does on every screen.
- **Focusing takes a seat.** A trigger on `study_sessions` calls
  `private.seat_user()` when a focus timer starts or resumes. `study_sessions.roomed`
  says whether the session counts for the streak: `leave_study_room()` turns it
  off for someone with `profiles.auto_room` off (anyone else stays in the common room, or
  moves to it, while they focus), joining a room turns it on, and clients can't change it. A seat stays
  taken while its owner's timer runs, without being renewed. It never puts anyone in a private room, not even back
  into one a lost connection took them out of. `exit_study_room()` marks a seat (`exiting_at`) when the page closes or they log out; it ends
  5 minutes later unless it is renewed, and `seat_ranges()` counts none of the room's time after the mark. Starting or stopping in a public room tells the lobby, for those who watch it from a private one.
- **Common rooms** ("The Common Room", "The Common Room 2") are public rooms with `owner_id` null. They are opened under an
  advisory lock when no seat is free, and can't have a shared timer. `study_room_members.hall_id` is the common room someone moved
  from on this visit; `list_study_rooms()` returns those people as `moved`, with their room's name. Null means they
  came from outside: they show in the first common room, which `tidy_study_rooms()` never deletes. `take_seat()` carries it along.

- **What someone sees of someone else is decided in one place**, `private.view_of(viewer, person, private room?)`: it joins
  their `room_privacy` choices, friendship and `user_blocks`. `my_study_room()`, the directory, the mates list, the news, cheers
  and requests all go through it. Hidden things are left out of the answer, so they never reach the browser. A person without a
  `room_privacy` row has the defaults written there and in `src/lib/rooms/privacy.ts`. Change them together. It also picks the name:
  `room_privacy.room_name` if they set one, else the first word of `profiles.display_name`.
- **Broadcasts carry no data.** `members`, `room`, `timer` and `moment` only say that something changed; each client reads
  `my_study_room()` again and gets its own view.
- **News** (`room_events`) is written by the triggers and functions that do the thing, never by a client. It is deleted after a day.
- **The shared total** adds up `study_spans.room_id` for the day, plus what is running now. Spans get their room when they are
  written, so moving rooms settles the focus so far first (`private.settle_focus()`).
- **Lock order:** a person's focus session, then their seat, then the room. Functions that change several of these take them in
  that order, and take rooms `for no key update`, so people acting at once don't deadlock.
- **Hosts** act through `private.require_host()`. `removed_at` on a seat keeps someone out until they are let back in; if they
  were focusing they move to a common room and keep their streak.

### Security (RLS)

- Owner-only for all study data: syllabus, revisions, plan, sessions,
  targets. Views use `security_invoker` so the same rules apply.
- Friends and group mates can read each other's profile and
  `shared_status`, nothing else. A pending request lets both sides see each
  other's profile so the request can be answered.
- Anyone signed in can see public rooms, and the people in them as far as those people allow. `study_room_members` can only be
  read for oneself, and `study_rooms.invite_code` can't be read from the table. Private rooms show only to people who own or have joined them,
  and to someone holding the invite code (`study_room_invite`).
- `find_profile_by_username` matches exact usernames only, so the user list
  can't be browsed.
- Membership checks are `security definer` helpers in a `private` schema
  that the Data API doesn't expose, which avoids policy recursion.
- `anon` has no access to any table or function.
- Admins are the rows of `private.admins`. They have no extra table rights: everything goes through `admin_*` functions, which refuse
  anyone else. A suspended account (`auth.users.banned_until`) is also refused by `profiles`, `study_sessions` and
  `private.require_user()`, because an access token outlives the suspension by up to an hour.

### Postgres functions

| Function | Owner | Purpose |
| --- | --- | --- |
| `find_profile_by_username(text)` | this migration set | look up one person to befriend |
| `join_group(text)` | this migration set | join a group by invite code, respecting its size |
| `start_topic`, `complete_topic`, `uncomplete_topic` | study loop | topic progress in the syllabus (no revisions) |
| `set_revision_schedule`, `add_to_revision`, `complete_revision`, `uncomplete_revision` | study loop | a subject's revision schedule; schedule or shift revision rounds atomically |
| `create_study_room`, `join_study_room`, `leave_study_room`, `update_study_room`, `close_study_room` | rooms | rooms and seats, with capacity and invite codes |
| `keep_study_seat`, `update_desk_note`, `control_room_timer` | rooms | the seat's lease, the desk, the shared timer |
| `join_any_study_room` | rooms | a seat in whichever room suits, and the running focus session counts again |
| `my_streak` | streak | closes any past days, then returns the streak, freezes, today's study and the last seven days |
| `set_streak_mode` | streak | sets what a day needs, 30 minutes or the daily goal, for a month |
| `invite_friend(uuid)`, `my_room_invites()`, `answer_room_invite(text)` | rooms | a study mate's invite to the room its sender is in, for three hours. `room_invites` is only reached through these; the private topic `person:<id>` tells the friend's pages to read them again |
| `study_room_invite(text)` | rooms | the room behind an invite code, before joining it |
| `room_signal`, `ask_pair`, `answer_pair`, `end_pair` | rooms | cheers, nudges, and studying side by side |
| `start_sprint`, `join_sprint`, `finish_sprint` | rooms | sprints in common rooms |
| `set_room_rules`, `renew_room_code`, `remove_from_room`, `let_back_in`, `list_removed`, `hand_over_room` | rooms | what only the host can do |
| `block_user`, `unblock_user`, `sent_friend_requests` | rooms | blocking, and requests waiting for an answer |
| `my_study_room`, `list_study_rooms`, `list_study_mates` | rooms | the room you're in, the directory, friends and what they're doing |

### Admin

`is_admin()` says whether the caller is one. All others begin with `private.require_admin()`; those that change something write to
`private.admin_log`, which points at people instead of naming them.

| Functions | Purpose |
| --- | --- |
| `admin_overview`, `admin_students`, `admin_student`, `admin_rooms`, `admin_feedback`, `admin_announcements` | what the pages show |
| `admin_update_student`, `admin_confirm_email`, `admin_set_suspended`, `admin_delete_student`, `admin_export_student` | one account |
| `admin_rename_room`, `admin_close_room`, `admin_set_feedback_done`, `admin_delete_feedback`, `admin_announce`, `admin_end_announcement` | rooms, feedback, announcements |

### Streak mode

Asked for by Anudeep on 25 Dec 2026, in the `streak_mode` migration.

- `streak_modes` has a row for each time someone set a mode. The latest one
  whose `starts_on` has come is in force; without one it is 30 minutes.
- `locked_until` is a month after it was set, on the person's own calendar.
  `set_streak_mode()` refuses a change before then with a 409, and clients
  can't write the table.
- `study_days.target_seconds` is what that day needs. It is set
  when the day is added. Before `profiles.daily_goal_minutes` changes, a trigger
  brings the streak up to now and gives today the new goal, unless today is
  started (`private.day_begun()`: any focus, in a room or not, or the timer on).
  So a lower goal cannot save a day that is under way (`goal_until_started`
  migration; `begun` in `my_streak()` tells the app). A new mode sets
  it again for today when nothing was studied, or else waits for tomorrow.
- After the month only the lock ends. The mode stays on until it is changed.
- The target is never under 30 minutes, and `profiles` and `daily_targets`
  refuse a goal under 30.

### Granted streaks

Asked for by Anudeep on 25 Dec 2026, in the `granted_streak` migration.

- In daily goal mode, a day that ends just short of the goal can be granted:
  `study_days.granted`, with `status = 'completed'`. It counts like any other
  completed day and uses no freeze. Never under 30 minutes.
- `private.grants_day()` decides it once, when `sync_streak()` closes the day.
- How close, and how often, is confidential. This repository is public, so the
  numbers are only in `private.streak_grants` on the live database. Never write
  them in code, tests, docs, commit messages or anything the app shows. Without
  a row nothing is granted.

### Streaks and freezes

Rules set by Anudeep on 24 Dec 2026, in migration
`20261224183641_streak_freezes.sql`. The app only shows what `my_streak()`
returns; it never sends minutes or a streak.

- A day is completed at 30 minutes of study, or at the daily goal (see
  Streak mode below), focus timer and room timer
  together, between two midnights in the profile's time zone.
- Triggers on `study_sessions`, `study_rooms` and `study_room_members` save
  each stretch of counted time as a `study_spans` row. Pauses, breaks and
  time marked away are left out, and so is a room seat whose lease has run
  out. Overlapping spans are merged when they are added up, so focus mode
  inside a room counts once. Focus outside a room (`roomed` false) isn't saved:
  `run_started_at` is null then.
- A room seat is counted up to `counted_until`; what the student is doing is
  in `desk_status`, and only `auto` counts.
- `study_days` keeps where each day starts and ends as instants. A daylight
  saving change makes a 23 or 25 hour day, and a new time zone moves only the
  end of the open day, so no moment belongs to two days.
- Past days are closed in order, under a lock on the `user_streaks` row, the
  next time anything asks. The result is the same however late that is, so
  there is no scheduled job. A missed day uses a freeze if there is a streak
  to keep and a freeze left; otherwise the streak is 0.
- Five completed days in a row earn a freeze, up to three held. Any missed
  day, frozen or not, puts that count back to 0.
- `private.rebuild_streak(user)` replays a student's whole history.
- `streak_goals` (migration `20261225080723_streak_goals.sql`) has one row per
  streak goal. The one without `reached_on` is being worked on.
  `set_streak_goal(days)` adds it (or changes it, which
  the app no longer offers), and `my_streak()` marks it
  reached on the first completed day since it was set with a streak that long,
  even if the streak has ended by then.

## Decisions left for later phases

- **Reminders and alarms**: browser notifications in the MVP; push or email
  later.
