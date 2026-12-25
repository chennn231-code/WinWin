#!/usr/bin/env bash
set -Eeuo pipefail
export INVITATION_ACCEPTANCE_VERIFY=true
if [[ "${INVITATION_ACCEPTANCE_FRESH_VERIFY:-false}" = 'true' ]]; then
  export INVITATION_PROPOSAL_FRESH_VERIFY=true
fi
exec bash "$(dirname "${BASH_SOURCE[0]}")/verify-winwin-invitation-proposal-local.sh"
