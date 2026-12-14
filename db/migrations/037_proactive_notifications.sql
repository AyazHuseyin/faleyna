-- 037: Proaktif geri çağırma bildirimleri (seri kurtarma & önemli gökyüzü olayları) ve kullanıcı bildirim tercihi.

CREATE TABLE IF NOT EXISTS app.notification_preference (
    account_id uuid PRIMARY KEY REFERENCES app.account(id) ON DELETE CASCADE,
    proactive_enabled boolean NOT NULL DEFAULT true,
    sun_sign text CHECK (sun_sign IS NULL OR sun_sign IN ('koc','boga','ikizler','yengec','aslan','basak','terazi','akrep','yay','oglak','kova','balik')),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app.proactive_push_log (
    account_id uuid NOT NULL REFERENCES app.account(id) ON DELETE CASCADE,
    kind text NOT NULL,
    day date NOT NULL,
    sent_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, kind, day)
);

CREATE OR REPLACE FUNCTION app.get_notification_preference(actor uuid)
RETURNS TABLE(proactive_enabled boolean, sun_sign text)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT COALESCE(p.proactive_enabled, true), p.sun_sign
    FROM account a
    LEFT JOIN notification_preference p ON p.account_id = a.id
    WHERE a.id = actor;
$$;

CREATE OR REPLACE FUNCTION app.set_notification_preference(actor uuid, p_enabled boolean, p_sun_sign text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE
    clean_sign text := nullif(lower(trim(coalesce(p_sun_sign, ''))), '');
BEGIN
    IF clean_sign IS NOT NULL AND clean_sign NOT IN ('koc','boga','ikizler','yengec','aslan','basak','terazi','akrep','yay','oglak','kova','balik') THEN
        clean_sign := NULL;
    END IF;
    INSERT INTO notification_preference(account_id, proactive_enabled, sun_sign, updated_at)
    VALUES (actor, COALESCE(p_enabled, true), clean_sign, now())
    ON CONFLICT (account_id) DO UPDATE
    SET proactive_enabled = COALESCE(p_enabled, notification_preference.proactive_enabled),
        sun_sign = COALESCE(clean_sign, notification_preference.sun_sign),
        updated_at = now();
    RETURN true;
END $$;

CREATE OR REPLACE FUNCTION app.streak_rescue_candidates(p_today date, p_limit integer DEFAULT 50)
RETURNS TABLE(account_id uuid, streak integer, next_reward bigint)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT c.account_id,
           c.streak,
           CASE WHEN ((c.streak + 1) % 7) = 0 THEN 10::bigint ELSE 2::bigint END AS next_reward
    FROM daily_checkin c
    LEFT JOIN notification_preference p ON p.account_id = c.account_id
    WHERE c.streak >= 2
      AND c.last_day = p_today - 1
      AND COALESCE(p.proactive_enabled, true) = true
      AND EXISTS (SELECT 1 FROM device d WHERE d.account_id = c.account_id AND d.push_token IS NOT NULL AND length(trim(d.push_token)) > 0)
      AND NOT EXISTS (SELECT 1 FROM proactive_push_log l WHERE l.account_id = c.account_id AND l.kind = 'streak_rescue' AND l.day = p_today)
    ORDER BY c.streak DESC
    LIMIT LEAST(GREATEST(p_limit, 1), 100);
$$;

CREATE OR REPLACE FUNCTION app.sky_event_candidates(p_today date, p_event_key text, p_limit integer DEFAULT 50)
RETURNS TABLE(account_id uuid, sun_sign text)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT a.id, p.sun_sign
    FROM account a
    LEFT JOIN notification_preference p ON p.account_id = a.id
    WHERE COALESCE(p.proactive_enabled, true) = true
      AND EXISTS (SELECT 1 FROM device d WHERE d.account_id = a.id AND d.push_token IS NOT NULL AND length(trim(d.push_token)) > 0)
      AND NOT EXISTS (SELECT 1 FROM proactive_push_log l WHERE l.account_id = a.id AND l.kind = p_event_key AND l.day = p_today)
    ORDER BY a.id
    LIMIT LEAST(GREATEST(p_limit, 1), 100);
$$;

CREATE OR REPLACE FUNCTION app.record_proactive_push(p_account uuid, p_kind text, p_day date)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
    DELETE FROM proactive_push_log WHERE day < p_day - 45;
    INSERT INTO proactive_push_log(account_id, kind, day)
    VALUES (p_account, p_kind, p_day)
    ON CONFLICT DO NOTHING;
    RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION
    app.get_notification_preference(uuid),
    app.set_notification_preference(uuid, boolean, text),
    app.streak_rescue_candidates(date, integer),
    app.sky_event_candidates(date, text, integer),
    app.record_proactive_push(uuid, text, date)
FROM PUBLIC;
