CREATE TABLE app.astrology_calendar_notification (
    week_id uuid NOT NULL,
    day date NOT NULL,
    due_at timestamptz NOT NULL,
    delivered_at timestamptz,
    attempts integer NOT NULL DEFAULT 0,
    PRIMARY KEY (week_id, day),
    FOREIGN KEY (week_id, day) REFERENCES app.astrology_calendar_day(week_id, day) ON DELETE CASCADE
);

CREATE FUNCTION app.queue_astrology_calendar_notification()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
    IF NEW.status = 'ready' AND OLD.status IS DISTINCT FROM 'ready'
       AND NEW.day = (now() AT TIME ZONE 'Europe/Istanbul')::date THEN
        INSERT INTO astrology_calendar_notification(week_id,day,due_at)
        VALUES (NEW.week_id, NEW.day, GREATEST(now(), (NEW.day + time '12:00') AT TIME ZONE 'Europe/Istanbul'))
        ON CONFLICT DO NOTHING;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER astrology_calendar_notification_ready
AFTER UPDATE OF status ON app.astrology_calendar_day
FOR EACH ROW EXECUTE FUNCTION app.queue_astrology_calendar_notification();

CREATE FUNCTION app.claim_astrology_calendar_notifications(p_limit integer)
RETURNS TABLE(week_id uuid, day date, owner_id uuid)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    WITH picked AS (
        SELECT n.week_id, n.day FROM astrology_calendar_notification n
        WHERE n.delivered_at IS NULL AND n.due_at <= now()
          AND n.day = (now() AT TIME ZONE 'Europe/Istanbul')::date
        ORDER BY n.due_at LIMIT LEAST(GREATEST(p_limit,1),50) FOR UPDATE SKIP LOCKED
    ), claimed AS (
        UPDATE astrology_calendar_notification n SET due_at=now()+interval '10 minutes', attempts=n.attempts+1
        FROM picked p WHERE n.week_id=p.week_id AND n.day=p.day
        RETURNING n.week_id,n.day
    )
    SELECT c.week_id,c.day,w.account_id FROM claimed c JOIN astrology_calendar_week w ON w.id=c.week_id;
$$;

CREATE FUNCTION app.finish_astrology_calendar_notification(p_week uuid,p_day date,p_delivered boolean)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    UPDATE astrology_calendar_notification SET delivered_at=CASE WHEN p_delivered THEN now() ELSE NULL END,
        due_at=CASE WHEN p_delivered THEN due_at ELSE now()+interval '10 minutes' END
    WHERE week_id=p_week AND day=p_day AND delivered_at IS NULL;
$$;

REVOKE ALL ON FUNCTION app.claim_astrology_calendar_notifications(integer),
    app.finish_astrology_calendar_notification(uuid,date,boolean) FROM PUBLIC;
