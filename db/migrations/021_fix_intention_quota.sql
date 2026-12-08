DROP FUNCTION IF EXISTS app.consume_daily_intention_quota(text, timestamptz, integer);

CREATE FUNCTION app.consume_daily_intention_quota(p_actor_key text, at_time timestamptz, p_limit integer DEFAULT 5)
RETURNS TABLE(allowed boolean, used_count integer, remaining integer, draw_day date, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
#variable_conflict use_column
DECLARE
    today date = (at_time AT TIME ZONE 'Europe/Istanbul')::date;
    exp timestamptz = ((today + 1)::timestamp AT TIME ZONE 'Europe/Istanbul');
    cnt integer;
BEGIN
    INSERT INTO daily_intention_draw(actor_key, day, draw_count, updated_at)
    VALUES (p_actor_key, today, 0, now())
    ON CONFLICT (actor_key, day) DO NOTHING;

    UPDATE daily_intention_draw AS d
    SET draw_count = d.draw_count + 1,
        updated_at = now()
    WHERE d.actor_key = p_actor_key
      AND d.day = today
      AND d.draw_count < p_limit
    RETURNING d.draw_count INTO cnt;

    IF FOUND THEN
        RETURN QUERY SELECT true, cnt, GREATEST(0, p_limit - cnt), today, exp;
    ELSE
        SELECT d.draw_count INTO cnt FROM daily_intention_draw d WHERE d.actor_key = p_actor_key AND d.day = today;
        RETURN QUERY SELECT false, COALESCE(cnt, p_limit), 0, today, exp;
    END IF;
END $$;
REVOKE ALL ON FUNCTION app.consume_daily_intention_quota(text, timestamptz, integer) FROM PUBLIC;
