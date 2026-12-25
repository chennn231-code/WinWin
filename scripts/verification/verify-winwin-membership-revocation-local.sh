#!/usr/bin/env bash
set -Eeuo pipefail
export MEMBERSHIP_REVOCATION_VERIFY=true
exec bash "$(dirname "${BASH_SOURCE[0]}")/verify-winwin-membership-issuance-local.sh"
