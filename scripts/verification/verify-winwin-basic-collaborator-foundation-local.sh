#!/usr/bin/env bash
set -Eeuo pipefail
export BASIC_COLLABORATOR_FOUNDATION_VERIFY=true
exec bash "$(dirname "${BASH_SOURCE[0]}")/verify-winwin-membership-revocation-local.sh"
