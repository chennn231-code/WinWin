#!/usr/bin/env bash
set -Eeuo pipefail

export SUPABASE_TELEMETRY_DISABLED=1

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "$script_dir/../.." && pwd)"
migration_root="$repo_root/supabase/migrations"
fixture_root="$repo_root/supabase/tests"
run_root="$(mktemp -d "${TMPDIR:-/tmp}/winwin-care-update-slice-1.XXXXXX")"
project_id="ww-care-update-$$"
evidence_root="$run_root/evidence"
started=0

cleanup() {
  local incoming_status=$?
  set +e
  if [[ "$started" -eq 1 ]]; then
    SUPABASE_TELEMETRY_DISABLED=1 supabase --workdir "$run_root" stop --no-backup >/dev/null 2>&1
  fi
  if [[ "$incoming_status" -eq 0 ]]; then
    echo 'PASS: disposable Slice 1A Supabase stack stopped without backup'
    rm -rf "$run_root"
  else
    echo "FAIL: evidence retained at $evidence_root" >&2
  fi
  exit "$incoming_status"
}
trap cleanup EXIT

for command_name in supabase docker shasum sed mktemp; do
  command -v "$command_name" >/dev/null 2>&1 || {
    echo "BLOCKED: required command is unavailable: $command_name" >&2
    exit 2
  }
done

mkdir -p "$run_root/supabase/migrations" "$evidence_root"
"$script_dir/verify-migration-manifest.sh" | tee "$evidence_root/manifest.log"
cp "$repo_root/supabase/config.toml" "$run_root/supabase/config.toml"
sed -e "s/project_id = \"care-continuity-mvp-engine-implementatio\"/project_id = \"$project_id\"/" \
    -e 's/54320/59520/g' -e 's/54321/59521/g' -e 's/54322/59522/g' \
    -e 's/54323/59523/g' -e 's/54324/59524/g' -e 's/54325/59525/g' \
    -e 's/54326/59526/g' -e 's/54327/59527/g' -e 's/54328/59528/g' \
    -e 's/54329/59529/g' "$run_root/supabase/config.toml" > "$run_root/supabase/config.toml.next"
mv "$run_root/supabase/config.toml.next" "$run_root/supabase/config.toml"

copied=0
while read -r _hash filename; do
  if [[ "$copied" -ge 10 ]]; then break; fi
  cp "$migration_root/$filename" "$run_root/supabase/migrations/$filename"
  copied=$((copied + 1))
done < "$fixture_root/migration-manifest.sha256"
[[ "$copied" -eq 10 ]]

SUPABASE_TELEMETRY_DISABLED=1 supabase --workdir "$run_root" start > "$evidence_root/start.log" 2>&1
started=1
echo 'PASS: fresh Migration 001-010 apply'

run_sql() {
  local sql_file="$1"
  local log_file="$2"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$sql_file" | tee "$log_file"
}

run_sql "$fixture_root/winwin-authority-foundation/structural.sql" "$evidence_root/foundation-structural.log"
run_sql "$fixture_root/winwin-authority-foundation/invariants.sql" "$evidence_root/foundation-invariants.log"

cp "$migration_root/20260921120000_winwin_care_update_slice_1.sql" "$run_root/supabase/migrations/"
SUPABASE_TELEMETRY_DISABLED=1 supabase --workdir "$run_root" migration up --local \
  > "$evidence_root/slice-migration-up.log" 2>&1
echo 'PASS: additive Migration 011 apply'

run_sql "$fixture_root/winwin-care-update-slice-1/structural.sql" "$evidence_root/slice-structural.log"
run_sql "$fixture_root/winwin-care-update-slice-1/security-idempotency.sql" "$evidence_root/slice-security-idempotency.log"

run_sql "$fixture_root/winwin-care-update-slice-1/concurrency-setup.sql" "$evidence_root/concurrency-setup.log"

db_psql() {
  docker exec "supabase_db_$project_id" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"
}

wait_for_advisory_holder() {
  local attempts=0
  while [[ "$attempts" -lt 40 ]]; do
    if [[ "$(db_psql -c "SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND granted")" -ge 1 ]]; then return 0; fi
    attempts=$((attempts + 1))
    sleep 0.05
  done
  return 1
}

wait_for_two_callers() {
  local marker="$1"
  local attempts=0
  local count
  while [[ "$attempts" -lt 40 ]]; do
    count="$(db_psql -c "SELECT count(*) FROM pg_stat_activity WHERE state='active' AND query LIKE '%${marker}%' AND pid<>pg_backend_pid()")"
    if [[ "$count" -eq 2 ]]; then
      echo "OVERLAP|$marker|active_callers=$count" | tee -a "$evidence_root/concurrency-overlap.log"
      return 0
    fi
    attempts=$((attempts + 1))
    sleep 0.05
  done
  return 1
}

start_blocker() {
  local operation_key="$1"
  local marker="$2"
  db_psql -c "BEGIN; /* SLICE1A_LOCK_HOLDER */ SELECT pg_advisory_xact_lock(hashtextextended('a1100000-0000-0000-0000-000000000001:${operation_key}',0)); SELECT pg_sleep(3); COMMIT;" \
    > "$evidence_root/${marker}-blocker.log" 2>&1 &
  blocker_pid=$!
  wait_for_advisory_holder
}

