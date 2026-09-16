#!/usr/bin/env bash
set -Eeuo pipefail

export SUPABASE_TELEMETRY_DISABLED=1

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "$script_dir/../.." && pwd)"
migration_root="$repo_root/supabase/migrations"
fixture_root="$repo_root/supabase/tests"

if [[ "${1:-}" == '--self-test-preflight-failure' ]]; then
  "$script_dir/verify-migration-manifest.sh"
  echo 'EXPECTED FAILURE: stopped after read-only manifest preflight; no database was started or changed' >&2
  exit 77
fi

run_root="$(mktemp -d "${TMPDIR:-/tmp}/winwin-foundation-001-009.XXXXXX")"
fresh_root="$run_root/fresh"
upgrade_root="$run_root/upgrade"
evidence_root="$run_root/evidence"
fresh_project="ww-foundation-fresh-$$"
upgrade_project="ww-foundation-upgrade-$$"
fresh_started=0
upgrade_started=0

cleanup() {
  local incoming_status=$?
  set +e
  if [[ "$fresh_started" -eq 1 ]]; then
    SUPABASE_TELEMETRY_DISABLED=1 supabase --workdir "$fresh_root" stop --no-backup >/dev/null 2>&1
  fi
  if [[ "$upgrade_started" -eq 1 ]]; then
    SUPABASE_TELEMETRY_DISABLED=1 supabase --workdir "$upgrade_root" stop --no-backup >/dev/null 2>&1
  fi
  if [[ $incoming_status -eq 0 ]]; then
    echo "PASS: disposable Supabase stacks stopped without backup"
    echo "Evidence directory: $evidence_root"
  else
    echo "FAIL: evidence retained at $evidence_root" >&2
  fi
  exit "$incoming_status"
}
trap cleanup EXIT

for command_name in supabase docker shasum sed awk diff mktemp; do
  command -v "$command_name" >/dev/null 2>&1 || {
    echo "BLOCKED: required command is unavailable: $command_name" >&2
    exit 2
  }
done

mkdir -p "$fresh_root/supabase/migrations" "$upgrade_root/supabase/migrations" "$evidence_root"
"$script_dir/verify-migration-manifest.sh" | tee "$evidence_root/manifest.log"

configure_project() {
  local target_root="$1"
  local project_id="$2"
  local port_prefix="$3"
  cp "$repo_root/supabase/config.toml" "$target_root/supabase/config.toml"
  sed -e "s/project_id = \"care-continuity-mvp-engine-implementatio\"/project_id = \"$project_id\"/" \
      -e "s/54320/${port_prefix}20/g" -e "s/54321/${port_prefix}21/g" \
      -e "s/54322/${port_prefix}22/g" -e "s/54323/${port_prefix}23/g" \
      -e "s/54324/${port_prefix}24/g" -e "s/54325/${port_prefix}25/g" \
      -e "s/54326/${port_prefix}26/g" -e "s/54327/${port_prefix}27/g" \
      -e "s/54328/${port_prefix}28/g" -e "s/54329/${port_prefix}29/g" \
      "$target_root/supabase/config.toml" > "$target_root/supabase/config.toml.next"
  mv "$target_root/supabase/config.toml.next" "$target_root/supabase/config.toml"
}

copy_manifest_migrations() {
  local target_root="$1"
  local limit="$2"
  local copied=0
  while read -r expected_hash filename; do
    if [[ "$copied" -ge "$limit" ]]; then break; fi
    cp "$migration_root/$filename" "$target_root/supabase/migrations/$filename"
    copied=$((copied + 1))
  done < "$fixture_root/migration-manifest.sha256"
  [[ "$copied" -eq "$limit" ]]
}

run_sql() {
  local project_id="$1"
  local sql_file="$2"
  local log_file="$3"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$sql_file" | tee "$log_file"
}

snapshot_sql() {
  local project_id="$1"
  local output_file="$2"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$fixture_root/winwin-authority-foundation/upgrade-snapshot.sql" > "$output_file"
}

configure_project "$fresh_root" "$fresh_project" 593
copy_manifest_migrations "$fresh_root" 10
SUPABASE_TELEMETRY_DISABLED=1 supabase --workdir "$fresh_root" start \
  > "$evidence_root/fresh-start.log" 2>&1
fresh_started=1
echo 'PASS: fresh Migration 001-010 apply'

