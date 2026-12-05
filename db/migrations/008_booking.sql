ALTER TABLE app.quote ADD COLUMN quota_day date;
CREATE TABLE app.booking_key(wallet_id uuid REFERENCES app.wallet, request_key uuid, quote_id uuid NOT NULL UNIQUE REFERENCES app.quote, input_hash bytea, PRIMARY KEY(wallet_id,request_key));
CREATE TABLE app.quota_hold(quote_id uuid PRIMARY KEY REFERENCES app.quote, wallet_id uuid NOT NULL, quota text NOT NULL, day date NOT NULL, slot integer NOT NULL, FOREIGN KEY(wallet_id,quota,day,slot) REFERENCES app.free_use);

CREATE FUNCTION app.make_quote(actor uuid,k text,a text) RETURNS app.quote
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE w uuid; offer app.offering; q app.quote; today date=(now() AT TIME ZONE 'Europe/Istanbul')::date;
BEGIN
 SELECT id INTO STRICT w FROM wallet WHERE owner_id=actor;
 SELECT o.* INTO STRICT offer FROM offering o JOIN kind t ON t.code=o.kind WHERE t.enabled AND o.enabled AND o.kind=k AND o.advisor=a;
 INSERT INTO quote(id,wallet_id,kind,advisor,amount,expires_at,quota_day)
 SELECT gen_random_uuid(),w,k,a,CASE WHEN free THEN 0 ELSE offer.amethyst END,now()+interval '5 minutes',CASE WHEN free THEN today END
 FROM (SELECT k='coffee' AND (SELECT count(*) FROM free_use WHERE wallet_id=w AND quota=k AND day=today)<offer.daily_free_slots AS free) s
 RETURNING * INTO q;
 RETURN q;
END $$;

