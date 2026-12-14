#!/usr/bin/env bash
set -euo pipefail
case "${FALEYNA_ENV:?}" in dev|uat|prod) ;; *) exit 2;; esac
umask 077
directory="${FALEYNA_CONFIG_DIR:-/opt/faleyna/$FALEYNA_ENV}"
install -d -m 0700 "$directory"
envfile="$directory/credentials.env"
exec 8>"$directory/credentials.lock"
flock 8
if [[ ! -e "$envfile" ]]; then
  credentials=$(mktemp "$directory/.credentials.XXXXXX")
  printf 'DB_ADMIN_PASSWORD=%s\nAPI_PASSWORD=%s\nWORKER_PASSWORD=%s\n' \
    "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > "$credentials"
  mv "$credentials" "$envfile"
elif ! grep -q '^WORKER_PASSWORD=' "$envfile"; then
  printf 'WORKER_PASSWORD=%s\n' "$(openssl rand -hex 32)" >> "$envfile"
fi
if ! grep -q '^GENERATION_PASSWORD=' "$envfile"; then
  printf 'GENERATION_PASSWORD=%s\n' "$(openssl rand -hex 32)" >> "$envfile"
fi
if ! grep -q '^PENDULUM_AI_SECRET=' "$envfile"; then
  printf 'PENDULUM_AI_SECRET=%s\n' "$(openssl rand -hex 32)" >> "$envfile"
fi
