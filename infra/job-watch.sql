-- Output contains only operational labels. All dates use the product's calendar.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '8s';
SET LOCAL TIME ZONE 'Europe/Istanbul';
SELECT 'Takvim yorumu' WHERE EXISTS (
    SELECT FROM app.astrology_calendar_day d JOIN app.astrology_calendar_week w ON w.id=d.week_id
    WHERE d.day <= CURRENT_DATE AND (d.status='failed' OR
        (d.status IN ('pending','processing') AND greatest(d.day::timestamptz,w.created_at) < now()-interval '15 minutes')))
UNION ALL SELECT 'Takvim bildirimi' WHERE EXISTS (
    SELECT FROM app.astrology_calendar_notification n
    JOIN app.astrology_calendar_day d ON d.week_id=n.week_id AND d.day=n.day
    WHERE n.delivered_at IS NULL AND d.read_at IS NULL
    AND n.day >= CURRENT_DATE - 1 AND (n.attempts >= 3 OR n.due_at < now()-interval '10 minutes'))
UNION ALL SELECT 'Fal üretimi' WHERE EXISTS (
    SELECT FROM app.job WHERE task='generate' AND (
        (state='queued' AND next_at < now()-interval '10 minutes') OR
        (state='leased' AND lease_until < now()-interval '5 minutes') OR
        (state='dead' AND next_at > now()-interval '30 minutes')))
UNION ALL SELECT 'Fal bildirimi' WHERE EXISTS (
    SELECT FROM app.outbox WHERE delivered_at IS NULL AND (attempts >= 3 OR due_at < now()-interval '10 minutes'))
UNION ALL SELECT 'Günlük AI isteği' WHERE EXISTS (
    SELECT FROM app.daily_ai_request WHERE created_at > now()-interval '15 minutes' AND
        (status='failed' OR (status IN ('pending','processing') AND created_at < now()-interval '2 minutes')))
UNION ALL SELECT 'Günlük burçlar eksik' WHERE localtime >= time '00:45'
    AND EXISTS (SELECT FROM app.missing_daily_horoscopes(CURRENT_DATE));
COMMIT;
