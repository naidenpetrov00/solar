#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${STATE_DIRECTORY:?Run with the Solar backup service state directory}"
source_env=${SOLAR_BACKUP_SOURCE_ENV:-/etc/solar/backup/source.env}
compose=(docker compose --project-name solar --env-file .env.production -f compose.production.yaml)
timer_pattern='solar-dispatch@*.timer'
dispatcher_pattern='solar-dispatch@*.service'
paused_timers=()
restart_web=0
stage=
archived=0

exec 8>"$STATE_DIRECTORY/backup.lock"
flock -n 8 || { printf 'A Solar backup is already running.\n' >&2; exit 1; }

resume_services() {
  if ((restart_web)); then
    "${compose[@]}" start --wait --wait-timeout 60 web || return 1
    restart_web=0
  fi
  if ((${#paused_timers[@]})); then
    systemctl start "${paused_timers[@]}" || return 1
    paused_timers=()
  fi
}

finish() {
  local status=$?
  trap - EXIT
  if ! resume_services; then
    printf 'Could not resume the Solar services. Check web and the dispatch timers.\n' >&2
    status=1
  fi
  if [[ -n "$stage" ]]; then
    if ((archived)); then
      rm -rf -- "$stage" || status=1
    else
      printf 'Solar backup staging retained at %s\n' "$stage" >&2
    fi
  fi
  exit "$status"
}

trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

test -r "$source_env"
bash deploy/backup/borg.sh check

active_timers=$(systemctl list-units --type=timer --state=active --plain --no-legend --no-pager "$timer_pattern")
while read -r timer _; do
  case "$timer" in
    solar-dispatch@orders.timer|solar-dispatch@inquiries.timer) paused_timers+=("$timer") ;;
  esac
done <<< "$active_timers"
if ((${#paused_timers[@]})); then
  systemctl stop "${paused_timers[@]}"
fi

for ((waited = 0; ; waited++)); do
  active_dispatchers=$(systemctl list-units --type=service --state=active,activating,deactivating \
    --plain --no-legend --no-pager "$dispatcher_pattern")
  [[ -z "$active_dispatchers" ]] && break
  if ((waited == 100)); then
    printf 'Solar dispatchers did not drain before backup.\n' >&2
    exit 1
  fi
  sleep 1
done

running_web=$("${compose[@]}" ps --quiet --status running web)
if [[ -n "$running_web" ]]; then
  restart_web=1
  "${compose[@]}" stop --timeout 60 web
fi

stage=$(mktemp -d -- "$STATE_DIRECTORY/capture.XXXXXXXX")
SOLAR_BACKUP_COMPOSE_PROJECT=solar SOLAR_BACKUP_COMPOSE_ENV=.env.production \
  node --env-file="$source_env" deploy/backup/solar-backup.mjs create "$stage/bundle"

resume_services
bash deploy/backup/borg.sh send "$stage/bundle"
archived=1
