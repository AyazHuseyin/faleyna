CREATE FUNCTION app.generation_job_context(job_key uuid, token uuid)
RETURNS TABLE(kind text, advisor text, quote_amount bigint, version integer, template text, note text, cards text[], chart jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 SELECT
   r.kind,
   r.advisor,
   coalesce(q.amount, 0)::bigint,
   p.version,
   p.template,
   i.note,
   ARRAY(SELECT c.card FROM card_choice c WHERE c.reading_id = r.id ORDER BY c.position),
   f.facts
 FROM job j
 JOIN reading r ON r.id = j.reading_id
 LEFT JOIN reservation res ON res.reading_id = r.id
 LEFT JOIN quote q ON q.id = res.quote_id
 LEFT JOIN reading_input i ON i.reading_id = r.id
 LEFT JOIN chart_facts f ON f.reading_id = r.id
 JOIN LATERAL (
   SELECT v.version, v.template
   FROM prompt v
   WHERE v.kind = r.kind
   ORDER BY v.version DESC
   LIMIT 1
 ) p ON true
 WHERE j.id = job_key
   AND j.state = 'leased'
   AND j.lease_token = token
   AND j.lease_until > now()
$$;

REVOKE ALL ON FUNCTION app.generation_job_context(uuid,uuid) FROM PUBLIC;
