\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE owner uuid; pending uuid; w uuid; newest uuid; job_id uuid;
BEGIN
  INSERT INTO app.account(email) VALUES(gen_random_uuid()::text||'@example.invalid') RETURNING id INTO owner;
  INSERT INTO app.wallet(owner_id) VALUES(owner) RETURNING id INTO w;
  PERFORM app.post_entry(w,gen_random_uuid(),50,0,'fixture');
  INSERT INTO app.reading(owner_id,kind,request_key,ready_at)
    SELECT owner,'coffee',gen_random_uuid(),now()-i*interval '1 minute' FROM generate_series(1,12) i;
  INSERT INTO app.result SELECT id,'{}' FROM app.reading WHERE owner_id=owner;
  UPDATE app.reading SET state='processing' WHERE owner_id=owner;
  UPDATE app.reading SET state='complete' WHERE owner_id=owner;
  INSERT INTO app.reading(owner_id,kind,request_key,ready_at) VALUES(owner,'coffee',gen_random_uuid(),now()+interval '1 day') RETURNING id INTO pending;
  INSERT INTO app.transient_photo(reading_id,position,payload) VALUES(pending,1,decode('01','hex'));
  INSERT INTO app.job(reading_id,task,state,lease_token,lease_until,attempts)
      VALUES(pending,'recovery','leased',gen_random_uuid(),now()-interval '1 second',1) RETURNING id INTO job_id;
  PERFORM app.maintain_data();
  IF (SELECT count(*) FROM app.reading WHERE owner_id=owner AND state='complete')<>10
      OR EXISTS(SELECT FROM app.reading WHERE owner_id=owner AND ready_at<now()-interval '10 minutes')
      OR NOT EXISTS(SELECT FROM app.wallet WHERE id=w AND available=50)
      OR NOT EXISTS(SELECT FROM app.ledger WHERE wallet_id=w)
      OR NOT EXISTS(SELECT FROM app.job WHERE id=job_id AND state='queued' AND lease_token IS NULL)
      THEN RAISE EXCEPTION 'retention, finance or recovery mismatch'; END IF;
  UPDATE app.job SET state='leased',attempts=5,lease_until=now(),lease_token=gen_random_uuid() WHERE id=job_id;
  PERFORM app.maintain_data();
  IF NOT EXISTS(SELECT FROM app.job WHERE id=job_id AND state='dead') THEN RAISE EXCEPTION 'retry limit'; END IF;
  UPDATE app.reading SET state='failed' WHERE id=pending;
  IF EXISTS(SELECT FROM app.transient_photo WHERE reading_id=pending) THEN RAISE EXCEPTION 'photo retained'; END IF;
END $$;
ROLLBACK;
