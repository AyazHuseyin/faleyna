#!/usr/bin/env bash
# Run only against the isolated UAT compose project; no volume operations.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${RELEASE:?}" "${PREVIOUS_RELEASE:?}"
[[ $RELEASE != "$PREVIOUS_RELEASE" ]]
docker image inspect "faleyna-api:$PREVIOUS_RELEASE" >/dev/null
compose=(docker compose --env-file /opt/faleyna/uat/credentials.env -p faleyna_uat -f infra/compose.yml)
url="http://127.0.0.1:${API_PORT:-15080}"
sql=("${compose[@]}" exec -T db psql -XAtq -U postgres -d faleyna -v ON_ERROR_STOP=1)
id=$(cat /proc/sys/kernel/random/uuid)
job=$(cat /proc/sys/kernel/random/uuid)
recover() {
  "${compose[@]}" up -d --no-build db api worker
  "${sql[@]}" -c "DELETE FROM app.account WHERE id='$id' AND email='$id@example.invalid'"
}
trap recover EXIT
"${compose[@]}" stop worker
"${sql[@]}" <<SQL
BEGIN;
INSERT INTO app.account(id,email) VALUES('$id','$id@example.invalid');
WITH r AS (INSERT INTO app.reading(owner_id,kind,request_key,ready_at) VALUES('$id','coffee',gen_random_uuid(),now()) RETURNING id)
INSERT INTO app.job(id,reading_id,task,state,attempts,lease_token,lease_until)
SELECT '$job',id,'uat-drill','leased',1,gen_random_uuid(),now()-interval '1 minute' FROM r;
COMMIT;
SQL
start=$SECONDS
"${compose[@]}" start worker
for i in {1..75}; do
  state=$("${sql[@]}" -c "SELECT state FROM app.job WHERE id='$job'")
  [[ $state != queued ]] || break
  sleep 1
done
[[ $state == queued ]]
echo "Expired lease recovery: $((SECONDS-start)) s"
start=$SECONDS
"${compose[@]}" stop db
[[ $(curl -s -o /dev/null -w '%{http_code}' "$url/health/ready") == 503 ]]
curl -fsS "$url/health/live"
"${compose[@]}" up -d --wait db
curl -fsS --retry 15 --retry-all-errors --retry-delay 1 "$url/health/ready"
echo "Database stop and recovery: $((SECONDS-start)) s"
start=$SECONDS
RELEASE="$PREVIOUS_RELEASE" "${compose[@]}" up -d --no-build --no-deps api
curl -fsS --retry 15 --retry-all-errors --retry-delay 1 "$url/api/v1/catalog?clientVersion=1"
"${compose[@]}" up -d --no-build --no-deps api
curl -fsS --retry 15 --retry-all-errors --retry-delay 1 "$url/health/ready"
[[ $("${sql[@]}" -c "SELECT count(*) FROM app.job WHERE id='$job' AND state='queued'") == 1 ]]
echo "Prior and current image deployment: $((SECONDS-start)) s; drill record preserved"
