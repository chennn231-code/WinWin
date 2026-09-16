#!/usr/bin/env bash
set -Eeuo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "$script_dir/../.." && pwd)"
manifest="$repo_root/supabase/tests/migration-manifest.sha256"
migration_root="$repo_root/supabase/migrations"

mapfile_compat() {
  local target_name="$1"
  local source_command="$2"
  local values=()
  while IFS= read -r value; do values+=("$value"); done < <(eval "$source_command")
  eval "$target_name=(\"\${values[@]}\")"
}

mapfile_compat expected_files "awk '{print \$2}' \"$manifest\""
mapfile_compat actual_files "find \"$migration_root\" -maxdepth 1 -type f -name '*.sql' -exec basename {} \\; | LC_ALL=C sort"

if [[ "${expected_files[*]}" != "${actual_files[*]}" ]]; then
  echo 'FAIL: formal migration filenames differ from the exact manifest' >&2
  diff -u <(printf '%s\n' "${expected_files[@]}") <(printf '%s\n' "${actual_files[@]}") || true
  exit 1
fi

previous=''
for filename in "${expected_files[@]}"; do
  if [[ -n "$previous" && "$filename" < "$previous" ]]; then
    echo 'FAIL: manifest is not in lexical migration order' >&2
    exit 1
  fi
  previous="$filename"
done

(cd "$migration_root" && shasum -a 256 -c "$manifest")
echo "PASS: exact ordered migration manifest (${#expected_files[@]} files)"
