CREATE TABLE app.astrology_calendar_week (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL REFERENCES app.account(id) ON DELETE CASCADE,
    request_id uuid NOT NULL,
    start_day date NOT NULL,
    end_day date NOT NULL,
    birth_chart jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (account_id, request_id),
    CHECK (end_day = start_day + 6)
);

CREATE TABLE app.astrology_calendar_day (
    week_id uuid NOT NULL REFERENCES app.astrology_calendar_week(id) ON DELETE CASCADE,
    day date NOT NULL,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
    facts jsonb,
    title text,
    message text,
    attempts integer NOT NULL DEFAULT 0,
    claimed_at timestamptz,
    completed_at timestamptz,
    PRIMARY KEY (week_id, day)
);

CREATE FUNCTION app.purchase_astrology_week(p_actor uuid, p_request uuid, p_birth_chart jsonb)
RETURNS TABLE(status text, week_id uuid, available bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE
    wallet_id uuid;
    balance bigint;
    existing app.astrology_calendar_week%ROWTYPE;
    today date := (now() AT TIME ZONE 'Europe/Istanbul')::date;
    new_week uuid;
BEGIN
    IF p_actor IS NULL OR p_request IS NULL OR p_birth_chart IS NULL OR jsonb_typeof(p_birth_chart) <> 'object' THEN
        RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002';
    END IF;
    SELECT w.id, w.available INTO wallet_id, balance
    FROM wallet w WHERE w.owner_id = p_actor FOR UPDATE;
    IF wallet_id IS NULL THEN RETURN QUERY SELECT 'unauthorized'::text, NULL::uuid, NULL::bigint; RETURN; END IF;

    SELECT * INTO existing FROM astrology_calendar_week
    WHERE account_id=p_actor AND request_id=p_request;
    IF FOUND THEN
        IF existing.birth_chart IS DISTINCT FROM p_birth_chart THEN
            RAISE EXCEPTION 'request_conflict' USING ERRCODE='P1001';
        END IF;
        RETURN QUERY SELECT 'ok'::text, existing.id, balance;
        RETURN;
    END IF;

    SELECT * INTO existing FROM astrology_calendar_week
    WHERE account_id=p_actor AND start_day <= today AND end_day >= today
    ORDER BY start_day DESC LIMIT 1;
    IF FOUND THEN RETURN QUERY SELECT 'active'::text, existing.id, balance; RETURN; END IF;
    IF balance < 100 THEN RETURN QUERY SELECT 'insufficient'::text, NULL::uuid, balance; RETURN; END IF;

    INSERT INTO astrology_calendar_week(account_id, request_id, start_day, end_day, birth_chart)
    VALUES (p_actor, p_request, today, today + 6, p_birth_chart) RETURNING id INTO new_week;
    PERFORM post_entry(wallet_id, p_request, -100, 0, 'astrology_calendar_week');
    INSERT INTO astrology_calendar_day(week_id, day)
    SELECT new_week, today + days FROM generate_series(0, 6) AS days;
    RETURN QUERY SELECT 'ok'::text, new_week, balance - 100;
END $$;

CREATE FUNCTION app.astrology_calendar_weeks(p_actor uuid)
RETURNS TABLE(id uuid, start_day date, end_day date, created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT w.id, w.start_day, w.end_day, w.created_at
    FROM astrology_calendar_week w WHERE w.account_id=p_actor
    ORDER BY w.start_day DESC, w.created_at DESC;
$$;

CREATE FUNCTION app.astrology_calendar_days(p_actor uuid, p_week uuid)
RETURNS TABLE(day date, status text, title text, message text)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT d.day, d.status, d.title, d.message
    FROM astrology_calendar_day d JOIN astrology_calendar_week w ON w.id=d.week_id
    WHERE w.account_id=p_actor AND w.id=p_week AND d.day <= (now() AT TIME ZONE 'Europe/Istanbul')::date
    ORDER BY d.day;
$$;

REVOKE ALL ON FUNCTION app.purchase_astrology_week(uuid,uuid,jsonb),
    app.astrology_calendar_weeks(uuid), app.astrology_calendar_days(uuid,uuid) FROM PUBLIC;

CREATE FUNCTION app.claim_astrology_calendar_day()
RETURNS TABLE(week_id uuid, day date, birth_chart jsonb, attempt integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE target_week uuid; target_day date;
BEGIN
    SELECT d.week_id, d.day INTO target_week, target_day
    FROM astrology_calendar_day d
    WHERE d.day <= (now() AT TIME ZONE 'Europe/Istanbul')::date
      AND (d.status = 'pending' OR (d.status = 'processing' AND d.claimed_at < now() - interval '5 minutes'))
    ORDER BY d.day, d.week_id
    LIMIT 1 FOR UPDATE SKIP LOCKED;
    IF target_week IS NULL THEN RETURN; END IF;
    UPDATE astrology_calendar_day d SET status='processing', claimed_at=now(), attempts=d.attempts+1
    WHERE d.week_id=target_week AND d.day=target_day;
    RETURN QUERY SELECT d.week_id, d.day, w.birth_chart, d.attempts
    FROM astrology_calendar_day d JOIN astrology_calendar_week w ON w.id=d.week_id
    WHERE d.week_id=target_week AND d.day=target_day;
END $$;

CREATE FUNCTION app.finish_astrology_calendar_day(p_week uuid, p_day date, p_attempt integer, p_facts jsonb, p_title text, p_message text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
    UPDATE astrology_calendar_day SET
        status=CASE WHEN nullif(trim(p_message),'') IS NULL THEN 'failed' ELSE 'ready' END,
        facts=CASE WHEN nullif(trim(p_message),'') IS NULL THEN NULL ELSE p_facts END,
        title=CASE WHEN nullif(trim(p_message),'') IS NULL THEN NULL ELSE p_title END,
        message=nullif(trim(p_message),''),
        completed_at=now()
    WHERE week_id=p_week AND day=p_day AND status='processing' AND attempts=p_attempt;
    RETURN FOUND;
END $$;

CREATE FUNCTION app.retry_astrology_calendar_day(p_actor uuid, p_week uuid, p_day date)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
    UPDATE astrology_calendar_day d SET status='pending'
    FROM astrology_calendar_week w
    WHERE w.id=d.week_id AND w.account_id=p_actor AND w.id=p_week AND d.day=p_day
      AND d.status='failed' AND d.day <= (now() AT TIME ZONE 'Europe/Istanbul')::date;
    RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION app.claim_astrology_calendar_day(),
    app.finish_astrology_calendar_day(uuid,date,integer,jsonb,text,text),
    app.retry_astrology_calendar_day(uuid,uuid,date) FROM PUBLIC;
