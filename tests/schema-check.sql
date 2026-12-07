\set ON_ERROR_STOP on
DO $$
DECLARE u uuid=gen_random_uuid(); other_id uuid=gen_random_uuid(); r uuid; w uuid; op uuid=gen_random_uuid(); hit int;
BEGIN
 IF NOT EXISTS(SELECT FROM app.migration WHERE version=6) OR (SELECT count(*) FROM app.card)<>78 OR (SELECT count(*) FROM app.kind)<>7 THEN RAISE EXCEPTION 'catalog mismatch'; END IF;
 INSERT INTO app.account VALUES(u,'first@example.invalid'),(other_id,'second@example.invalid');
 INSERT INTO app.identity VALUES('test','subject',u);
 BEGIN INSERT INTO app.identity VALUES('test','subject',other_id); RAISE EXCEPTION 'duplicate accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;
 INSERT INTO app.session VALUES(decode('aabb','hex'),other_id,now()+interval '1 day',null);
 INSERT INTO app.device VALUES(gen_random_uuid(),other_id,'android','synthetic');
 INSERT INTO app.policy VALUES('privacy',1) ON CONFLICT DO NOTHING;
 INSERT INTO app.consent(account_id,code,version) VALUES(other_id,'privacy',1);
 INSERT INTO app.reading(owner_id,kind,request_key,ready_at,created_at) SELECT u,'coffee',gen_random_uuid(),now(),now()-i*interval '1 second' FROM generate_series(1,2500) i;
 UPDATE app.reading SET state='processing' WHERE owner_id=u;
 UPDATE app.reading SET state='complete' WHERE owner_id=u;
 SELECT id INTO r FROM app.history(u,'infinity','ffffffff-ffff-ffff-ffff-ffffffffffff',1);
 IF r IS NULL OR (SELECT count(*) FROM app.history(u,(SELECT created_at FROM app.reading WHERE id=r),r,50))<>50 OR EXISTS(SELECT FROM app.history(other_id,'infinity',r,10)) THEN RAISE EXCEPTION 'history ownership/paging'; END IF;
 BEGIN UPDATE app.reading SET state='queued' WHERE id=r; RAISE EXCEPTION 'transition accepted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'invalid reading transition' THEN RAISE; END IF; END;
 INSERT INTO app.result VALUES(r,'{"message":"test"}');
 UPDATE app.reading SET read_at=now(),liked=true WHERE id=r;
 INSERT INTO app.wallet(owner_id) VALUES(u) RETURNING id INTO w;
 PERFORM app.post_entry(w,op,100,0,'test');
 IF app.post_entry(w,op,100,0,'test') THEN RAISE EXCEPTION 'duplicate credit'; END IF;
 BEGIN PERFORM app.post_entry(w,gen_random_uuid(),-101,101,'hold'); RAISE EXCEPTION 'overdraft'; EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO app.prompt VALUES('coffee',777,'synthetic');
 INSERT INTO app.model VALUES('test',1,'synthetic');
 INSERT INTO app.ai_usage VALUES(current_date,'coffee','test',1,777,1,10,12,0);
 INSERT INTO app.job(reading_id,task,state) VALUES(r,'generate','queued');
 INSERT INTO app.outbox(reading_id,event,channel,due_at) VALUES(r,'ready','push',now());
 DELETE FROM app.account WHERE id=other_id;
 IF EXISTS(SELECT FROM app.device WHERE account_id=other_id) OR EXISTS(SELECT FROM app.session WHERE account_id=other_id) OR EXISTS(SELECT FROM app.consent WHERE account_id=other_id) THEN RAISE EXCEPTION 'cascade'; END IF;
END $$;
ANALYZE app.reading;
EXPLAIN (ANALYZE, COSTS OFF) SELECT id FROM app.reading WHERE owner_id=(SELECT id FROM app.account WHERE email='first@example.invalid') ORDER BY created_at DESC,id DESC LIMIT 20;
