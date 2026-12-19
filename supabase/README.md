# Database

The schema is described in [docs/architecture.md](../docs/architecture.md).
Migrations in `migrations/` are applied in filename order.

## Local development with the Supabase CLI

```sh
npx supabase start            # local stack in Docker, applies migrations
npx supabase db reset         # re-create the local database from migrations
npx supabase gen types typescript --local > types/database.ts
```

Nothing here is applied to a hosted Supabase project automatically.

## Quick schema checks without Docker

`tests/local/run.sh` applies the migrations to a scratch database on a plain
Postgres 15+ (with a small stand-in for Supabase's `auth` schema and roles)
and runs the RLS and behaviour checks in `tests/local/rls_checks.sql`:

```sh
supabase/tests/local/run.sh   # uses the usual PG* connection variables
```
