BEGIN;
DO $$
DECLARE owner_id uuid; reading_id uuid; event_id uuid; claimed record;
BEGIN
 INSERT INTO app.account(email) VALUES('push-test@example.invalid') RETURNING id INTO owner_id;
 INSERT INTO app.reading(owner_id,kind,request_key,ready_at) VALUES(owner_id,'coffee',gen_random_uuid(),now()) RETURNING id INTO reading_id;
 INSERT INTO app.device(id,account_id,platform,push_token) VALUES(gen_random_uuid(),owner_id,'android','synthetic-push-token');
 INSERT INTO app.outbox(reading_id,event,channel,due_at) VALUES(reading_id,'complete','push',now()) RETURNING id INTO event_id;
 SELECT * INTO claimed FROM app.claim_due_outbox(25) WHERE id=event_id;
 IF claimed.id IS NULL OR EXISTS(SELECT FROM app.outbox WHERE id=event_id AND delivered_at IS NOT NULL) THEN RAISE EXCEPTION 'claim must not mark delivered'; END IF;
 IF EXISTS(SELECT FROM app.claim_due_outbox(25) WHERE id=event_id) THEN RAISE EXCEPTION 'lease must prevent immediate claim'; END IF;
 PERFORM app.finish_outbox(event_id,false);
 IF EXISTS(SELECT FROM app.outbox WHERE id=event_id AND (delivered_at IS NOT NULL OR due_at <= now())) THEN RAISE EXCEPTION 'failure must schedule retry'; END IF;
 PERFORM app.clear_invalid_push_token(owner_id,'synthetic-push-token');
 IF EXISTS(SELECT FROM app.account_push_tokens(owner_id)) THEN RAISE EXCEPTION 'invalid token must be cleared'; END IF;
 PERFORM app.finish_outbox(event_id,true);
 IF NOT EXISTS(SELECT FROM app.outbox WHERE id=event_id AND delivered_at IS NOT NULL) THEN RAISE EXCEPTION 'successful send must be recorded'; END IF;
END $$;
ROLLBACK;
