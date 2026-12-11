#!/usr/bin/env bash
set -euo pipefail

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)
operation=${1:-}
if [[ "$operation" != check || $# -ne 1 ]] && [[ "$operation" != send || $# -ne 2 ]]; then
  printf 'Usage: bash deploy/backup/borg.sh check | send <backup-directory>\n' >&2
  exit 2
fi

: "${BORG_REPO:?Set the dedicated Solar Borg repository}"
: "${SOLAR_BORG_PASSPHRASE_FILE:?Set the path to the Borg passphrase file}"
case "$BORG_REPO" in
  /*|ssh://*) ;;
  *) printf 'Use an absolute local path or SSH URL for BORG_REPO.\n' >&2; exit 2 ;;
esac
passphrase_file=$(realpath -- "$SOLAR_BORG_PASSPHRASE_FILE")
if ! grep -q '[^[:space:]]' -- "$passphrase_file"; then
  printf 'The Borg passphrase file must be readable and non-empty.\n' >&2
  exit 2
fi
unset BORG_PASSPHRASE BORG_PASSCOMMAND
export BORG_REPO
export BORG_REMOTE_PATH=${BORG_REMOTE_PATH:-borg-1.4}

borg_run() {
  BORG_PASSPHRASE_FD=9 borg "$@" 9<"$passphrase_file"
}

borg_run info --json | node --input-type=module -e '
  import { readFileSync } from "node:fs";
  const { encryption } = JSON.parse(readFileSync(0, "utf8"));
  if (!new Set(["repokey", "repokey-blake2", "keyfile", "keyfile-blake2"]).has(encryption?.mode)) {
    console.error("Solar backups require an encrypted Borg repository.");
    process.exitCode = 1;
  }
'

if [[ "$operation" == check ]]; then
  printf 'Solar Borg repository is accessible and encrypted.\n'
  exit 0
fi

bundle=$(cd -- "$2" && pwd -P)
node "$root/deploy/backup/solar-backup.mjs" verify "$bundle"
archive="solar-$(date -u +%Y-%m-%dT%H%M%SZ)-$(node -p 'require("node:crypto").randomBytes(4).toString("hex")')"
(
  cd -- "$bundle"
  borg_run create --stats --compression lz4 "::$archive" solar.dump manifest.json objects
)
printf 'Solar Borg archive created: %s\n' "$archive"
