#!/usr/bin/env bash
set -Eeuo pipefail
export SUPABASE_TELEMETRY_DISABLED=1
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "$script_dir/../.." && pwd)"
run_root="$(mktemp -d "${TMPDIR:-/tmp}/winwin-core-fact-read.XXXXXX")"
# Keep below the CLI's 40-character identifier limit so names are not truncated.
project_id="ww-core-read-$$-$(printf '%s' "${run_root##*.}" | tr '[:upper:]' '[:lower:]')"
evidence_root="$run_root/evidence"
started=0
mkdir -p "$run_root/supabase/migrations" "$evidence_root"

cleanup() {
  local incoming_status=$? cleanup_status=0
  set +e
  if [[ "$started" -eq 1 ]]; then
    supabase --workdir "$run_root" stop --no-backup >/dev/null 2>&1
    cleanup_status=$?
  fi
  # Startup output can contain disposable client keys; never export it.
  rm -f "$evidence_root/start.log"
  if [[ "$cleanup_status" -ne 0 ]]; then
    echo "BLOCKED: disposable project cleanup failed: $project_id" >&2
    incoming_status=1
  elif [[ "$started" -eq 1 ]]; then
    echo 'PASS: only the owned disposable Supabase project stopped without backup'
  fi
  echo "Non-secret verification evidence: $evidence_root"
  exit "$incoming_status"
}
trap cleanup EXIT
for command_name in supabase docker curl jq sed mktemp npm shasum; do
  command -v "$command_name" >/dev/null 2>&1 || { echo "BLOCKED: missing $command_name" >&2; exit 2; }
done
docker info >/dev/null 2>&1 || { echo 'BLOCKED: Docker daemon unavailable' >&2; exit 2; }
bash "$repo_root/scripts/verification/verify-migration-manifest.sh" > "$evidence_root/source-migration-manifest.log"
sed -e "s/^project_id = .*/project_id = \"$project_id\"/" \
  -e 's/54320/59920/g' -e 's/54321/59921/g' -e 's/54322/59922/g' \
  -e 's/54323/59923/g' -e 's/54324/59924/g' -e 's/54325/59925/g' \
  -e 's/54326/59926/g' -e 's/54327/59927/g' -e 's/54328/59928/g' \
  -e 's/54329/59929/g' "$repo_root/supabase/config.toml" > "$run_root/supabase/config.toml"
while read -r _hash filename; do
  cp "$repo_root/supabase/migrations/$filename" "$run_root/supabase/migrations/$filename"
done < "$repo_root/supabase/tests/migration-manifest.sha256"
(cd "$run_root/supabase/migrations" && shasum -a 256 -c "$repo_root/supabase/tests/migration-manifest.sha256") > "$evidence_root/copied-migration-manifest.log"
echo 'PASS: exact frozen migrations copied into a unique unlinked temporary project'
started=1
supabase --workdir "$run_root" start \
  --exclude realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor \
  > "$evidence_root/start.log" 2>&1
echo 'PASS: isolated database, Auth and PostgREST started from existing migrations'
status_output="$(supabase --workdir "$run_root" status -o env 2>/dev/null)"
api_url="$(printf '%s\n' "$status_output" | sed -n 's/^API_URL=//p' | tr -d '"')"
public_key="$(printf '%s\n' "$status_output" | sed -n -e 's/^PUBLISHABLE_KEY=//p' -e 's/^ANON_KEY=//p' | head -1 | tr -d '"')"
unset status_output
[[ "$api_url" = 'http://127.0.0.1:59921' && -n "$public_key" ]] || { echo 'BLOCKED: unexpected local test endpoint'; exit 2; }
db_container="supabase_db_$project_id"
run_sql() {
  docker exec -i "$db_container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/$1" > "$evidence_root/$2" 2>&1
}
# Regression scripts are read unchanged and execute only in this disposable DB.
run_sql winwin-authority-foundation/invariants.sql foundation-invariants.log
run_sql winwin-care-update-slice-1/structural.sql care-update-structural.log
run_sql winwin-care-update-slice-1/security-idempotency.sql care-update-security.log
run_sql winwin-authorized-context-discovery/structural.sql discovery-structural.log
run_sql winwin-authorized-context-discovery/security.sql discovery-security.log
echo 'PASS: existing authority invariants, Care Update and authorized discovery SQL regressions'

password="CoreFactRead-$RANDOM-$RANDOM!"
signup() {
  local label="$1" response subject
  response="$(curl --fail --silent --show-error "$api_url/auth/v1/signup" \
    -H "apikey: $public_key" -H 'Content-Type: application/json' \
    --data "{\"email\":\"core-fact-read-$label@example.invalid\",\"password\":\"$password\",\"data\":{\"display_name\":\"WinWin isolated reader $label\"}}")"
  subject="$(printf '%s' "$response" | jq -r '.user.id // empty')"
  [[ "$subject" =~ ^[0-9a-f-]{36}$ ]] || { echo 'FAIL: disposable Auth signup' >&2; return 1; }
  printf '%s' "$subject"
}
a_subject="$(signup a)"
b_subject="$(signup b)"
c_subject="$(signup c)"
docker exec -i "$db_container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
  -v "a_subject=$a_subject" -v "b_subject=$b_subject" -v "c_subject=$c_subject" \
  < "$repo_root/supabase/tests/winwin-core-fact-read/fixture.sql" > "$evidence_root/fixture.log" 2>&1

winwin_snapshot() {
  docker exec -i "$db_container" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
SELECT format('SELECT %L || ''|'' || count(*) || ''|'' || md5(coalesce(string_agg(to_jsonb(t)::text, '''' ORDER BY to_jsonb(t)::text), '''')) FROM public.%I t;', tablename, tablename)
FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'winwin\_%' ESCAPE '\' ORDER BY tablename
\gexec
SQL
}
run_integration() {
  local stage="$1"
  winwin_snapshot > "$evidence_root/$stage-before-reads.sha"
  (cd "$repo_root/app" && \
    CORE_FACT_READ_ISOLATED=1 CORE_FACT_READ_URL="$api_url" CORE_FACT_READ_PUBLIC_KEY="$public_key" \
    CORE_FACT_READ_PASSWORD="$password" CORE_FACT_READ_STAGE="$stage" \
    npm exec -- vitest run --config vitest.core-fact-read-local.config.ts) | tee "$evidence_root/$stage-integration.log"
  winwin_snapshot > "$evidence_root/$stage-after-reads.sha"
  cmp "$evidence_root/$stage-before-reads.sha" "$evidence_root/$stage-after-reads.sha"
  echo "PASS: $stage HTTP repository reads made zero changes to canonical WinWin rows"
}
run_integration BEFORE
docker exec -i "$db_container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
  -v "a_subject=$a_subject" -v "b_subject=$b_subject" -v "c_subject=$c_subject" \
  < "$repo_root/supabase/tests/winwin-core-fact-read/security.sql" > "$evidence_root/core-fact-security.log" 2>&1
echo 'PASS: core fact SQL security tests and canonical lifecycle revocations'
run_integration AFTER
bash "$repo_root/scripts/verification/verify-migration-manifest.sh" > "$evidence_root/final-migration-manifest.log"
echo 'PASS: WinWin minimal canonical CareNeed read local verification complete'
