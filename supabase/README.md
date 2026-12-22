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