CREATE FUNCTION app.book_quote(actor uuid,quote_key uuid,request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE q app.quote; offer app.offering; booked uuid; rid uuid; free_slot integer;
BEGIN
 SELECT x.* INTO STRICT q FROM quote x JOIN wallet w ON w.id=x.wallet_id WHERE x.id=quote_key AND w.owner_id=actor FOR UPDATE OF w;
 SELECT quote_id INTO booked FROM booking_key WHERE wallet_id=q.wallet_id AND request_key=request;
 IF FOUND AND booked<>quote_key THEN RAISE EXCEPTION 'request_conflict' USING ERRCODE='P1001'; END IF;
 SELECT reading_id INTO rid FROM reservation WHERE quote_id=quote_key;
 IF FOUND THEN RETURN rid; END IF;
 SELECT o.* INTO offer FROM offering o JOIN kind t ON t.code=o.kind WHERE t.enabled AND o.enabled AND o.kind=q.kind AND o.advisor=q.advisor FOR SHARE OF o,t;
 IF NOT FOUND OR q.expires_at<=now() THEN RAISE EXCEPTION 'quote_expired' USING ERRCODE='P1001'; END IF;
 IF q.quota_day IS NOT NULL THEN
   SELECT i INTO free_slot FROM generate_series(1,offer.daily_free_slots) i
   WHERE NOT EXISTS(SELECT FROM free_use WHERE wallet_id=q.wallet_id AND quota=q.kind AND day=q.quota_day AND slot=i) LIMIT 1;
   IF free_slot IS NULL OR q.quota_day<>(now() AT TIME ZONE 'Europe/Istanbul')::date THEN RAISE EXCEPTION 'quota_changed' USING ERRCODE='P1001'; END IF;
   INSERT INTO free_use VALUES(q.wallet_id,q.kind,q.quota_day,free_slot);
   INSERT INTO quota_hold VALUES(q.id,q.wallet_id,q.kind,q.quota_day,free_slot);
 ELSIF q.amount<>offer.amethyst THEN RAISE EXCEPTION 'price_changed' USING ERRCODE='P1001';
 ELSIF q.amount>0 THEN
   IF (SELECT available FROM wallet WHERE id=q.wallet_id)<q.amount THEN RAISE EXCEPTION 'insufficient_balance' USING ERRCODE='P1001'; END IF;
   PERFORM post_entry(q.wallet_id,q.id,-q.amount,q.amount,'hold');
 END IF;
 INSERT INTO reading(owner_id,kind,advisor,request_key,ready_at) VALUES(actor,q.kind,q.advisor,request,now()+interval '5 minutes') RETURNING id INTO rid;
 INSERT INTO reservation VALUES(q.id,rid,'held');
 INSERT INTO booking_key(wallet_id,request_key,quote_id) VALUES(q.wallet_id,request,q.id);
 INSERT INTO job(reading_id,task,state) VALUES(rid,'generate','queued');
 RETURN rid;
END $$;

-- The result, wallet and notification commit together. A retry after settlement is a no-op.
CREATE FUNCTION app.settle_reading(rid uuid, outcome text, content jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE r app.reservation; q app.quote; h app.quota_hold;
BEGIN
 IF outcome NOT IN ('complete','failed','cancelled') OR outcome IS NULL THEN RAISE EXCEPTION 'invalid outcome'; END IF;
 SELECT * INTO STRICT r FROM reservation WHERE reading_id=rid FOR UPDATE;
 IF r.state<>'held' THEN RETURN; END IF;
 SELECT * INTO STRICT q FROM quote WHERE id=r.quote_id;
 IF outcome='complete' THEN
   INSERT INTO result VALUES(rid,content);
   UPDATE reading SET state='processing' WHERE id=rid AND state='queued';
   IF q.amount>0 THEN PERFORM post_entry(q.wallet_id,gen_random_uuid(),0,-q.amount,'capture'); END IF;
 ELSE
   IF q.amount>0 THEN PERFORM post_entry(q.wallet_id,gen_random_uuid(),q.amount,-q.amount,'release'); END IF;
   DELETE FROM quota_hold WHERE quote_id=q.id RETURNING * INTO h;
   IF FOUND THEN DELETE FROM free_use WHERE wallet_id=h.wallet_id AND quota=h.quota AND day=h.day AND slot=h.slot; END IF;
 END IF;
 UPDATE reading SET state=outcome WHERE id=rid;
 UPDATE reservation SET state=CASE WHEN outcome='complete' THEN 'captured' ELSE 'released' END WHERE quote_id=q.id;
 UPDATE job SET state=CASE WHEN outcome='complete' THEN 'done' ELSE 'dead' END,lease_token=NULL,lease_until=NULL
 WHERE reading_id=rid AND task='generate' AND state IN ('leased','queued');
 INSERT INTO outbox(reading_id,event,channel,due_at) SELECT rid,outcome,'push',CASE WHEN outcome='complete' THEN ready_at ELSE now() END FROM reading WHERE id=rid;
END $$;
CREATE FUNCTION app.cancel_reading(actor uuid,rid uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM reading WHERE id=rid AND owner_id=actor) THEN RETURN false; END IF;
 PERFORM FROM reservation WHERE reading_id=rid FOR UPDATE;
 IF NOT FOUND OR (SELECT state FROM reading WHERE id=rid) NOT IN ('queued','processing','cancelled') THEN
    RAISE EXCEPTION 'cannot_cancel' USING ERRCODE='P1001';
 END IF;
 PERFORM settle_reading(rid,'cancelled',NULL);
 RETURN true;
END $$;
CREATE FUNCTION app.job_exhausted() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 IF EXISTS(SELECT FROM reservation WHERE reading_id=NEW.reading_id AND state='held') THEN
   PERFORM settle_reading(NEW.reading_id,'failed',NULL);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER exhausted AFTER UPDATE OF state ON app.job FOR EACH ROW WHEN(NEW.task='generate' AND NEW.state='dead' AND OLD.state<>'dead') EXECUTE FUNCTION app.job_exhausted();
REVOKE ALL ON FUNCTION app.make_quote(uuid,text,text),app.book_quote(uuid,uuid,uuid),app.settle_reading(uuid,text,jsonb),app.cancel_reading(uuid,uuid),app.job_exhausted() FROM PUBLIC;

CREATE TABLE app.reading_input(reading_id uuid PRIMARY KEY REFERENCES app.reading ON DELETE CASCADE, note text NOT NULL CHECK(length(note)<=4000));
CREATE FUNCTION app.confirm_input(actor uuid, quote_key uuid, request uuid, note text, cards text[]) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE k text; rid uuid; existing uuid; fingerprint bytea=sha256(convert_to(jsonb_build_array(coalesce(note,''),cards)::text,'UTF8'));
BEGIN
 SELECT q.kind INTO STRICT k FROM quote q JOIN wallet w ON w.id=q.wallet_id WHERE q.id=quote_key AND w.owner_id=actor FOR UPDATE OF w;
 SELECT b.quote_id INTO existing FROM booking_key b JOIN wallet w ON w.id=b.wallet_id WHERE w.owner_id=actor AND b.request_key=request;
 IF existing=quote_key THEN
   IF NOT EXISTS(SELECT FROM reservation WHERE quote_id=quote_key AND reading_id IS NOT NULL) THEN RETURN NULL; END IF;
   IF (SELECT input_hash FROM booking_key WHERE quote_id=quote_key) IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'request_conflict' USING ERRCODE='P1001'; END IF;
   RETURN (SELECT reading_id FROM reservation WHERE quote_id=quote_key);
 END IF;
 IF EXISTS(SELECT FROM reservation WHERE quote_id=quote_key) THEN RAISE EXCEPTION 'already_booked' USING ERRCODE='P1001'; END IF;
 IF length(coalesce(note,''))>4000 OR k NOT IN ('tarot','dream')
    OR (k='dream' AND (trim(coalesce(note,''))='' OR cardinality(cards)<>0))
    OR (k='tarot' AND (cardinality(cards)<>3 OR (SELECT count(*) FROM card WHERE deck='legacy-tarot' AND code=ANY(cards))<>3))
    THEN RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002'; END IF;
 rid:=book_quote(actor,quote_key,request);
 UPDATE booking_key SET input_hash=fingerprint WHERE quote_id=quote_key;
 INSERT INTO reading_input VALUES(rid,coalesce(note,''));
 INSERT INTO card_choice SELECT rid,i,'legacy-tarot',cards[i] FROM generate_subscripts(cards,1) i;
 RETURN rid;
END $$;
CREATE FUNCTION app.discard_input() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN DELETE FROM reading_input WHERE reading_id=NEW.id; RETURN NEW; END $$;
CREATE TRIGGER input_finished AFTER UPDATE OF state ON app.reading FOR EACH ROW
WHEN (NEW.state IN ('complete','failed','cancelled')) EXECUTE FUNCTION app.discard_input();
REVOKE ALL ON FUNCTION app.confirm_input(uuid,uuid,uuid,text,text[]),app.discard_input() FROM PUBLIC;

CREATE FUNCTION app.claim_generation() RETURNS SETOF app.job
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
  WITH candidate AS (
    SELECT id FROM job WHERE task='generate' AND state='queued' AND next_at<=now() AND attempts<5
    ORDER BY next_at,id LIMIT 1 FOR UPDATE SKIP LOCKED
  ) UPDATE job j SET state='leased',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes'
    FROM candidate c WHERE j.id=c.id RETURNING j.*
$$;
CREATE FUNCTION app.finish_generation(job_key uuid,token uuid,content jsonb) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE rid uuid;
BEGIN
 SELECT reading_id INTO rid FROM job WHERE id=job_key AND state='leased' AND lease_token=token AND lease_until>now() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM settle_reading(rid,CASE WHEN content IS NULL THEN 'failed' ELSE 'complete' END,content);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION app.claim_generation(),app.finish_generation(uuid,uuid,jsonb) FROM PUBLIC;
CREATE FUNCTION app.clear_booking_input() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN UPDATE booking_key SET input_hash=NULL WHERE quote_id=NEW.quote_id; RETURN NEW; END $$;
CREATE TRIGGER booking_history_removed AFTER UPDATE OF reading_id ON app.reservation
FOR EACH ROW WHEN (NEW.reading_id IS NULL) EXECUTE FUNCTION app.clear_booking_input();
REVOKE ALL ON FUNCTION app.clear_booking_input() FROM PUBLIC;
