ALTER TABLE app.astrology_calendar_day ADD COLUMN read_at timestamptz;

CREATE FUNCTION app.mark_astrology_calendar_read(p_actor uuid, p_week uuid, p_day date)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
    UPDATE astrology_calendar_day d SET read_at=COALESCE(d.read_at, now())
    FROM astrology_calendar_week w
    WHERE w.id=d.week_id AND w.account_id=p_actor AND d.week_id=p_week
      AND d.day=p_day AND d.status='ready' AND d.day <= (now() AT TIME ZONE 'Europe/Istanbul')::date;
    RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION app.claim_astrology_calendar_notifications(p_limit integer)
RETURNS TABLE(week_id uuid, day date, owner_id uuid)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    WITH picked AS (
        SELECT n.week_id, n.day FROM astrology_calendar_notification n
        JOIN astrology_calendar_day d ON d.week_id=n.week_id AND d.day=n.day
        WHERE n.delivered_at IS NULL AND n.due_at <= now() AND d.read_at IS NULL
          AND n.day = (now() AT TIME ZONE 'Europe/Istanbul')::date
        ORDER BY n.due_at LIMIT LEAST(GREATEST(p_limit,1),50) FOR UPDATE OF n SKIP LOCKED
    ), claimed AS (
        UPDATE astrology_calendar_notification n SET due_at=now()+interval '10 minutes', attempts=n.attempts+1
        FROM picked p WHERE n.week_id=p.week_id AND n.day=p.day
        RETURNING n.week_id,n.day
    )
    SELECT c.week_id,c.day,w.account_id FROM claimed c JOIN astrology_calendar_week w ON w.id=c.week_id;
$$;
REVOKE ALL ON FUNCTION app.mark_astrology_calendar_read(uuid,uuid,date) FROM PUBLIC;

CREATE FUNCTION app.astrology_calendar_notification_unread(p_week uuid, p_day date)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT EXISTS(SELECT FROM astrology_calendar_day d
        WHERE d.week_id=p_week AND d.day=p_day AND d.status='ready' AND d.read_at IS NULL);
$$;
REVOKE ALL ON FUNCTION app.astrology_calendar_notification_unread(uuid,date) FROM PUBLIC;
