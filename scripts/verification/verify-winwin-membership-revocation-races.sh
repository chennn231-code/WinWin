#!/usr/bin/env bash
set -Eeuo pipefail
container="${1:?database container required}"
evidence="${2:?evidence directory required}"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
fixture="$repo_root/supabase/tests/winwin-membership-revocation"
pids=()
cleanup() {
  local result=$?
  trap - EXIT
  for pid in "${pids[@]:-}"; do
    if [[ -n "$pid" ]]; then wait "$pid" || result=1; fi
  done
  exit "$result"
}
trap cleanup EXIT
observe_wait() {
  local name="$1" condition="$2" seen=0
  for _attempt in {1..40}; do
    seen="$(docker exec -i "$container" psql -X -At -U postgres -d postgres -c "SELECT count(*) FROM pg_stat_activity WHERE application_name='$name' AND $condition;")"
    if [[ "$seen" = 1 ]]; then return; fi
    sleep 0.05
  done
  echo "FAIL: no observed wait for $name" >&2
  return 1
}
for mode in duplicate revoke complete authority; do
  docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -v "mode=$mode" -U postgres -d postgres \
    < "$fixture/race-prepare.sql" > "$evidence/membership-race-$mode-prepare.log" 2>&1
  docker exec -i -e PGAPPNAME=winwin_member_holder "$container" psql -X -v ON_ERROR_STOP=1 -v "mode=$mode" -U postgres -d postgres \
    < "$fixture/race-holder.sql" > "$evidence/membership-race-$mode-holder.log" 2>&1 &
  pids=("$!")
  observe_wait winwin_member_holder "wait_event='PgSleep'"
  docker exec -i -e PGAPPNAME=winwin_member_waiter "$container" psql -X -v ON_ERROR_STOP=1 -v "mode=$mode" -U postgres -d postgres \
    < "$fixture/race-waiter.sql" > "$evidence/membership-race-$mode-waiter.log" 2>&1 &
  pids+=("$!")
  observe_wait winwin_member_waiter "wait_event_type='Lock'"
  for pid in "${pids[@]}"; do wait "$pid"; done
  pids=()
  docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -v "mode=$mode" -U postgres -d postgres \
    < "$fixture/race-observe.sql" | tee "$evidence/membership-race-$mode-observe.log"
  echo "PASS: actual blocked two-session Membership race: $mode"
done
