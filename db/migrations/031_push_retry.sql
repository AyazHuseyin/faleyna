-- Claiming an event is a lease, not proof of delivery. A crashed dispatcher can retry.
CREATE OR REPLACE FUNCTION app.claim_due_outbox(p_limit integer)
RETURNS TABLE(id uuid, owner_id uuid, reading_id uuid, event text, channel text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 RETURN QUERY
 WITH picked AS (
   SELECT o.id FROM outbox o WHERE o.delivered_at IS NULL AND o.due_at <= now()
   ORDER BY o.due_at,o.id LIMIT greatest(1,least(100,coalesce(p_limit,25)))
   FOR UPDATE SKIP LOCKED
 ), leased AS (
   UPDATE outbox o SET due_at=now()+interval '10 minutes', attempts=o.attempts+1
   FROM picked WHERE o.id=picked.id RETURNING o.id,o.reading_id,o.event,o.channel
 )
 SELECT l.id,r.owner_id,l.reading_id,l.event,l.channel FROM leased l
 LEFT JOIN reading r ON r.id=l.reading_id;
END $$;

CREATE FUNCTION app.finish_outbox(p_id uuid, p_delivered boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 UPDATE outbox SET delivered_at=CASE WHEN p_delivered THEN now() ELSE NULL END,
   due_at=CASE WHEN p_delivered THEN due_at ELSE now()+make_interval(secs => least(3600, 15 * (1 << least(attempts,7)))) END
 WHERE id=p_id AND delivered_at IS NULL;
END $$;

CREATE FUNCTION app.clear_invalid_push_token(p_owner uuid, p_token text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 UPDATE device SET push_token=NULL WHERE account_id=p_owner AND push_token=p_token;
$$;
REVOKE ALL ON FUNCTION app.finish_outbox(uuid,boolean),app.clear_invalid_push_token(uuid,text) FROM PUBLIC;