caller_sql() {
  local marker="$1"
  local operation_key="$2"
  local content="$3"
  printf "%s" "SET statement_timeout='10s'; SELECT set_config('request.jwt.claim.sub','a9000000-0000-0000-0000-000000000001',false); /* ${marker} */ SELECT concat_ws('|',care_update_id,care_update_version_id,published_at) FROM public.winwin_publish_care_update('a2000000-0000-0000-0000-000000000001','a3000000-0000-0000-0000-000000000001','a9000000-0000-0000-0000-000000000002','OBSERVATION','${content}','並行測試',NULL,'CASE_SHARED','${operation_key}');"
}

same_key='aa000000-0000-4000-8000-000000000001'
start_blocker "$same_key" 'SLICE1A_SAME_REQUEST'
db_psql -c "$(caller_sql 'SLICE1A_SAME_REQUEST' "$same_key" '相同並行內容')" > "$evidence_root/same-a.log" 2>&1 & same_a_pid=$!
db_psql -c "$(caller_sql 'SLICE1A_SAME_REQUEST' "$same_key" '相同並行內容')" > "$evidence_root/same-b.log" 2>&1 & same_b_pid=$!
wait_for_two_callers 'SLICE1A_SAME_REQUEST'
wait "$blocker_pid"
set +e
wait "$same_a_pid"; same_a_status=$?
wait "$same_b_pid"; same_b_status=$?
set -e
if [[ "$same_a_status" -ne 0 || "$same_b_status" -ne 0 ]]; then
  echo 'FAIL: identical concurrent callers did not both complete successfully' >&2; exit 1
fi
same_a_result="$(tail -n 1 "$evidence_root/same-a.log")"
same_b_result="$(tail -n 1 "$evidence_root/same-b.log")"
if [[ -z "$same_a_result" || "$same_a_result" != "$same_b_result" ]]; then
  echo 'FAIL: identical concurrent callers did not return one publication result' >&2; exit 1
fi
same_counts="$(db_psql -F '|' -c "SELECT count(DISTINCT r.care_update_id),count(DISTINCT r.care_update_version_id),count(*) FROM public.winwin_care_update_command_receipts r WHERE r.account_actor_link_id='a1100000-0000-0000-0000-000000000001' AND r.operation_key='$same_key'")"
if [[ "$same_counts" != '1|1|1' ]]; then echo "FAIL: identical concurrency cardinality $same_counts" >&2; exit 1; fi
echo "PASS: identical concurrent publication returned $same_a_result with cardinality $same_counts"

conflict_key='aa000000-0000-4000-8000-000000000002'
start_blocker "$conflict_key" 'SLICE1A_CONFLICT_REQUEST'
set +e
db_psql -c "$(caller_sql 'SLICE1A_CONFLICT_REQUEST' "$conflict_key" '並行內容甲')" > "$evidence_root/conflict-a.log" 2>&1 & conflict_a_pid=$!
db_psql -c "$(caller_sql 'SLICE1A_CONFLICT_REQUEST' "$conflict_key" '並行內容乙')" > "$evidence_root/conflict-b.log" 2>&1 & conflict_b_pid=$!
set -e
wait_for_two_callers 'SLICE1A_CONFLICT_REQUEST'
wait "$blocker_pid"
set +e
wait "$conflict_a_pid"; conflict_a_status=$?
wait "$conflict_b_pid"; conflict_b_status=$?
set -e
if [[ $((conflict_a_status + conflict_b_status)) -eq 0 || "$conflict_a_status" -ne 0 && "$conflict_b_status" -ne 0 ]]; then
  echo 'FAIL: conflicting concurrent callers did not produce exactly one winner' >&2; exit 1
fi
conflict_log="$evidence_root/conflict-a.log"
if [[ "$conflict_a_status" -eq 0 ]]; then conflict_log="$evidence_root/conflict-b.log"; fi
if ! grep -qx 'ERROR:  WINWIN_CONFLICT' "$conflict_log"; then
  echo 'FAIL: conflicting caller did not receive the exact safe public conflict' >&2; exit 1
fi
if grep -Eqi 'constraint|policy|SQLSTATE|winwin_care_update_command_receipts' "$conflict_log"; then
  echo 'FAIL: conflicting caller received internal database details' >&2; exit 1
fi
conflict_counts="$(db_psql -F '|' -c "SELECT count(DISTINCT r.care_update_id),count(DISTINCT r.care_update_version_id),count(*) FROM public.winwin_care_update_command_receipts r WHERE r.account_actor_link_id='a1100000-0000-0000-0000-000000000001' AND r.operation_key='$conflict_key'")"
if [[ "$conflict_counts" != '1|1|1' ]]; then echo "FAIL: conflicting concurrency cardinality $conflict_counts" >&2; exit 1; fi
if [[ "$(db_psql -c "SELECT count(*) FROM public.winwin_care_update_versions v JOIN public.winwin_care_update_command_receipts r ON r.care_update_version_id=v.care_update_version_id WHERE r.operation_key='$conflict_key' AND v.content IN ('並行內容甲','並行內容乙')")" != '1' ]]; then
  echo 'FAIL: conflicting concurrency produced mixed or missing content' >&2; exit 1
fi
echo "PASS: conflicting concurrent publication produced one winner, safe conflict, and cardinality $conflict_counts"

echo 'PASS: WinWin Care Update Slice 1A local verification complete'
