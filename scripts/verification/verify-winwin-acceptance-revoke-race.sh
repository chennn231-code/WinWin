#!/usr/bin/env bash
set -Eeuo pipefail
container="$1"
b_subject="$2"
evidence_root="$3"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# Leave one untouched Action so this tests authorization, not already-accepted state.
docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
  < "$repo_root/supabase/tests/winwin-action-acceptance/revoke-race-prepare.sql" > "$evidence_root/acceptance-race-prepare.log"
docker exec -i -e PGAPPNAME=winwin_accept_revoker "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
  < "$repo_root/supabase/tests/winwin-action-assignment/revoke-race.sql" > "$evidence_root/acceptance-revoke-race.log" 2>&1 &
revoker_pid=$!
trap 'wait "$revoker_pid" || true' EXIT
observed=0
for _attempt in {1..30}; do
  sleeping="$(docker exec -i "$container" psql -X -At -U postgres -d postgres -c "SELECT count(*) FROM pg_stat_activity WHERE application_name='winwin_accept_revoker' AND wait_event='PgSleep';")"
  if [[ "$sleeping" = 1 ]]; then observed=1; break; fi
  sleep 0.1
done
[[ "$observed" = 1 ]] || { echo 'FAIL: revoker lock hold not observed' >&2; exit 1; }
docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -v "b_subject=$b_subject" \
  < "$repo_root/supabase/tests/winwin-action-acceptance/revoke-race-observe.sql" > "$evidence_root/acceptance-revoke-observe.log"
wait "$revoker_pid"
echo 'PASS: concurrent revoke/accept serializes; waiting acceptance denied'
