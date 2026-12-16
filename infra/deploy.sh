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
  echo 'GRANT EXECUTE ON FUNCTION app.claim_astrology_calendar_notifications(integer),app.finish_astrology_calendar_notification(uuid,date,boolean) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.mark_astrology_calendar_read(uuid,uuid,date),app.astrology_calendar_notification_unread(uuid,date),app.astrology_calendar_unread_count(uuid) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.purchase_astrology_week(uuid,uuid,jsonb),app.astrology_calendar_weeks(uuid),app.astrology_calendar_days(uuid,uuid),app.retry_astrology_calendar_day(uuid,uuid,date) TO faleyna_api;'
  echo 'GRANT SELECT ON app.kind,app.offering,app.advisor,app.advisor_profile,app.session,app.reading,app.result,app.migration TO faleyna_api;'
  printf "SELECT NOT EXISTS(SELECT FROM pg_roles WHERE rolname='faleyna_worker') AS needed \\gset\n"
  printf '\\if :needed\n'
  printf "CREATE ROLE faleyna_worker LOGIN PASSWORD '%s';\n" "$WORKER_PASSWORD"
  printf '\\endif\n'
  echo 'GRANT USAGE ON SCHEMA app TO faleyna_worker;'
  printf "SELECT NOT EXISTS(SELECT FROM pg_roles WHERE rolname='faleyna_generation') AS needed \\gset\n"
  printf '\\if :needed\n'
  printf "CREATE ROLE faleyna_generation LOGIN PASSWORD '%s';\n" "$GENERATION_PASSWORD"
  printf '\\endif\n'
  echo 'GRANT USAGE ON SCHEMA app TO faleyna_generation;'
  echo 'GRANT EXECUTE ON FUNCTION app.claim_astrology_calendar_day(),app.finish_astrology_calendar_day(uuid,date,integer,jsonb,text,text) TO faleyna_generation;'
  echo 'GRANT EXECUTE ON FUNCTION app.claim_generation(),app.generation_input(uuid,uuid),app.generation_job_context(uuid,uuid),app.generation_photos(uuid,uuid),app.finish_generation(uuid,uuid,jsonb),app.missing_daily_horoscopes(date),app.upsert_daily_content(text,date,text,text),app.claim_daily_ai(),app.complete_daily_ai(uuid,text,text,text,text) TO faleyna_generation;'
  echo 'GRANT EXECUTE ON FUNCTION app.confirm_chart(uuid,uuid,uuid,jsonb),app.confirm_coffee(uuid,uuid,uuid,text,bytea,bytea,bytea),app.get_daily_card_with_ai(uuid,timestamptz),app.save_daily_card_ai(uuid,date,text,text,text),app.consume_daily_intention_quota(text,timestamptz,integer),app.enqueue_daily_ai(text,text,text),app.poll_daily_ai(uuid),app.get_daily_checkin_status(uuid,timestamptz),app.claim_daily_checkin(uuid,timestamptz),app.consume_pendulum_free(text,timestamptz),app.search_dream_symbols(text),app.get_cached_daily_content(text,date,text),app.upsert_daily_content(text,date,text,text),app.charge_feature_amethyst(uuid,bigint,text) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.daily_message(text,text,timestamptz),app.draw_daily_card(uuid,timestamptz) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.make_quote(uuid,text,text),app.confirm_input(uuid,uuid,uuid,text,text[]),app.cancel_reading(uuid,uuid) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.mark_reading_read(uuid,uuid),app.set_reading_liked(uuid,uuid,boolean),app.delete_reading(uuid,uuid),app.pending_readings(uuid),app.wallet_ledger(uuid,integer),app.record_ad_reward(uuid,text,text,bigint),app.upsert_device(uuid,uuid,text,text),app.record_store_purchase(text,text,uuid,uuid,bigint),app.record_store_refund(text,text,text,uuid,bigint),app.claim_due_outbox(integer),app.deck_cards(text),app.quota_status(uuid,text),app.unread_count(uuid),app.notifications_list(uuid,integer),app.remove_device(uuid,uuid),app.account_push_tokens(uuid),app.reading_extras(uuid,uuid),app.reading_push_context(uuid) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.register_email(text,text,text,text[],bytea,interval),app.login_email(text),app.oauth_login(text,text,text,text,text[]),app.create_session(uuid,bytea,bytea,interval,interval),app.refresh_session(bytea,bytea,bytea,interval,interval),app.revoke_session(bytea),app.create_auth_code(text,text,bytea,interval),app.consume_auth_code(text,text,bytea,text),app.get_profile(uuid),app.update_profile(uuid,text),app.set_consent(uuid,text,integer,boolean),app.create_support_ticket(uuid,text,text),app.delete_account(uuid) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.confirm_palm(uuid,uuid,uuid,bytea) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.make_katina_quote(uuid,text,integer) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.settle_pendulum(text,uuid,uuid,boolean) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.pendulum_operation_exists(text,uuid),app.pendulum_free_available(text,timestamptz) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.finish_outbox(uuid,boolean),app.clear_invalid_push_token(uuid,text) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.get_notification_preference(uuid),app.set_notification_preference(uuid,boolean,text),app.streak_rescue_candidates(date,integer),app.sky_event_candidates(date,text,integer),app.record_proactive_push(uuid,text,date) TO faleyna_api;'
  echo 'GRANT EXECUTE ON FUNCTION app.maintain_data() TO faleyna_worker;'
} | "${sql[@]}"
"${compose[@]}" up -d --no-build api worker
curl --retry 20 --retry-all-errors --retry-delay 1 -fsS "http://127.0.0.1:${API_PORT:-15080}/health/ready"
