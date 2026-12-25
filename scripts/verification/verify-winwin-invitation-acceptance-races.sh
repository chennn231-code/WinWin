#!/usr/bin/env bash
set -Eeuo pipefail

db_container="${1:?database container required}"
evidence_root="${2:?evidence directory required}"
mkdir -p "$evidence_root"
tmp_root="$(mktemp -d "${TMPDIR:-/tmp}/winwin-acceptance-races.XXXXXX")"
trap 'rm -rf "$tmp_root"' EXIT

psql() {
  docker exec -i "$db_container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"
}

run_accept() {
  local label="$1" output="$2"
  psql -c "SELECT pg_advisory_lock_shared(821021, 1); SELECT pg_advisory_unlock_shared(821021, 1); SELECT set_config('request.jwt.claim.sub',(SELECT subject::text FROM winwin_proposal_harness.subjects WHERE label='c'),false); DO \$do\$ DECLARE result JSONB; BEGIN BEGIN result:=winwin_acceptance_harness.accept('$label'); RAISE NOTICE 'OUTCOME=SUCCESS'; EXCEPTION WHEN OTHERS THEN IF SQLERRM='WINWIN_FORMATION_CONFLICT' THEN RAISE NOTICE 'OUTCOME=CONFLICT'; ELSIF SQLERRM='WINWIN_NOT_FOUND_OR_NOT_AUTHORIZED' THEN RAISE NOTICE 'OUTCOME=AUTH_DENIED'; ELSIF SQLERRM='WINWIN_PENDING_MEMBERSHIP_CONFLICT' THEN RAISE NOTICE 'OUTCOME=PENDING'; ELSE RAISE; END IF; END; END \$do\$;" >"$output" 2>&1
}

concurrent_pair() {
  local left="$1" right="$2" expected="$3" prefix="$4"
  psql -c "SELECT pg_advisory_lock(821021, 1); SELECT pg_sleep(2); SELECT pg_advisory_unlock(821021, 1);" >"$tmp_root/barrier-$prefix.log" 2>&1 &
  local barrier_pid=$!
  sleep 0.15
  run_accept "$left" "$tmp_root/$prefix-left.log" & local left_pid=$!
  run_accept "$right" "$tmp_root/$prefix-right.log" & local right_pid=$!
  local waiting=0
  for _ in $(seq 1 50); do
    waiting="$(psql -At -c "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' AND query ILIKE '%pg_advisory_lock_shared(821021, 1)%'")"
    [[ "$waiting" -ge 2 ]] && break
    sleep 0.1
  done
  [[ "$waiting" -ge 2 ]] || { echo "FAIL: $prefix clients did not reach the synchronization barrier" >&2; return 1; }
  wait "$barrier_pid"
  wait "$left_pid"
  wait "$right_pid"
  cat "$tmp_root/$prefix-left.log" "$tmp_root/$prefix-right.log" >"$evidence_root/invitation-acceptance-$prefix-race.log"
  local success conflict
  success="$(rg -c 'OUTCOME=SUCCESS' "$evidence_root/invitation-acceptance-$prefix-race.log" || true)"
  conflict="$(rg -c 'OUTCOME=CONFLICT' "$evidence_root/invitation-acceptance-$prefix-race.log" || true)"
  [[ "${success:-0}/${conflict:-0}" = "$expected" ]] || { echo "FAIL: $prefix race outcomes ${success:-0}/${conflict:-0}" >&2; return 1; }
}

case_id_for() {
  psql -At -c "SELECT args->>'p_case_id' FROM winwin_acceptance_harness.invitations WHERE label='$1'"
}

locked_update_race() {
  local label="$1" update_sql="$2" expected="$3" prefix="$4"
  local case_id
  case_id="$(case_id_for "$label")"
  [[ -n "$case_id" ]] || { echo "FAIL: no invitation fixture for $label" >&2; return 1; }
  psql -c "BEGIN; SELECT 1 FROM public.winwin_cases WHERE case_id='$case_id' FOR UPDATE; SELECT pg_sleep(1.5); COMMIT;" >"$tmp_root/lock-$prefix.log" 2>&1 &
  local lock_pid=$!
  sleep 0.15
  run_accept "$label" "$tmp_root/$prefix-accept.log" & local accept_pid=$!
  local waiting=0
  for _ in $(seq 1 50); do
    waiting="$(psql -At -c "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' AND query ILIKE '%winwin_acceptance_harness.accept%'")"
    [[ "$waiting" -ge 1 ]] && break
    sleep 0.1
  done
  [[ "$waiting" -ge 1 ]] || { echo "FAIL: $prefix acceptance did not reach the Case lock" >&2; return 1; }
  psql -c "$update_sql" >"$tmp_root/$prefix-update.log" 2>&1
  wait "$lock_pid"
  wait "$accept_pid"
  cp "$tmp_root/$prefix-accept.log" "$evidence_root/invitation-acceptance-$prefix-race.log"
  rg -q "OUTCOME=$expected" "$tmp_root/$prefix-accept.log" || { echo "FAIL: $prefix race did not produce $expected" >&2; cat "$tmp_root/$prefix-accept.log" >&2; return 1; }
}

