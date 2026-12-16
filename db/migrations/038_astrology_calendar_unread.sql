CREATE OR REPLACE FUNCTION app.astrology_calendar_unread_count(p_actor uuid)
RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT COUNT(*)::integer
    FROM astrology_calendar_week w
    JOIN astrology_calendar_day d ON d.week_id = w.id
    WHERE w.account_id = p_actor
      AND w.start_day <= (now() AT TIME ZONE 'Europe/Istanbul')::date
      AND w.end_day >= (now() AT TIME ZONE 'Europe/Istanbul')::date
      AND d.day = (now() AT TIME ZONE 'Europe/Istanbul')::date
      AND d.status = 'ready'
      AND d.read_at IS NULL;
$$;
REVOKE ALL ON FUNCTION app.astrology_calendar_unread_count(uuid) FROM PUBLIC;
