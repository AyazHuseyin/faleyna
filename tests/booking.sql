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
END $$;
ROLLBACK;