concurrent_pair race-same race-same '2/0' same-invitation
concurrent_pair race-collision-a race-collision-b '1/1' equivalent-context
concurrent_pair race-member-a race-member-b '2/0' membership-create

race_count="$(psql -At -c "SELECT count(*) FROM public.winwin_invitation_formations f JOIN winwin_acceptance_harness.invitations i ON (i.args->>'p_invitation_id')::uuid=f.invitation_id WHERE i.label='race-same'")"
[[ "$race_count" = 1 ]] || { echo "FAIL: same invitation produced $race_count formations" >&2; exit 1; }
equivalent_count="$(psql -At -c "SELECT count(*) FROM public.winwin_invitation_formations f JOIN winwin_acceptance_harness.invitations i ON (i.args->>'p_invitation_id')::uuid=f.invitation_id WHERE i.label IN ('race-collision-a','race-collision-b')")"
[[ "$equivalent_count" = 1 ]] || { echo "FAIL: equivalent-context race produced $equivalent_count formations" >&2; exit 1; }
member_shape="$(psql -At -c "SELECT count(DISTINCT f.membership_id)||'/'||count(DISTINCT f.relationship_id)||'/'||count(*) FILTER (WHERE f.membership_created) FROM public.winwin_invitation_formations f JOIN winwin_acceptance_harness.invitations i ON (i.args->>'p_invitation_id')::uuid=f.invitation_id WHERE i.label IN ('race-member-a','race-member-b')")"
[[ "$member_shape" = '1/2/1' ]] || { echo "FAIL: concurrent Membership generation shape $member_shape" >&2; exit 1; }

locked_update_race race-proposer-revoke \
  "SELECT winwin_private.record_grant_lifecycle_event((SELECT grant_id FROM winwin_proposal_harness.paths WHERE label='accept-issuer-17'),'REVOKED',gen_random_uuid(),gen_random_uuid())" \
  AUTH_DENIED proposer-revoke
proposer_rows="$(psql -At -c "SELECT count(*) FROM public.winwin_invitation_acceptances a JOIN winwin_acceptance_harness.invitations i ON (i.args->>'p_invitation_id')::uuid=a.invitation_id WHERE i.label='race-proposer-revoke'")"
[[ "$proposer_rows" = 0 ]] || { echo 'FAIL: revoked proposer race created acceptance evidence' >&2; exit 1; }

recipient_member="$(psql -At -c "SELECT membership_id FROM winwin_acceptance_harness.members WHERE label='recipient-revoke-race'")"
locked_update_race race-recipient-revoke \
  "SELECT winwin_private.record_membership_lifecycle_event('$recipient_member','REVOKED',gen_random_uuid(),gen_random_uuid())" \
  SUCCESS recipient-revoke
replacement_shape="$(psql -At -c "SELECT (f.membership_id<>'$recipient_member'::uuid AND f.membership_created)::text FROM public.winwin_invitation_formations f JOIN winwin_acceptance_harness.invitations i ON (i.args->>'p_invitation_id')::uuid=f.invitation_id WHERE i.label='race-recipient-revoke'")"
[[ "$replacement_shape" = true ]] || { echo 'FAIL: recipient revocation race reused revoked Membership' >&2; exit 1; }

pending_member="$(psql -At -c "SELECT membership_id FROM winwin_acceptance_harness.members WHERE label='pending-race'")"
locked_update_race race-pending-state \
  "SELECT winwin_private.record_membership_lifecycle_event('$pending_member','ENDED',gen_random_uuid(),gen_random_uuid())" \
  SUCCESS pending-state
pending_shape="$(psql -At -c "SELECT (f.membership_id<>'$pending_member'::uuid AND f.membership_created)::text FROM public.winwin_invitation_formations f JOIN winwin_acceptance_harness.invitations i ON (i.args->>'p_invitation_id')::uuid=f.invitation_id WHERE i.label='race-pending-state'")"
[[ "$pending_shape" = true ]] || { echo 'FAIL: pending-state race reused or failed to replace ended generation' >&2; exit 1; }

echo 'PASS: controlled multi-session invitation acceptance races'
