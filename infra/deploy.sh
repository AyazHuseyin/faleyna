#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${RELEASE:?set RELEASE to the source revision}"
: "${FALEYNA_ENV:?set FALEYNA_ENV to dev, uat or prod}"
case "$FALEYNA_ENV" in dev|uat|prod) ;; *) exit 2;; esac
case "$FALEYNA_ENV" in dev) port=15079;; uat) port=15080;; prod) port=15081;; esac
export API_PORT="${API_PORT:-$port}"
umask 077
envfile="${FALEYNA_CONFIG_DIR:-/opt/faleyna/$FALEYNA_ENV}/credentials.env"
bash infra/prepare-env.sh
exec 9>"$envfile.lock"
flock 9
source "$envfile"
compose=(docker compose --env-file "$envfile" --project-name "faleyna_$FALEYNA_ENV" -f infra/compose.yml)
"${compose[@]}" build api
"${compose[@]}" up -d --wait db
sql=("${compose[@]}" exec -T db psql -Xq -U postgres -d faleyna -v ON_ERROR_STOP=1)
for file in db/migrations/*.sql; do
  name=${file##*/}; version=$((10#${name%%_*}))
  hash=$(sha256sum "$file" | cut -d' ' -f1 | tr 'a-f' 'A-F')
  {
    cat <<'SQL'
BEGIN;
SELECT pg_advisory_xact_lock(861405);
CREATE SCHEMA IF NOT EXISTS app;
CREATE TABLE IF NOT EXISTS app.migration(version integer PRIMARY KEY, checksum text NOT NULL);
SQL
    printf "DO \$\$ BEGIN IF EXISTS(SELECT FROM app.migration WHERE version=%d AND checksum<>'%s') THEN RAISE EXCEPTION 'migration checksum mismatch'; END IF; END \$\$;\n" "$version" "$hash"
    printf 'SELECT NOT EXISTS(SELECT FROM app.migration WHERE version=%d) AS needed \\gset\n\\if :needed\n' "$version"
    cat "$file"
    printf "\nINSERT INTO app.migration VALUES(%d,'%s');\n" "$version" "$hash"
    printf '\\endif\nCOMMIT;\n'
  } | "${sql[@]}"
done
# Create the API login once and restrict it to tables needed by the public routes.
{
  printf "SELECT NOT EXISTS(SELECT FROM pg_roles WHERE rolname='faleyna_api') AS needed \\gset\n"
  printf '\\if :needed\n'
  printf "CREATE ROLE faleyna_api LOGIN PASSWORD '%s';\n" "$API_PASSWORD"
  printf '\\endif\n'
  echo 'GRANT USAGE ON SCHEMA app TO faleyna_api;'
  echo 'GRANT SELECT ON app.kind,app.offering,app.advisor,app.session,app.reading,app.result,app.migration TO faleyna_api;'
  printf "SELECT NOT EXISTS(SELECT FROM pg_roles WHERE rolname='faleyna_worker') AS needed \\gset\n"
  printf '\\if :needed\n'
  printf "CREATE ROLE faleyna_worker LOGIN PASSWORD '%s';\n" "$WORKER_PASSWORD"
  printf '\\endif\n'
  echo 'GRANT USAGE ON SCHEMA app TO faleyna_worker;'
  echo 'GRANT EXECUTE ON FUNCTION app.daily_message(text,text,timestamptz) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.make_quote(uuid,text,text),app.confirm_input(uuid,uuid,uuid,text,text[]),app.cancel_reading(uuid,uuid) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.maintain_data() TO faleyna_worker;'
} | "${sql[@]}"
"${compose[@]}" up -d --no-build api worker
curl --retry 20 --retry-all-errors --retry-delay 1 -fsS "http://127.0.0.1:${API_PORT:-15080}/health/ready"
