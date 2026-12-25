#!/usr/bin/env bash
set -Eeuo pipefail

export SUPABASE_TELEMETRY_DISABLED=1

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "$script_dir/../.." && pwd)"
migration_root="$repo_root/supabase/migrations"
fixture_root="$repo_root/supabase/tests"
run_root="$(mktemp -d "${TMPDIR:-/tmp}/winwin-context-discovery.XXXXXX")"
project_id="ww-context-discovery-$$"
evidence_root="$run_root/evidence"
started=0

cleanup() {
  local incoming_status=$?
  set +e
  if [[ "$started" -eq 1 ]]; then
    SUPABASE_TELEMETRY_DISABLED=1 supabase --workdir "$run_root" stop --no-backup >/dev/null 2>&1
  fi
  if [[ "$incoming_status" -eq 0 ]]; then
    echo 'PASS: disposable Slice 1A.2 Supabase stack stopped without backup'
    rm -rf "$run_root"
  else
    echo "FAIL: evidence retained at $evidence_root" >&2
  fi
  exit "$incoming_status"
}
trap cleanup EXIT

for command_name in supabase docker sed mktemp; do
  command -v "$command_name" >/dev/null 2>&1 || {
    echo "BLOCKED: required command is unavailable: $command_name" >&2
    exit 2
  }
done

mkdir -p "$run_root/supabase/migrations" "$evidence_root"
"$script_dir/verify-migration-manifest.sh" | tee "$evidence_root/manifest.log"
cp "$repo_root/supabase/config.toml" "$run_root/supabase/config.toml"
sed -e "s/project_id = \"care-continuity-mvp-engine-implementatio\"/project_id = \"$project_id\"/" \
    -e 's/54320/59620/g' -e 's/54321/59621/g' -e 's/54322/59622/g' \
    -e 's/54323/59623/g' -e 's/54324/59624/g' -e 's/54325/59625/g' \
    -e 's/54326/59626/g' -e 's/54327/59627/g' -e 's/54328/59628/g' \
    -e 's/54329/59629/g' "$run_root/supabase/config.toml" > "$run_root/supabase/config.toml.next"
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
  > "$evidence_root/slice-1a-migration-up.log" 2>&1
echo 'PASS: additive Migration 011 apply'

run_sql "$fixture_root/winwin-care-update-slice-1/structural.sql" "$evidence_root/slice-1a-structural.log"
run_sql "$fixture_root/winwin-care-update-slice-1/security-idempotency.sql" "$evidence_root/slice-1a-security.log"

cp "$migration_root/20260921130000_winwin_authorized_context_discovery.sql" "$run_root/supabase/migrations/"
SUPABASE_TELEMETRY_DISABLED=1 supabase --workdir "$run_root" migration up --local \
  > "$evidence_root/slice-1a2-migration-up.log" 2>&1
echo 'PASS: additive Migration 012 apply'

run_sql "$fixture_root/winwin-authorized-context-discovery/structural.sql" "$evidence_root/discovery-structural.log"
run_sql "$fixture_root/winwin-authorized-context-discovery/security.sql" "$evidence_root/discovery-security.log"

echo 'PASS: WinWin Slice 1A.2 authorized context discovery local verification complete'
