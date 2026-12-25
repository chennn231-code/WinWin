#!/usr/bin/env bash
set -Eeuo pipefail
export INVITATION_PROPOSAL_VERIFY=true
if [[ "${INVITATION_PROPOSAL_FRESH_VERIFY:-false}" = 'true' ]]; then
  export MEMBERSHIP_REVOCATION_VERIFY=true MEMBERSHIP_REVOCATION_FRESH_VERIFY=true
  exec bash "$(dirname "${BASH_SOURCE[0]}")/verify-winwin-slice-1i-local.sh"
fi
exec bash "$(dirname "${BASH_SOURCE[0]}")/verify-winwin-basic-collaborator-foundation-local.sh"
