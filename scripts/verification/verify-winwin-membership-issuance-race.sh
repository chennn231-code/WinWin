#!/usr/bin/env bash
set -Eeuo pipefail
container="${1:?database container required}"
evidence_root="${2:?evidence directory required}"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
fixture_root="$repo_root/supabase/tests/winwin-membership-issuance"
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
docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
  < "$fixture_root/concurrency-prepare.sql" > "$evidence_root/membership-issuance-race-prepare.log"
for label in a b; do
  docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$fixture_root/concurrency-issue.sql" > "$evidence_root/membership-issuance-race-$label.log" 2>&1 &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
pids=()
docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
  < "$fixture_root/concurrency-observe.sql" | tee "$evidence_root/membership-issuance-race-observe.log"
