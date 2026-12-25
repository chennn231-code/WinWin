#!/usr/bin/env bash
set -Eeuo pipefail
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export SLICE1C_VERIFY=true
exec bash "$script_dir/verify-winwin-slice-1b-local.sh"