run_sql "$fresh_project" "$fixture_root/winwin-authority-foundation/runtime-inventory.sql" "$evidence_root/fresh-runtime-inventory.log"
run_sql "$fresh_project" "$fixture_root/v2-access-foundation/core.sql" "$evidence_root/fresh-v2-core.log"
run_sql "$fresh_project" "$fixture_root/v2-access-foundation/security-regression.sql" "$evidence_root/fresh-v2-security.log"
run_sql "$fresh_project" "$fixture_root/v2-access-foundation/structural.sql" "$evidence_root/fresh-v2-structural.log"
run_sql "$fresh_project" "$fixture_root/v2-identity-grant-alignment/core.sql" "$evidence_root/fresh-v2-identity.log"
run_sql "$fresh_project" "$fixture_root/winwin-authority-foundation/structural.sql" "$evidence_root/fresh-winwin-structural.log"
run_sql "$fresh_project" "$fixture_root/winwin-authority-foundation/invariants.sql" "$evidence_root/fresh-winwin-invariants.log"

set +e
docker exec "supabase_db_$fresh_project" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -c \
  'SET ROLE anon; SELECT * FROM public.winwin_cases' > "$evidence_root/anon-direct-read.log" 2>&1
anon_read_status=$?
docker exec "supabase_db_$fresh_project" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -c \
  'SET ROLE authenticated; SELECT * FROM public.winwin_cases' > "$evidence_root/authenticated-direct-read.log" 2>&1
authenticated_read_status=$?
docker exec "supabase_db_$fresh_project" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -c \
  'SET ROLE authenticated; INSERT INTO public.winwin_actor_references DEFAULT VALUES' > "$evidence_root/authenticated-direct-write.log" 2>&1
authenticated_write_status=$?
set -e
if [[ "$anon_read_status" -eq 0 || "$authenticated_read_status" -eq 0 || "$authenticated_write_status" -eq 0 ]]; then
  echo 'FAIL: a client role obtained direct WinWin authority table access' >&2
  exit 1
fi
echo 'PASS: anon/authenticated direct read and authenticated direct write are denied'

run_sql "$fresh_project" "$fixture_root/winwin-authority-foundation/concurrency-setup.sql" "$evidence_root/fresh-winwin-concurrency-setup.log"

set +e
docker exec "supabase_db_$fresh_project" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -c \
  "select winwin_private.record_membership_lifecycle_event('42000000-0000-0000-0000-000000000001','ACTIVATED','72000000-0000-0000-0000-000000000001','82000000-0000-0000-0000-000000000001')" \
  > "$evidence_root/concurrent-membership-a.log" 2>&1 &
concurrent_a_pid=$!
docker exec "supabase_db_$fresh_project" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -c \
  "select winwin_private.record_membership_lifecycle_event('42000000-0000-0000-0000-000000000002','ACTIVATED','72000000-0000-0000-0000-000000000002','82000000-0000-0000-0000-000000000002')" \
  > "$evidence_root/concurrent-membership-b.log" 2>&1 &
concurrent_b_pid=$!
wait "$concurrent_a_pid"; concurrent_a_status=$?
wait "$concurrent_b_pid"; concurrent_b_status=$?
set -e
if [[ $((concurrent_a_status + concurrent_b_status)) -eq 0 || "$concurrent_a_status" -ne 0 && "$concurrent_b_status" -ne 0 ]]; then
  echo 'FAIL: concurrent duplicate Membership activation did not produce exactly one winner' >&2
  exit 1
fi
concurrent_active_count="$(docker exec "supabase_db_$fresh_project" psql -X -At -U postgres -d postgres -c "select count(*) from public.winwin_active_memberships where identity_id='22000000-0000-0000-0000-000000000001' and case_id='32000000-0000-0000-0000-000000000001'")"
concurrent_event_count="$(docker exec "supabase_db_$fresh_project" psql -X -At -U postgres -d postgres -c "select count(*) from public.winwin_membership_lifecycle_events where membership_id in ('42000000-0000-0000-0000-000000000001','42000000-0000-0000-0000-000000000002')")"
if [[ "$concurrent_active_count" != '1' || "$concurrent_event_count" != '1' ]]; then
  echo 'FAIL: concurrent duplicate Membership activation left inconsistent facts' >&2
  exit 1
fi
echo 'PASS: concurrent duplicate Membership activation produced one winner and one event'

set +e
docker exec -i "supabase_db_$fresh_project" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
  > "$evidence_root/rollback-probe.log" 2>&1 <<'SQL'
