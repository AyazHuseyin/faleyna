BEGIN;
DO $$
DECLARE actor uuid; result record; test_week uuid; operation uuid := gen_random_uuid();
BEGIN
  INSERT INTO app.account(email) VALUES ('calendar-test@example.invalid') RETURNING app.account.id INTO actor;
  INSERT INTO app.wallet(owner_id, available) VALUES (actor, 150);
  SELECT * INTO result FROM app.purchase_astrology_week(actor, operation, '{"date":"1992-01-01"}');
  IF result.status <> 'ok' OR result.available <> 50 THEN RAISE EXCEPTION 'purchase failed'; END IF;
  test_week := result.week_id;
  SELECT * INTO result FROM app.purchase_astrology_week(actor, operation, '{"date":"1992-01-01"}');
  IF result.week_id <> test_week OR result.available <> 50 THEN RAISE EXCEPTION 'retry charged again'; END IF;
  SELECT * INTO result FROM app.purchase_astrology_week(actor, gen_random_uuid(), '{"date":"1992-01-01"}');
  IF result.status <> 'active' OR result.week_id <> test_week THEN RAISE EXCEPTION 'duplicate active week'; END IF;
  IF (SELECT count(*) FROM app.astrology_calendar_day WHERE week_id=test_week) <> 7 THEN RAISE EXCEPTION 'seven days missing'; END IF;
  IF (SELECT count(*) FROM app.astrology_calendar_days(actor,test_week)) <> 1 THEN RAISE EXCEPTION 'future day exposed'; END IF;
  SELECT * INTO result FROM app.claim_astrology_calendar_day();
  IF result.week_id <> test_week OR result.attempt <> 1 THEN RAISE EXCEPTION 'job claim failed'; END IF;
  IF app.finish_astrology_calendar_day(test_week, result.day, 2, NULL, 'stale', 'wrong') THEN RAISE EXCEPTION 'stale lease accepted'; END IF;
  IF NOT app.finish_astrology_calendar_day(test_week, result.day, 1, NULL, NULL, NULL) THEN RAISE EXCEPTION 'failure settlement failed'; END IF;
  IF NOT app.retry_astrology_calendar_day(actor, test_week, result.day) THEN RAISE EXCEPTION 'retry failed'; END IF;
  SELECT * INTO result FROM app.claim_astrology_calendar_day();
  IF result.attempt <> 2 THEN RAISE EXCEPTION 'retry claim failed'; END IF;
  IF NOT app.finish_astrology_calendar_day(test_week, result.day, 2, '{"test":true}', 'title', 'message') THEN RAISE EXCEPTION 'completion failed'; END IF;
  IF (SELECT message FROM app.astrology_calendar_days(actor,test_week)) <> 'message' THEN RAISE EXCEPTION 'history missing'; END IF;
  IF (SELECT count(*) FROM app.astrology_calendar_notification WHERE week_id=test_week) <> 1 THEN RAISE EXCEPTION 'notification missing'; END IF;
  IF (SELECT due_at FROM app.astrology_calendar_notification WHERE week_id=test_week) < (result.day + time '12:00') AT TIME ZONE 'Europe/Istanbul' THEN RAISE EXCEPTION 'notification too early'; END IF;
  UPDATE app.astrology_calendar_notification SET due_at=now()-interval '1 minute' WHERE week_id=test_week;
  IF app.mark_astrology_calendar_read(gen_random_uuid(),test_week,result.day) THEN RAISE EXCEPTION 'unauthorized read'; END IF;
  IF NOT app.mark_astrology_calendar_read(actor,test_week,result.day) THEN RAISE EXCEPTION 'mark read failed'; END IF;
  IF NOT app.mark_astrology_calendar_read(actor,test_week,result.day) THEN RAISE EXCEPTION 'repeated read failed'; END IF;
  IF EXISTS(SELECT FROM app.claim_astrology_calendar_notifications(50) n WHERE n.week_id=test_week) THEN RAISE EXCEPTION 'read notification claimed'; END IF;
  DELETE FROM app.account WHERE app.account.id=actor;
  IF EXISTS(SELECT FROM app.astrology_calendar_week WHERE app.astrology_calendar_week.id=test_week) THEN RAISE EXCEPTION 'account cascade failed'; END IF;
END $$;
ROLLBACK;

