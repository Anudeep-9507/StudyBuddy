#!/usr/bin/env bash
# Applies the migrations to a scratch database on a plain local Postgres
# and runs the RLS checks. Usage: supabase/tests/local/run.sh
# Connection comes from the usual PG* variables (defaults: local socket).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
db="${STUDYBUDDY_TEST_DB:-studybuddy_test}"

dropdb --if-exists "$db"
createdb "$db"
psql -q -v ON_ERROR_STOP=1 -d "$db" -f "$here/supabase_stub.sql"
for f in "$here"/../../migrations/*.sql; do
  echo "applying $(basename "$f")"
  psql -q -v ON_ERROR_STOP=1 -d "$db" -f "$f"
done
psql -X -d "$db" -f "$here/rls_checks.sql"
psql -X -d "$db" -f "$here/study_loop_checks.sql"
psql -X -d "$db" -f "$here/revision_table_checks.sql"
psql -X -d "$db" -f "$here/routine_checks.sql"
psql -X -d "$db" -f "$here/exam_plan_checks.sql"
psql -X -d "$db" -f "$here/test_tracker_checks.sql"
psql -X -d "$db" -f "$here/study_room_checks.sql"
psql -X -d "$db" -f "$here/temporary_email_checks.sql"
psql -X -d "$db" -f "$here/streak_checks.sql"
psql -X -d "$db" -f "$here/streak_goal_checks.sql"
psql -X -d "$db" -f "$here/streak_mode_checks.sql"
psql -X -d "$db" -f "$here/delete_account_checks.sql"
psql -X -d "$db" -f "$here/username_checks.sql"
psql -X -d "$db" -f "$here/focus_room_checks.sql"
psql -X -d "$db" -f "$here/lively_room_checks.sql"
psql -X -d "$db" -f "$here/granted_streak_checks.sql"
psql -X -d "$db" -f "$here/empty_room_checks.sql"
psql -X -d "$db" -f "$here/feedback_checks.sql"
psql -X -d "$db" -f "$here/admin_checks.sql"
psql -X -d "$db" -f "$here/launch_hardening_checks.sql"
psql -X -d "$db" -f "$here/faster_rooms_checks.sql"
