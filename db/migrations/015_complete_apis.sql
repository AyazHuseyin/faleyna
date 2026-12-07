CREATE FUNCTION app.deck_cards(p_deck text)
RETURNS TABLE(code text, asset_key text)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 SELECT c.code, c.asset_key
 FROM card c
 WHERE c.deck = p_deck
 ORDER BY
   CASE WHEN split_part(c.code, '-', 1) ~ '^[0-9]+$' THEN split_part(c.code, '-', 1)::integer ELSE 999 END,
   c.code
$$;

CREATE FUNCTION app.quota_status(actor uuid, k text)
RETURNS TABLE(kind text, daily_free_slots integer, used_today integer, remaining_today integer, resets_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 WITH tz AS (
   SELECT (now() AT TIME ZONE 'Europe/Istanbul')::date AS today
 ), offer_slots AS (
   SELECT coalesce(max(o.daily_free_slots), 0)::integer AS slots
   FROM offering o
   JOIN kind t ON t.code = o.kind
   WHERE o.kind = k AND t.enabled AND o.enabled
 ), used AS (
   SELECT count(*)::integer AS cnt
   FROM wallet w
   JOIN free_use f ON f.wallet_id = w.id
   JOIN tz ON true
   WHERE w.owner_id = actor AND f.quota = k AND f.day = tz.today
 )
 SELECT
   k,
   CASE WHEN k = 'coffee' THEN (SELECT slots FROM offer_slots) ELSE 0 END,
   (SELECT cnt FROM used),
   CASE WHEN k = 'coffee' THEN greatest(0, (SELECT slots FROM offer_slots) - (SELECT cnt FROM used)) ELSE 0 END,
   ((tz.today + 1)::timestamp AT TIME ZONE 'Europe/Istanbul')
 FROM tz
$$;

CREATE FUNCTION app.unread_count(actor uuid)
RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 SELECT count(*)::integer
 FROM reading r
 JOIN result x ON x.reading_id = r.id
 WHERE r.owner_id = actor
   AND r.state = 'complete'
   AND r.ready_at <= now()
   AND r.read_at IS NULL
$$;

CREATE FUNCTION app.notifications_list(actor uuid, max_rows integer)
RETURNS TABLE(reading_id uuid, kind text, advisor text, state text, title text, ready_at timestamptz, read_at timestamptz, created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 SELECT
   r.id,
   r.kind,
   r.advisor,
   CASE WHEN r.state = 'complete' AND r.ready_at > now() THEN 'processing' ELSE r.state END,
   CASE WHEN r.state = 'complete' AND r.ready_at <= now() THEN x.body->>'title' ELSE NULL END,
   r.ready_at,
   r.read_at,
   r.created_at
 FROM reading r
 LEFT JOIN result x ON x.reading_id = r.id
 WHERE r.owner_id = actor
   AND r.state IN ('queued', 'processing', 'complete', 'failed', 'cancelled')
 ORDER BY r.ready_at DESC, r.created_at DESC
 LIMIT greatest(1, least(50, coalesce(max_rows, 20)))
$$;

CREATE FUNCTION app.remove_device(actor uuid, dev_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 DELETE FROM device WHERE id = dev_id AND account_id = actor;
 RETURN FOUND;
END $$;

CREATE FUNCTION app.account_push_tokens(actor uuid)
RETURNS TABLE(platform text, push_token text)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 SELECT d.platform, d.push_token
 FROM device d
 WHERE d.account_id = actor AND nullif(trim(coalesce(d.push_token, '')), '') IS NOT NULL
$$;

CREATE FUNCTION app.reading_extras(actor uuid, rid uuid)
RETURNS TABLE(kind text, advisor text, created_at timestamptz, cards text[], chart jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 SELECT
   r.kind,
   r.advisor,
   r.created_at,
   ARRAY(SELECT c.card FROM card_choice c WHERE c.reading_id = r.id ORDER BY c.position),
   f.facts
 FROM reading r
 LEFT JOIN chart_facts f ON f.reading_id = r.id
 WHERE r.id = rid AND r.owner_id = actor
$$;

REVOKE ALL ON FUNCTION
    app.deck_cards(text),
    app.quota_status(uuid,text),
    app.unread_count(uuid),
    app.notifications_list(uuid,integer),
    app.remove_device(uuid,uuid),
    app.account_push_tokens(uuid),
    app.reading_extras(uuid,uuid)
FROM PUBLIC;
