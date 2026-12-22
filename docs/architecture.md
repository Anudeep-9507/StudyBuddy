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
| Video rooms | LiveKit Cloud, added in the live rooms phase |

One Next.js app and one database. No separate API service: pages read with
the Supabase server client in Server Components, and writes go through
Server Actions or the browser client, with RLS as the security boundary.
Multi-step writes that must be atomic (completing a topic and scheduling its
revisions) are Postgres functions called with `rpc()`.

## Module layout

```
src/app/(auth)/        sign-in, sign-up, forgot-password, update-password and their server actions
src/app/welcome/       the first-run questions, before the app
src/components/tour/   Buddy's one-minute tour, over the app
src/app/auth/confirm/  where links in auth emails land
src/app/(app)/         today, syllabus, revision, calendar, rooms, settings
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

- Supabase Auth with email and password, plus an emailed sign-in link and
  password reset. Google can be added later once its OAuth client exists.
- `src/proxy.ts` (Next.js 16's replacement for middleware) refreshes the
  session cookie on each request, sends signed-out visitors to
  `/sign-in?next=…`, and sends signed-in visitors away from the sign-in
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

**profiles**: display name, optional unique `username` (for finding
friends), `timezone` (IANA, validated), `daily_goal_minutes` (default 120),
`revision_ladder` (default `{1,3,7,21}` days after studying),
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
date sits in the planner inbox. `mandatory` marks a slot the day's streak
depends on.

**study_sessions**: `technique` (`stopwatch | pomodoro | custom`),
`segments` (jsonb timer plan and progress), links to subject, topic, plan
item and revision, `started_at`, `paused_at` (while paused), `paused_ms`, `ended_at`, `focus_seconds`,
and `local_date` (set by trigger from the profile time zone). At most one
open session per user.

**daily_targets** and the **daily_progress** view: focus minutes against the
goal per day, for the commitment line, streaks and weekly summaries.
`mandatory_left` counts the day's mandatory slots that are not done; a day
counts towards the streak when its goal is met and none are left.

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
`today_minutes` and `goal_minutes`. It drives PartnerItem and GroupPulse
and is published to Realtime.

### Security (RLS)

- Owner-only for all study data: syllabus, revisions, plan, sessions,
  targets. Views use `security_invoker` so the same rules apply.
- Friends and group mates can read each other's profile and
  `shared_status`, nothing else. A pending request lets both sides see each
  other's profile so the request can be answered.
- `find_profile_by_username` matches exact usernames only, so the user list
  can't be browsed.
- Membership checks are `security definer` helpers in a `private` schema
  that the Data API doesn't expose, which avoids policy recursion.
- `anon` has no access to any table or function.

### Postgres functions

| Function | Owner | Purpose |
| --- | --- | --- |
| `find_profile_by_username(text)` | this migration set | look up one person to befriend |
| `join_group(text)` | this migration set | join a group by invite code, respecting its size |
| `start_topic`, `complete_topic`, `uncomplete_topic` | study loop | topic progress in the syllabus (no revisions) |
| `set_revision_schedule`, `add_to_revision`, `complete_revision`, `uncomplete_revision` | study loop | a subject's revision schedule; schedule or shift revision rounds atomically |

## Decisions left for later phases

- **Live study rooms**: a `study_rooms` table (privacy, focus and break
  lengths, phase clock, optional group) and a Next.js route that mints
  LiveKit tokens, added with the rooms phase.
- **Streak rule**: proposed as "a day counts when focus minutes reach that
  day's goal", computed from `daily_progress`; to confirm with the Today and
  Progress work.
- **Reminders and alarms**: browser notifications in the MVP; push or email
  later.
