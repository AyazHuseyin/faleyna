ALTER TABLE app.daily_card_draw
    ADD COLUMN IF NOT EXISTS ai_title text,
    ADD COLUMN IF NOT EXISTS ai_message text,
    ADD COLUMN IF NOT EXISTS ai_motto text;

CREATE FUNCTION app.get_daily_card_with_ai(actor uuid, at_time timestamptz)
RETURNS TABLE(
    day date,
    card text,
    asset_key text,
    already_drawn boolean,
    expires_at timestamptz,
    ai_title text,
    ai_message text,
    ai_motto text
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE
    today date = (at_time AT TIME ZONE 'Europe/Istanbul')::date;
    existed boolean;
    chosen text;
BEGIN
    SELECT d.card INTO chosen FROM daily_card_draw d WHERE d.account_id = actor AND d.day = today;
    existed := FOUND;
    IF NOT existed THEN
        SELECT c.code INTO STRICT chosen
        FROM card c
        WHERE c.deck = 'legacy-tarot'
        ORDER BY c.code
        LIMIT 1 OFFSET mod(abs(hashtext(actor::text || ':' || today::text)), (SELECT count(*)::int FROM card WHERE deck = 'legacy-tarot'));

        INSERT INTO daily_card_draw(account_id, day, deck, card)
        VALUES (actor, today, 'legacy-tarot', chosen)
        ON CONFLICT DO NOTHING;
    END IF;

    RETURN QUERY
    SELECT today, d.card, c.asset_key, existed, ((today + 1)::timestamp AT TIME ZONE 'Europe/Istanbul'),
           d.ai_title, d.ai_message, d.ai_motto
    FROM daily_card_draw d
    JOIN card c ON c.deck = d.deck AND c.code = d.card
    WHERE d.account_id = actor AND d.day = today;
END $$;
REVOKE ALL ON FUNCTION app.get_daily_card_with_ai(uuid, timestamptz) FROM PUBLIC;

CREATE FUNCTION app.save_daily_card_ai(actor uuid, d date, p_title text, p_message text, p_motto text)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    UPDATE daily_card_draw
    SET ai_title = COALESCE(ai_title, p_title),
        ai_message = COALESCE(ai_message, p_message),
        ai_motto = COALESCE(ai_motto, p_motto)
    WHERE account_id = actor AND day = d;
$$;
REVOKE ALL ON FUNCTION app.save_daily_card_ai(uuid, date, text, text, text) FROM PUBLIC;

CREATE TABLE app.daily_intention_draw(
    actor_key text NOT NULL,
    day date NOT NULL,
    draw_count integer NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(actor_key, day)
);

CREATE FUNCTION app.consume_daily_intention_quota(p_actor_key text, at_time timestamptz, p_limit integer DEFAULT 5)
RETURNS TABLE(allowed boolean, used_count integer, remaining integer, day date, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE
    today date = (at_time AT TIME ZONE 'Europe/Istanbul')::date;
    exp timestamptz = ((today + 1)::timestamp AT TIME ZONE 'Europe/Istanbul');
    cnt integer;
BEGIN
    INSERT INTO daily_intention_draw(actor_key, day, draw_count, updated_at)
    VALUES (p_actor_key, today, 0, now())
    ON CONFLICT (actor_key, day) DO NOTHING;

    UPDATE daily_intention_draw
    SET draw_count = draw_count + 1,
        updated_at = now()
    WHERE actor_key = p_actor_key
      AND day = today
      AND draw_count < p_limit
    RETURNING draw_count INTO cnt;

    IF FOUND THEN
        RETURN QUERY SELECT true, cnt, GREATEST(0, p_limit - cnt), today, exp;
    ELSE
        SELECT d.draw_count INTO cnt FROM daily_intention_draw d WHERE d.actor_key = p_actor_key AND d.day = today;
        RETURN QUERY SELECT false, COALESCE(cnt, p_limit), 0, today, exp;
    END IF;
END $$;
REVOKE ALL ON FUNCTION app.consume_daily_intention_quota(text, timestamptz, integer) FROM PUBLIC;

CREATE TABLE app.daily_ai_request(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind text NOT NULL,
    param text NOT NULL DEFAULT '',
    locale text NOT NULL DEFAULT 'tr',
    status text NOT NULL DEFAULT 'pending',
    title text,
    message text,
    motto text,
    created_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz
);

CREATE FUNCTION app.enqueue_daily_ai(p_kind text, p_param text, p_locale text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE req_id uuid;
BEGIN
    DELETE FROM daily_ai_request WHERE created_at < now() - interval '10 minutes';
    INSERT INTO daily_ai_request(kind, param, locale)
    VALUES (p_kind, COALESCE(p_param, ''), COALESCE(p_locale, 'tr'))
    RETURNING id INTO req_id;
    PERFORM pg_notify('daily_ai_req', req_id::text);
    RETURN req_id;
END $$;
REVOKE ALL ON FUNCTION app.enqueue_daily_ai(text, text, text) FROM PUBLIC;

CREATE FUNCTION app.poll_daily_ai(p_id uuid)
RETURNS TABLE(status text, title text, message text, motto text)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT r.status, r.title, r.message, r.motto
    FROM daily_ai_request r
    WHERE r.id = p_id;
$$;
REVOKE ALL ON FUNCTION app.poll_daily_ai(uuid) FROM PUBLIC;

CREATE FUNCTION app.claim_daily_ai()
RETURNS TABLE(id uuid, kind text, param text, locale text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE chosen uuid;
BEGIN
    SELECT r.id INTO chosen
    FROM daily_ai_request r
    WHERE r.status = 'pending'
      AND r.created_at > now() - interval '30 seconds'
    ORDER BY r.created_at
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF chosen IS NULL THEN
        RETURN;
    END IF;

    UPDATE daily_ai_request SET status = 'processing' WHERE daily_ai_request.id = chosen;

    RETURN QUERY
    SELECT r.id, r.kind, r.param, r.locale
    FROM daily_ai_request r
    WHERE r.id = chosen;
END $$;
REVOKE ALL ON FUNCTION app.claim_daily_ai() FROM PUBLIC;

CREATE FUNCTION app.complete_daily_ai(p_id uuid, p_status text, p_title text, p_message text, p_motto text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
    UPDATE daily_ai_request
    SET status = p_status,
        title = p_title,
        message = p_message,
        motto = p_motto,
        completed_at = now()
    WHERE id = p_id;
    PERFORM pg_notify('daily_ai_res', p_id::text);
END $$;
REVOKE ALL ON FUNCTION app.complete_daily_ai(uuid, text, text, text, text) FROM PUBLIC;
