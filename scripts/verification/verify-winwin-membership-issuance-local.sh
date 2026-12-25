#!/usr/bin/env bash
set -Eeuo pipefail
export MEMBERSHIP_ISSUANCE_VERIFY=true
exec bash "$(dirname "${BASH_SOURCE[0]}")/verify-winwin-slice-1i-local.sh"
