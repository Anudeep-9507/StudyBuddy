# Database

The schema is described in [docs/architecture.md](../docs/architecture.md).
Migrations in `migrations/` are applied in filename order.

## Local development with the Supabase CLI

```sh
npx supabase start            # local stack in Docker, applies migrations
npx supabase db reset         # re-create the local database from migrations
npx supabase gen types typescript --local > src/lib/supabase/database.types.ts
```

Nothing here is applied to a hosted Supabase project automatically.

## Quick schema checks without Docker

`tests/local/run.sh` applies the migrations to a scratch database on a plain
Postgres 15+ (with a small stand-in for Supabase's `auth` schema and roles)
and runs the RLS and behaviour checks in `tests/local/rls_checks.sql`:

```sh
supabase/tests/local/run.sh   # uses the usual PG* connection variables
```

## Sample data

`seed/demo_profile.sql` fills one empty account with an established profile: four subjects, revisions at every stage,
60 days of sessions and a plan. `seed/clear_account.sql` empties an account's study data and keeps its login and
settings; this cannot be undone. In both, put the account's email on the first line, then run the file in the
Supabase SQL editor or with `psql`. Don't commit a real email.

## Emails

StudyBuddy sends two emails, both through Supabase Auth: the sign-up confirmation and the password reset. Their designs are in
`templates/`. Changing a file here doesn't change the live email: paste it into the dashboard, Authentication > Emails > Templates.
The free plan only lets templates be edited once custom SMTP is on (same page, SMTP Settings). Without it, emails carry
Supabase's name and only reach people in the Supabase organization, two an hour. It has been on since 27 December 2026, with a
Gmail address. A saved template can take a few minutes to be used.

| File | Dashboard template | Subject |
| --- | --- | --- |
| `confirmation.html` | Confirm sign up | Confirm your email for StudyBuddy |
| `recovery.html` | Reset password | Reset your StudyBuddy password |

- The links are `{{ .RedirectTo }}` plus a token hash, so they work on any device, not only in the browser that asked. The app
  always sends a `RedirectTo` with a `?next=`. It has to be on the site's own address or in the Redirect URLs list
  (Authentication > URL Configuration), or the link breaks.
- Both emails say the link expires in an hour. That is "Email OTP expiration" (3600) under Sign In / Providers > Email.
- Don't put the student's name in them: anyone can sign up with someone else's address and a "name" that is an advert.
- Buddy's picture loads from the live site. Change its address in both files if the site moves.
