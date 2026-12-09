INSERT INTO app.offering(kind, advisor, amethyst, enabled, daily_free_slots) VALUES
    ('dream', 'ruhsar', 25, true, 0),
    ('dream', 'ilham_perisi_mira', 30, true, 0),
    ('coffee', 'ruhsar', 25, true, 1),
    ('coffee', 'medyum_nebis', 30, true, 0),
    ('coffee', 'kareemjan', 35, true, 0),
    ('tarot', 'ilham_perisi_mira', 30, true, 0),
    ('tarot', 'kareemjan', 35, true, 0),
    ('tarot', 'medyum_nebis', 40, true, 0),
    ('transit', 'astro_leyla', 55, true, 0),
    ('transit', 'yalvac', 75, true, 0),
    ('solar', 'astro_leyla', 90, true, 0),
    ('solar', 'yalvac', 120, true, 0),
    ('compatibility', 'ilham_perisi_mira', 200, true, 0),
    ('compatibility', 'astro_leyla', 250, true, 0),
    ('natal', 'astro_leyla', 450, true, 0),
    ('natal', 'yalvac', 500, true, 0)
ON CONFLICT (kind, advisor) DO UPDATE SET
    amethyst = EXCLUDED.amethyst,
    enabled = EXCLUDED.enabled,
    daily_free_slots = EXCLUDED.daily_free_slots;

CREATE OR REPLACE FUNCTION app.record_ad_reward(actor uuid, net text, evt text, amt bigint) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE
    w uuid;
    op uuid = gen_random_uuid();
    today_cnt integer;
BEGIN
    IF nullif(trim(coalesce(net,'')),'') IS NULL OR nullif(trim(coalesce(evt,'')),'') IS NULL OR amt <= 0 OR amt > 10 THEN
        RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002';
    END IF;
    SELECT id INTO STRICT w FROM wallet WHERE owner_id = actor FOR UPDATE;
    IF EXISTS(SELECT FROM ad_reward WHERE network = net AND event_id = evt) THEN
        RETURN false;
    END IF;

    SELECT count(*)::int INTO today_cnt
    FROM ad_reward a
    JOIN ledger l ON l.wallet_id = a.wallet_id AND l.operation = a.operation
    WHERE a.wallet_id = w
      AND (l.created_at AT TIME ZONE 'Europe/Istanbul')::date = (now() AT TIME ZONE 'Europe/Istanbul')::date;

    IF today_cnt >= 4 THEN
        RETURN false;
    END IF;

    PERFORM post_entry(w, op, amt, 0, 'ad_reward');
    INSERT INTO ad_reward(network, event_id, wallet_id, operation) VALUES(net, evt, w, op);
    RETURN true;
END $$;
