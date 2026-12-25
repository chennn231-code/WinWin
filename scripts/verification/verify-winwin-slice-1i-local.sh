#!/usr/bin/env bash
set -Eeuo pipefail
export SLICE1C_VERIFY=true SLICE1D_VERIFY=true SLICE1E_VERIFY=true SLICE1F_VERIFY=true SLICE1G_VERIFY=true SLICE1H_VERIFY=true SLICE1I_VERIFY=true
exec bash "$(dirname "${BASH_SOURCE[0]}")/verify-winwin-slice-1b-local.sh"
