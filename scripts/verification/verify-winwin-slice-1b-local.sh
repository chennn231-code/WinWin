#!/usr/bin/env bash
set -Eeuo pipefail

export SUPABASE_TELEMETRY_DISABLED=1
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "$script_dir/../.." && pwd)"
run_root="$(mktemp -d "${TMPDIR:-/tmp}/winwin-slice-1b.XXXXXX")"
project_id="ww-slice-1b-$$"
evidence_root="$run_root/evidence"
started=0

cleanup() {
  local incoming_status=$?
  set +e
  if [[ "$started" -eq 1 ]]; then
    supabase --workdir "$run_root" stop --no-backup >/dev/null 2>&1
  fi
  rm -f "$evidence_root/start.log" "$evidence_root/status.env"
  if [[ "$incoming_status" -eq 0 ]]; then
    echo 'PASS: disposable Slice 1B Supabase stack stopped without backup'
    if [[ -n "${SLICE1B_EVIDENCE_OUTPUT:-}" ]]; then
      mkdir -p "$SLICE1B_EVIDENCE_OUTPUT"
      cp "$evidence_root"/* "$SLICE1B_EVIDENCE_OUTPUT/"
    fi
    rm -rf "$run_root"
  else
    echo "FAIL: non-secret evidence retained at $evidence_root" >&2
  fi
  exit "$incoming_status"
}
trap cleanup EXIT

for command_name in supabase docker curl jq sed mktemp npm shasum; do
  command -v "$command_name" >/dev/null 2>&1 || { echo "BLOCKED: missing command: $command_name" >&2; exit 2; }
done
docker info >/dev/null 2>&1 || { echo 'BLOCKED: Docker daemon unavailable' >&2; exit 2; }

mkdir -p "$run_root/supabase/migrations" "$evidence_root"
cp "$repo_root/supabase/config.toml" "$run_root/supabase/config.toml"
sed -e "s/project_id = \"care-continuity-mvp-engine-implementatio\"/project_id = \"$project_id\"/" \
    -e 's/54320/59820/g' -e 's/54321/59821/g' -e 's/54322/59822/g' \
    -e 's/54323/59823/g' -e 's/54324/59824/g' -e 's/54325/59825/g' \
    -e 's/54326/59826/g' -e 's/54327/59827/g' -e 's/54328/59828/g' \
    -e 's/54329/59829/g' "$run_root/supabase/config.toml" > "$run_root/supabase/config.toml.next"
mv "$run_root/supabase/config.toml.next" "$run_root/supabase/config.toml"
while read -r _hash filename; do
  cp "$repo_root/supabase/migrations/$filename" "$run_root/supabase/migrations/$filename"
done < "$repo_root/supabase/tests/migration-manifest.sha256"
(cd "$run_root/supabase/migrations" && shasum -a 256 -c "$repo_root/supabase/tests/migration-manifest.sha256") > "$evidence_root/migration-hashes.log"
echo 'PASS: frozen migration SHA-256 manifest verified'

issuance_migration='20261008190000_winwin_membership_issuance_provenance.sql'
revocation_migration='20261008210000_winwin_membership_revocation_closure.sql'
foundation_migration='20261009100000_winwin_basic_collaborator_terms_foundation.sql'
proposal_migration='20261009110000_winwin_invitation_proposal.sql'
acceptance_migration='20261009120000_winwin_invitation_acceptance.sql'
if [[ "${MEMBERSHIP_ISSUANCE_VERIFY:-false}" = 'true' || "${BASIC_COLLABORATOR_FOUNDATION_VERIFY:-false}" = 'true' || ( "${INVITATION_PROPOSAL_VERIFY:-false}" = 'true' && "${INVITATION_PROPOSAL_FRESH_VERIFY:-false}" != 'true' ) || ( "${INVITATION_ACCEPTANCE_VERIFY:-false}" = 'true' && "${INVITATION_ACCEPTANCE_FRESH_VERIFY:-false}" != 'true' ) || ( "${MEMBERSHIP_REVOCATION_VERIFY:-false}" = 'true' && "${MEMBERSHIP_REVOCATION_FRESH_VERIFY:-false}" != 'true' ) ]]; then
  mv "$run_root/supabase/migrations/$acceptance_migration" "$run_root/$acceptance_migration"
fi
if [[ "${MEMBERSHIP_ISSUANCE_VERIFY:-false}" = 'true' || "${BASIC_COLLABORATOR_FOUNDATION_VERIFY:-false}" = 'true' || ( "${INVITATION_PROPOSAL_VERIFY:-false}" = 'true' && "${INVITATION_PROPOSAL_FRESH_VERIFY:-false}" != 'true' ) || ( "${MEMBERSHIP_REVOCATION_VERIFY:-false}" = 'true' && "${MEMBERSHIP_REVOCATION_FRESH_VERIFY:-false}" != 'true' ) ]]; then
  mv "$run_root/supabase/migrations/$proposal_migration" "$run_root/$proposal_migration"
fi
if [[ "${MEMBERSHIP_ISSUANCE_VERIFY:-false}" = 'true' || "${BASIC_COLLABORATOR_FOUNDATION_VERIFY:-false}" = 'true' || ( "${MEMBERSHIP_REVOCATION_VERIFY:-false}" = 'true' && "${MEMBERSHIP_REVOCATION_FRESH_VERIFY:-false}" != 'true' ) ]]; then
  mv "$run_root/supabase/migrations/$foundation_migration" "$run_root/$foundation_migration"
fi
if [[ "${MEMBERSHIP_ISSUANCE_VERIFY:-false}" = 'true' || ( "${MEMBERSHIP_REVOCATION_VERIFY:-false}" = 'true' && "${MEMBERSHIP_REVOCATION_FRESH_VERIFY:-false}" != 'true' ) ]]; then
  mv "$run_root/supabase/migrations/$revocation_migration" "$run_root/$revocation_migration"
fi
if [[ "${MEMBERSHIP_ISSUANCE_VERIFY:-false}" = 'true' ]]; then
  mv "$run_root/supabase/migrations/$issuance_migration" "$run_root/$issuance_migration"
fi

supabase --workdir "$run_root" start >/dev/null 2>&1
started=1
status_output="$(supabase --workdir "$run_root" status -o env)"
api_url="$(printf '%s\n' "$status_output" | sed -n 's/^API_URL=//p' | tr -d '"')"
anon_key="$(printf '%s\n' "$status_output" | sed -n -e 's/^PUBLISHABLE_KEY=//p' -e 's/^ANON_KEY=//p' | head -1 | tr -d '"')"
[[ -n "$api_url" ]] || { echo 'FAIL: local API URL unavailable' >&2; exit 1; }
[[ -n "$anon_key" ]] || { echo 'FAIL: local public client key unavailable' >&2; exit 1; }
echo 'PASS: disposable Supabase public client configuration discovered'

password="Slice1B-$RANDOM-$RANDOM!"
signup() {
  local label="$1"
  local response user_id
  response="$(curl -sS "$api_url/auth/v1/signup" \
    -H "apikey: $anon_key" -H 'Content-Type: application/json' \
    --data "{\"email\":\"slice1b-$label@example.invalid\",\"password\":\"$password\",\"data\":{\"display_name\":\"Slice 1B $label\"}}")"
  user_id="$(printf '%s' "$response" | jq -r '.user.id // empty')"
  if [[ -z "$user_id" ]]; then
    echo "FAIL: local Auth signup $label: $(printf '%s' "$response" | jq -r '.msg // .message // .error_description // "unknown safe error"')" >&2
    return 1
  fi
  printf '%s' "$user_id"
}
a_subject="$(signup a)"
b_subject="$(signup b)"
c_subject="$(signup c)"

docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
  -v "a_subject=$a_subject" -v "b_subject=$b_subject" -v "c_subject=$c_subject" \
  < "$repo_root/supabase/tests/winwin-slice-1b/fixture.sql" > "$evidence_root/fixture.log"
echo 'PASS: disposable A/B/C canonical authority fixture provisioned'

if [[ "${MEMBERSHIP_ISSUANCE_VERIFY:-false}" = 'true' ]]; then
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-membership-issuance/upgrade-snapshot.sql" > "$evidence_root/membership-issuance-upgrade-snapshot.log"
  mv "$run_root/$issuance_migration" "$run_root/supabase/migrations/$issuance_migration"
  supabase --workdir "$run_root" migration up --local > "$evidence_root/membership-issuance-upgrade.log" 2>&1
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-membership-issuance/upgrade-observe.sql" > "$evidence_root/membership-issuance-upgrade-observe.log" 2>&1
  echo 'PASS: 018-to-019 upgrade preserves all existing WinWin rows and creates no inferred issuers'
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-membership-issuance/security.sql" > "$evidence_root/membership-issuance-security.log" 2>&1
  echo 'PASS: prospective Membership issuer provenance security and rollback SQL checks'
  bash "$repo_root/scripts/verification/verify-winwin-membership-issuance-race.sh" "supabase_db_$project_id" "$evidence_root"
  if [[ "${MEMBERSHIP_REVOCATION_VERIFY:-false}" != 'true' ]]; then
    mv "$run_root/$revocation_migration" "$run_root/supabase/migrations/$revocation_migration"
    supabase --workdir "$run_root" migration up --local > "$evidence_root/current-tail-upgrade.log" 2>&1
  fi
fi

(cd "$repo_root/app" && \
  SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
  npm exec -- vitest run --config vitest.slice1b-local.config.ts) | tee "$evidence_root/adapter.log"

expected_cardinality='1|1|1'
if [[ -n "${SLICE1B_PLAYWRIGHT_MODULE:-}" ]]; then
  (cd "$repo_root/app" && \
    SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
    SLICE1B_EVIDENCE_ROOT="$evidence_root" node integration/slice1b.browser.mjs) | tee "$evidence_root/browser.log"
  expected_cardinality='3|3|3'
fi

cardinality="$(docker exec -i "supabase_db_$project_id" psql -X -At -U postgres -d postgres -c \
  "SELECT (SELECT count(*) FROM public.winwin_care_updates WHERE case_id='b5000000-0000-4000-8000-000000000001') || '|' || (SELECT count(*) FROM public.winwin_care_update_versions) || '|' || (SELECT count(*) FROM public.winwin_care_update_command_receipts);")"
[[ "$cardinality" = "$expected_cardinality" ]] || { echo "FAIL: unexpected publication cardinality $cardinality" >&2; exit 1; }
echo "PASS: real publication cardinality $cardinality (envelope | version | receipt)"
if [[ "${SLICE1C_VERIFY:-false}" = 'true' ]]; then
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-action-assignment/fixture.sql" > "$evidence_root/action-fixture.log"
  (cd "$repo_root/app" && \
    SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
    npm exec -- vitest run --config vitest.slice1c-local.config.ts) | tee "$evidence_root/action-adapter.log"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -v "a_subject=$a_subject" < "$repo_root/supabase/tests/winwin-action-assignment/security.sql" > "$evidence_root/action-security.log"
  echo 'PASS: Action assignment adversarial SQL checks'
  if [[ -n "${SLICE1B_PLAYWRIGHT_MODULE:-}" ]]; then
    (cd "$repo_root/app" && \
      SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
      SLICE1B_EVIDENCE_ROOT="$evidence_root" node integration/slice1c.browser.mjs) | tee "$evidence_root/action-browser.log"
    expected_actions='3|3|6|6|6|24|3'
  else
    expected_actions='1|1|2|2|2|8|1'
  fi
  action_cardinality="$(docker exec -i "supabase_db_$project_id" psql -X -At -U postgres -d postgres -c \
    "SELECT (SELECT count(*) FROM public.winwin_actions) || '|' || (SELECT count(*) FROM public.winwin_responsibility_cycles) || '|' || (SELECT count(*) FROM public.winwin_action_transition_events) || '|' || (SELECT count(*) FROM public.winwin_case_activity_events) || '|' || (SELECT count(*) FROM public.winwin_action_audit_events) || '|' || (SELECT count(*) FROM public.winwin_action_audit_proofs) || '|' || (SELECT count(*) FROM public.winwin_action_command_receipts);")"
  [[ "$action_cardinality" = "$expected_actions" ]] || { echo "FAIL: Action atomic cardinality $action_cardinality" >&2; exit 1; }
  echo "PASS: Action atomic cardinality $action_cardinality (Action | cycle | transition | activity | audit | proof | receipt)"
  if [[ "${SLICE1D_VERIFY:-false}" = 'true' ]]; then
    docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
      -v "a_subject=$a_subject" -v "b_subject=$b_subject" < "$repo_root/supabase/tests/winwin-action-acceptance/security.sql" > "$evidence_root/acceptance-security.log" 2>&1
    echo 'PASS: acceptance adversarial SQL checks'
    (cd "$repo_root/app" && \
      SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
      npm exec -- vitest run --config vitest.slice1d-local.config.ts) | tee "$evidence_root/acceptance-adapter.log"
    if [[ -n "${SLICE1B_PLAYWRIGHT_MODULE:-}" ]]; then
      (cd "$repo_root/app" && \
        SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
        SLICE1B_EVIDENCE_ROOT="$evidence_root" node integration/slice1d.browser.mjs) | tee "$evidence_root/acceptance-browser.log"
    fi
    if [[ "${SLICE1E_VERIFY:-false}" = 'true' ]]; then
      docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
        < "$repo_root/supabase/tests/winwin-action-start/fixture.sql" > "$evidence_root/start-fixture.log"
      docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
        -v "a_subject=$a_subject" -v "b_subject=$b_subject" < "$repo_root/supabase/tests/winwin-action-start/security.sql" > "$evidence_root/start-security.log" 2>&1
      echo 'PASS: start adversarial SQL checks'
      (cd "$repo_root/app" && \
        SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
        npm exec -- vitest run --config vitest.slice1e-local.config.ts) | tee "$evidence_root/start-adapter.log"
      if [[ -n "${SLICE1B_PLAYWRIGHT_MODULE:-}" ]]; then
        (cd "$repo_root/app" && \
          SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
          SLICE1B_EVIDENCE_ROOT="$evidence_root" node integration/slice1e.browser.mjs) | tee "$evidence_root/start-browser.log"
      fi
      if [[ "${SLICE1F_VERIFY:-false}" = 'true' ]]; then
        docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
          < "$repo_root/supabase/tests/winwin-action-completion/fixture.sql" > "$evidence_root/completion-fixture.log"
        docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
          -v "a_subject=$a_subject" -v "b_subject=$b_subject" < "$repo_root/supabase/tests/winwin-action-completion/security.sql" > "$evidence_root/completion-security.log" 2>&1
        echo 'PASS: completion adversarial SQL checks'
        (cd "$repo_root/app" && \
          SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
          npm exec -- vitest run --config vitest.slice1f-local.config.ts) | tee "$evidence_root/completion-adapter.log"
        if [[ -n "${SLICE1B_PLAYWRIGHT_MODULE:-}" ]]; then
          (cd "$repo_root/app" && \
            SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
            SLICE1B_EVIDENCE_ROOT="$evidence_root" node integration/slice1f.browser.mjs) | tee "$evidence_root/completion-browser.log"
        fi
        bash "$repo_root/scripts/verification/verify-winwin-completion-revoke-race.sh" "supabase_db_$project_id" "$b_subject" "$evidence_root"
        docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
          < "$repo_root/supabase/tests/winwin-action-completion/consistency.sql" | tee "$evidence_root/completion-consistency.log"
      else
        bash "$repo_root/scripts/verification/verify-winwin-start-revoke-race.sh" "supabase_db_$project_id" "$b_subject" "$evidence_root"
      fi
      docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
        < "$repo_root/supabase/tests/winwin-action-start/consistency.sql" | tee "$evidence_root/start-consistency.log"
    else
      bash "$repo_root/scripts/verification/verify-winwin-acceptance-revoke-race.sh" "supabase_db_$project_id" "$b_subject" "$evidence_root"
    fi
    docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
      < "$repo_root/supabase/tests/winwin-action-acceptance/consistency.sql" | tee "$evidence_root/acceptance-consistency.log"
  else
    bash "$repo_root/scripts/verification/verify-winwin-action-revoke-race.sh" "supabase_db_$project_id" "$a_subject" "$evidence_root"
  fi
fi
if [[ "${SLICE1G_VERIFY:-false}" = 'true' ]]; then
  [[ "${SLICE1F_VERIFY:-false}" = 'true' ]] || { echo 'FAIL: revocation requires completion regression chain' >&2; exit 1; }
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-grant-revocation/fixture.sql" > "$evidence_root/revocation-fixture.log"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -v "a_subject=$a_subject" -v "b_subject=$b_subject" \
    < "$repo_root/supabase/tests/winwin-grant-revocation/security.sql" > "$evidence_root/revocation-security.log" 2>&1
  echo 'PASS: issuer revocation adversarial SQL checks'
  (cd "$repo_root/app" && \
    SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
    npm exec -- vitest run --config vitest.slice1g-local.config.ts) | tee "$evidence_root/revocation-adapter.log"
  if [[ -n "${SLICE1B_PLAYWRIGHT_MODULE:-}" ]]; then
    (cd "$repo_root/app" && \
      SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
      SLICE1B_EVIDENCE_ROOT="$evidence_root" node integration/slice1g.browser.mjs) | tee "$evidence_root/revocation-browser.log"
  fi
  bash "$repo_root/scripts/verification/verify-winwin-issuer-revoke-race.sh" "supabase_db_$project_id" "$a_subject" "$b_subject" "$evidence_root"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-grant-revocation/consistency.sql" | tee "$evidence_root/revocation-consistency.log"
fi
if [[ "${SLICE1H_VERIFY:-false}" = 'true' ]]; then
  [[ "${SLICE1G_VERIFY:-false}" = 'true' ]] || { echo 'FAIL: reassignment requires revocation regression chain' >&2; exit 1; }
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-action-reassignment/fixture.sql" > "$evidence_root/reassignment-fixture.log"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -v "a_subject=$a_subject" -v "b_subject=$b_subject" \
    < "$repo_root/supabase/tests/winwin-action-reassignment/security.sql" > "$evidence_root/reassignment-security.log" 2>&1
  echo 'PASS: ended Action reassignment adversarial SQL checks'
  (cd "$repo_root/app" && \
    SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
    npm exec -- vitest run --config vitest.slice1h-local.config.ts) | tee "$evidence_root/reassignment-adapter.log"
  if [[ -n "${SLICE1B_PLAYWRIGHT_MODULE:-}" ]]; then
    (cd "$repo_root/app" && \
      SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
      SLICE1B_EVIDENCE_ROOT="$evidence_root" node integration/slice1h.browser.mjs) | tee "$evidence_root/reassignment-browser.log"
  fi
  expected_successors=3
  if [[ "${SLICE1I_VERIFY:-false}" = 'true' && -n "${SLICE1B_PLAYWRIGHT_MODULE:-}" ]]; then
    (cd "$repo_root/app" && \
      SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
      SLICE1B_EVIDENCE_ROOT="$evidence_root" node integration/slice1i.browser.mjs) | tee "$evidence_root/responsibility-ui-browser.log"
    expected_successors=6
  fi
  bash "$repo_root/scripts/verification/verify-winwin-reassignment-target-revoke-race.sh" "supabase_db_$project_id" "$b_subject" "$evidence_root"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -v "expected_successors=$expected_successors" \
    < "$repo_root/supabase/tests/winwin-action-reassignment/consistency.sql" | tee "$evidence_root/reassignment-consistency.log"
fi
if [[ "${MEMBERSHIP_REVOCATION_VERIFY:-false}" = 'true' ]]; then
  d_subject="$(signup d)"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -v "a_subject=$a_subject" -v "b_subject=$b_subject" -v "d_subject=$d_subject" \
    < "$repo_root/supabase/tests/winwin-membership-revocation/fixture.sql" > "$evidence_root/membership-revocation-fixture.log" 2>&1
  if [[ "${MEMBERSHIP_REVOCATION_FRESH_VERIFY:-false}" != 'true' ]]; then
    docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
      < "$repo_root/supabase/tests/winwin-membership-revocation/upgrade-snapshot.sql" > "$evidence_root/membership-revocation-upgrade-snapshot.log"
    mv "$run_root/$revocation_migration" "$run_root/supabase/migrations/$revocation_migration"
    supabase --workdir "$run_root" migration up --local > "$evidence_root/membership-revocation-upgrade.log" 2>&1
    docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
      < "$repo_root/supabase/tests/winwin-membership-revocation/upgrade-observe.sql" > "$evidence_root/membership-revocation-upgrade-observe.log" 2>&1
    echo 'PASS: 019-to-020 rich historical preservation upgrade'
  else
    echo 'PASS: fresh 020 regression uses complete current migration manifest'
  fi
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-membership-revocation/security.sql" > "$evidence_root/membership-revocation-security.log" 2>&1
  echo 'PASS: Membership issuer authority, precise lifecycle closure, atomic rollback and security SQL'
  target_member="$(docker exec -i "supabase_db_$project_id" psql -X -At -U postgres -d postgres -c "SELECT membership_id FROM winwin_membership_revocation_harness.participants WHERE label='target';")"
  pending_member="$(docker exec -i "supabase_db_$project_id" psql -X -At -U postgres -d postgres -c "SELECT membership_id FROM winwin_membership_revocation_harness.participants WHERE label='pending';")"
  (cd "$repo_root/app" && SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
    MEMBERSHIP_REVOCATION_TARGET="$target_member" MEMBERSHIP_REVOCATION_PENDING="$pending_member" \
    npm exec -- vitest run --config vitest.membership-revocation-local.config.ts) | tee "$evidence_root/membership-revocation-client.log"
  bash "$repo_root/scripts/verification/verify-winwin-membership-revocation-races.sh" "supabase_db_$project_id" "$evidence_root"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-membership-revocation/consistency.sql" | tee "$evidence_root/membership-revocation-consistency.log"
fi
if [[ "${BASIC_COLLABORATOR_FOUNDATION_VERIFY:-false}" = 'true' ]]; then
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-basic-collaborator-foundation/upgrade-snapshot.sql" > "$evidence_root/basic-foundation-upgrade-snapshot.log"
fi
if [[ -f "$run_root/$foundation_migration" ]]; then
  mv "$run_root/$foundation_migration" "$run_root/supabase/migrations/$foundation_migration"
  supabase --workdir "$run_root" migration up --local > "$evidence_root/basic-foundation-upgrade.log" 2>&1
fi
if [[ "${BASIC_COLLABORATOR_FOUNDATION_VERIFY:-false}" = 'true' ]]; then
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-basic-collaborator-foundation/upgrade-observe.sql" | tee "$evidence_root/basic-foundation-upgrade-observe.log"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-basic-collaborator-foundation/security.sql" > "$evidence_root/basic-foundation-security.log" 2>&1
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-basic-collaborator-foundation/upgrade-observe.sql" > "$evidence_root/basic-foundation-no-authority.log"
  echo 'PASS: fixed profile, deterministic terms, immutable private ACL boundary and unchanged authority'
fi
if [[ "${INVITATION_PROPOSAL_VERIFY:-false}" = 'true' && "${INVITATION_PROPOSAL_FRESH_VERIFY:-false}" != 'true' ]]; then
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-invitation-proposal/upgrade-snapshot.sql" > "$evidence_root/proposal-upgrade-snapshot.log"
fi
if [[ -f "$run_root/$proposal_migration" ]]; then
  mv "$run_root/$proposal_migration" "$run_root/supabase/migrations/$proposal_migration"
  supabase --workdir "$run_root" migration up --local > "$evidence_root/proposal-upgrade.log" 2>&1
fi
if [[ "${INVITATION_PROPOSAL_VERIFY:-false}" = 'true' ]]; then
  if [[ "${INVITATION_PROPOSAL_FRESH_VERIFY:-false}" != 'true' ]]; then
    docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
      < "$repo_root/supabase/tests/winwin-invitation-proposal/upgrade-observe.sql" | tee "$evidence_root/proposal-upgrade-observe.log"
  else
    docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
      < "$repo_root/supabase/tests/winwin-basic-collaborator-foundation/security.sql" > "$evidence_root/basic-foundation-security.log" 2>&1
    echo 'PASS: fresh 021B includes unchanged 021A profile/terms security tests'
  fi
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -v "a_subject=$a_subject" -v "b_subject=$b_subject" -v "c_subject=$c_subject" \
    < "$repo_root/supabase/tests/winwin-invitation-proposal/fixture.sql" > "$evidence_root/proposal-fixture.log"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-invitation-proposal/security.sql" > "$evidence_root/proposal-security.log" 2>&1
  proposal_terms="$(docker exec -i "supabase_db_$project_id" psql -X -At -U postgres -d postgres -c 'SELECT winwin_proposal_harness.terms();')"
  (cd "$repo_root/app" && INVITATION_PROPOSAL_TERMS="$proposal_terms" SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
    npm exec -- vitest run --config vitest.invitation-proposal-local.config.ts) | tee "$evidence_root/proposal-public-client.log"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-invitation-proposal/consistency.sql" | tee "$evidence_root/proposal-consistency.log"
fi
if [[ "${INVITATION_ACCEPTANCE_VERIFY:-false}" = 'true' && "${INVITATION_ACCEPTANCE_FRESH_VERIFY:-false}" != 'true' ]]; then
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-invitation-acceptance/upgrade-snapshot.sql" > "$evidence_root/invitation-acceptance-upgrade-snapshot.log"
fi
if [[ -f "$run_root/$acceptance_migration" ]]; then
  mv "$run_root/$acceptance_migration" "$run_root/supabase/migrations/$acceptance_migration"
  supabase --workdir "$run_root" migration up --local > "$evidence_root/invitation-acceptance-upgrade.log" 2>&1
fi
if [[ "${INVITATION_ACCEPTANCE_VERIFY:-false}" = 'true' ]]; then
  if [[ "${INVITATION_ACCEPTANCE_FRESH_VERIFY:-false}" != 'true' ]]; then
    docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
      < "$repo_root/supabase/tests/winwin-invitation-acceptance/upgrade-observe.sql" | tee "$evidence_root/invitation-acceptance-upgrade-observe.log"
  fi
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-invitation-acceptance/fixture.sql" > "$evidence_root/invitation-acceptance-fixture.log"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-invitation-acceptance/security.sql" > "$evidence_root/invitation-acceptance-security.log" 2>&1
  acceptance_inputs="$(docker exec -i "supabase_db_$project_id" psql -X -At -U postgres -d postgres -c 'SELECT jsonb_object_agg(label,args) FROM winwin_acceptance_harness.invitations;')"
  (cd "$repo_root/app" && INVITATION_ACCEPTANCE_INPUTS="$acceptance_inputs" SLICE1B_SUPABASE_URL="$api_url" SLICE1B_ANON_KEY="$anon_key" SLICE1B_PASSWORD="$password" \
    npm exec -- vitest run --config vitest.invitation-acceptance-local.config.ts) | tee "$evidence_root/invitation-acceptance-client.log"
  bash "$repo_root/scripts/verification/verify-winwin-invitation-acceptance-races.sh" "supabase_db_$project_id" "$evidence_root"
  docker exec -i "supabase_db_$project_id" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < "$repo_root/supabase/tests/winwin-invitation-acceptance/consistency.sql" | tee "$evidence_root/invitation-acceptance-consistency.log"
fi
echo 'PASS: WinWin Slice 1B real A/B/C local verification complete'