BEGIN;
CREATE TABLE public.winwin_partial_failure_probe(id integer PRIMARY KEY);
DO $$ BEGIN RAISE EXCEPTION 'intentional transaction rollback probe'; END $$;
COMMIT;
SQL
rollback_probe_status=$?
set -e
if [[ "$rollback_probe_status" -eq 0 ]]; then
  echo 'FAIL: intentional rollback probe unexpectedly succeeded' >&2
  exit 1
fi
partial_count="$(docker exec "supabase_db_$fresh_project" psql -X -At -U postgres -d postgres -c "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='winwin_partial_failure_probe'")"
if [[ "$partial_count" != '0' ]]; then
  echo 'FAIL: transaction failure left a partial schema object' >&2
  exit 1
fi
echo 'PASS: transaction failure left no partial schema'

configure_project "$upgrade_root" "$upgrade_project" 594
copy_manifest_migrations "$upgrade_root" 9
SUPABASE_TELEMETRY_DISABLED=1 supabase --workdir "$upgrade_root" start \
  > "$evidence_root/upgrade-start-001-009.log" 2>&1
upgrade_started=1
run_sql "$upgrade_project" "$fixture_root/v2-access-foundation/core.sql" "$evidence_root/upgrade-synthetic-v2.log"
run_sql "$upgrade_project" "$fixture_root/winwin-authority-foundation/upgrade-winwin-009-setup.sql" "$evidence_root/upgrade-synthetic-winwin-009.log"
snapshot_sql "$upgrade_project" "$evidence_root/upgrade-before.snapshot"
run_sql "$upgrade_project" "$fixture_root/winwin-authority-foundation/upgrade-winwin-data-snapshot.sql" "$evidence_root/upgrade-winwin-before.snapshot"

cp "$migration_root/20260912090000_winwin_authority_hardening.sql" "$upgrade_root/supabase/migrations/"
SUPABASE_TELEMETRY_DISABLED=1 supabase --workdir "$upgrade_root" migration up --local \
  > "$evidence_root/upgrade-apply-009.log" 2>&1
snapshot_sql "$upgrade_project" "$evidence_root/upgrade-after.snapshot"
run_sql "$upgrade_project" "$fixture_root/winwin-authority-foundation/upgrade-winwin-data-snapshot.sql" "$evidence_root/upgrade-winwin-after.snapshot"
if ! diff -u "$evidence_root/upgrade-before.snapshot" "$evidence_root/upgrade-after.snapshot" \
  > "$evidence_root/upgrade-v2-preservation.diff"; then
  echo 'FAIL: Migration 009 changed v2 data, functions, policies, ACL, or RLS' >&2
  exit 1
fi
echo 'PASS: upgrade 001-009 to 010 preserved v2 data and authority surfaces'
if ! diff -u "$evidence_root/upgrade-winwin-before.snapshot" "$evidence_root/upgrade-winwin-after.snapshot" \
  > "$evidence_root/upgrade-winwin-data-preservation.diff"; then
  echo 'FAIL: Migration 010 changed existing Migration 009 authority history' >&2
  exit 1
fi
echo 'PASS: upgrade preserved existing Migration 009 authority history'

run_sql "$upgrade_project" "$fixture_root/winwin-authority-foundation/structural.sql" "$evidence_root/upgrade-winwin-structural.log"
run_sql "$upgrade_project" "$fixture_root/winwin-authority-foundation/runtime-inventory.sql" "$evidence_root/upgrade-runtime-inventory.log"

projected_active_count="$(docker exec "supabase_db_$upgrade_project" psql -X -At -U postgres -d postgres -c "select count(*) from public.winwin_active_memberships where membership_id='43000000-0000-0000-0000-000000000001'")"
projected_revoked_count="$(docker exec "supabase_db_$upgrade_project" psql -X -At -U postgres -d postgres -c "select count(*) from public.winwin_active_memberships where membership_id='43000000-0000-0000-0000-000000000002'")"
receipt_count="$(docker exec "supabase_db_$upgrade_project" psql -X -At -U postgres -d postgres -c 'select count(*) from public.winwin_lifecycle_command_receipts')"
if [[ "$projected_active_count" != '1' || "$projected_revoked_count" != '0' || "$receipt_count" != '0' ]]; then
  echo 'FAIL: Migration 010 did not project existing 009 lifecycle state safely' >&2
  exit 1
fi
echo 'PASS: upgrade projected only the active 009 Membership and created no synthetic receipts'
echo 'PASS: WinWin Foundation Migration 001-010 verification complete'
