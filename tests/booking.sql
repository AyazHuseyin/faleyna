\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE u uuid; w uuid; q app.quote; q2 app.quote; r uuid; key uuid=gen_random_uuid(); claimed app.job;
BEGIN
 INSERT INTO app.account(email) VALUES(gen_random_uuid()::text||'@example.invalid') RETURNING id INTO u;
 INSERT INTO app.wallet(owner_id) VALUES(u) RETURNING id INTO w;
 PERFORM app.post_entry(w,gen_random_uuid(),30,0,'seed');
 UPDATE app.kind SET enabled=true WHERE code='coffee';
 INSERT INTO app.advisor VALUES('booking-fixture','Fixture',NULL);
 INSERT INTO app.offering VALUES('coffee','booking-fixture',10,true,1);
 q:=app.make_quote(u,'coffee','booking-fixture');
 q2:=app.make_quote(u,'coffee','booking-fixture');
 r:=app.book_quote(u,q.id,key);
 IF q.amount<>0 OR r<>app.book_quote(u,q.id,key) THEN RAISE EXCEPTION 'free retry'; END IF;
 BEGIN PERFORM app.book_quote(u,q2.id,gen_random_uuid()); RAISE EXCEPTION 'duplicate free use'; EXCEPTION WHEN SQLSTATE 'P1001' THEN NULL; END;
 q2:=app.make_quote(u,'coffee','booking-fixture');
 IF q2.amount<>10 THEN RAISE EXCEPTION 'paid amount'; END IF;
 key:=gen_random_uuid();
 PERFORM app.book_quote(u,q2.id,key);
 PERFORM app.book_quote(u,q2.id,key);
 IF (SELECT available FROM app.wallet WHERE id=w)<>20 THEN RAISE EXCEPTION 'double hold'; END IF;
 UPDATE app.job SET state='leased',lease_token=gen_random_uuid(),lease_until=now(),attempts=5 WHERE reading_id=r;
 PERFORM app.maintain_data();
 IF EXISTS(SELECT FROM app.free_use WHERE wallet_id=w) THEN RAISE EXCEPTION 'free use not restored'; END IF;
 SELECT reading_id INTO r FROM app.reservation WHERE quote_id=q2.id;
 UPDATE app.job SET next_at='-infinity' WHERE reading_id=r;
 SELECT * INTO STRICT claimed FROM app.claim_generation();
 IF app.finish_generation(claimed.id,gen_random_uuid(),'{}') THEN RAISE EXCEPTION 'stale lease accepted'; END IF;
 IF NOT app.finish_generation(claimed.id,claimed.lease_token,'{"message":"fixture"}') THEN RAISE EXCEPTION 'valid lease rejected'; END IF;
 PERFORM app.settle_reading(r,'complete','{"message":"duplicate"}');
 IF NOT EXISTS(SELECT FROM app.wallet WHERE id=w AND available=20 AND held=0)
    OR (SELECT count(*) FROM app.ledger WHERE wallet_id=w)<>3
    OR (SELECT count(*) FROM app.outbox WHERE reading_id=r)<>1 THEN RAISE EXCEPTION 'capture mismatch'; END IF;
 UPDATE app.offering SET daily_free_slots=0 WHERE advisor='booking-fixture';
 q:=app.make_quote(u,'coffee','booking-fixture');
 UPDATE app.quote SET expires_at=now() WHERE id=q.id;
 BEGIN PERFORM app.book_quote(u,q.id,gen_random_uuid()); RAISE EXCEPTION 'expired quote'; EXCEPTION WHEN SQLSTATE 'P1001' THEN NULL; END;
 q:=app.make_quote(u,'coffee','booking-fixture');
 r:=app.book_quote(u,q.id,gen_random_uuid());
 IF app.cancel_reading(gen_random_uuid(),r) THEN RAISE EXCEPTION 'foreign cancel'; END IF;
 PERFORM app.cancel_reading(u,r);
 PERFORM app.cancel_reading(u,r);
 IF NOT EXISTS(SELECT FROM app.wallet WHERE id=w AND available=20 AND held=0) THEN RAISE EXCEPTION 'refund mismatch'; END IF;
 -- Istanbul gece yarısı gün değişimi ve 010/011 sözleşmeleri
 DECLARE k text; b1 date; b2 date; m1 text; m2 text; ex1 timestamptz; ex2 timestamptz;
  c_facts jsonb:='{"approximate":false,"planets":[{"body":"Sun","longitude":0}],"ascendant":0,"wholeSignHouses":[0,30,60,90,120,150,180,210,240,270,300,330]}';
  gin record; p_count int; u_limit uuid; w_limit uuid;
 BEGIN
  FOREACH k IN ARRAY ARRAY['intention','koc','boga','ikizler','yengec','aslan','basak','terazi','akrep','yay','oglak','kova','balik'] LOOP
   SELECT day,body,expires_at INTO STRICT b1,m1,ex1 FROM app.daily_message(k,'tr','2026-12-06 20:59:59+00');
   SELECT day,body,expires_at INTO STRICT b2,m2,ex2 FROM app.daily_message(k,'tr','2026-12-06 21:00:00+00');
   IF b1<>date '2026-12-06' OR b2<>date '2026-12-07' OR ex1<>timestamptz '2026-12-06 21:00:00+00'
      OR ex2<>timestamptz '2026-12-07 21:00:00+00' OR m1=m2 THEN RAISE EXCEPTION 'istanbul rollover mismatch: %', k; END IF;
  END LOOP;
  UPDATE app.kind SET enabled=true WHERE code='natal';
  INSERT INTO app.offering VALUES('natal','booking-fixture',10,true,0);
  q:=app.make_quote(u,'natal','booking-fixture');
  key:=gen_random_uuid();
  r:=app.confirm_chart(u,q.id,key,c_facts);
  IF r<>app.confirm_chart(u,q.id,key,c_facts) THEN RAISE EXCEPTION 'chart idempotency'; END IF;
  BEGIN PERFORM app.confirm_chart(u,q.id,key,'{"approximate":true}'::jsonb); RAISE EXCEPTION 'chart conflict accepted'; EXCEPTION WHEN SQLSTATE 'P1001' THEN NULL; END;
  UPDATE app.job SET next_at='-infinity' WHERE reading_id=r;
  SELECT * INTO STRICT claimed FROM app.claim_generation();
  IF EXISTS(SELECT FROM app.generation_input(claimed.id,gen_random_uuid())) THEN RAISE EXCEPTION 'unauthorized generation_input'; END IF;
  SELECT * INTO STRICT gin FROM app.generation_input(claimed.id,claimed.lease_token);
  IF gin.kind<>'natal' OR gin.version<>2 OR (gin.chart->>'approximate')::boolean THEN RAISE EXCEPTION 'generation_input mismatch'; END IF;
  IF NOT app.finish_generation(claimed.id,claimed.lease_token,NULL) THEN RAISE EXCEPTION 'failed generation reject'; END IF;
  IF NOT EXISTS(SELECT FROM app.reading WHERE id=r AND state='failed') OR NOT EXISTS(SELECT FROM app.wallet WHERE id=w AND available=20 AND held=0) THEN RAISE EXCEPTION 'failed generation refund mismatch'; END IF;
  INSERT INTO app.account(email) VALUES(gen_random_uuid()::text||'@example.invalid') RETURNING id INTO u_limit;
  INSERT INTO app.wallet(owner_id) VALUES(u_limit) RETURNING id INTO w_limit;
  FOR p_count IN 1..30 LOOP PERFORM app.make_quote(u_limit,'natal','booking-fixture'); END LOOP;
  BEGIN PERFORM app.make_quote(u_limit,'natal','booking-fixture'); RAISE EXCEPTION 'quote limit bypassed'; EXCEPTION WHEN SQLSTATE 'P1029' THEN NULL; END;
 END;
END $$;
ROLLBACK;
