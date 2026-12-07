CREATE TABLE app.daily_card_draw(
    account_id uuid NOT NULL REFERENCES app.account ON DELETE CASCADE,
    day date NOT NULL,
    deck text NOT NULL DEFAULT 'legacy-tarot',
    card text NOT NULL,
    drawn_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(account_id,day),
    FOREIGN KEY(deck,card) REFERENCES app.card(deck,code)
);

CREATE FUNCTION app.draw_daily_card(actor uuid, at_time timestamptz)
RETURNS TABLE(day date, card text, asset_key text, already_drawn boolean, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE today date=(at_time AT TIME ZONE 'Europe/Istanbul')::date;
        existed boolean; chosen text;
BEGIN
 SELECT d.card INTO chosen FROM daily_card_draw d WHERE d.account_id=actor AND d.day=today;
 existed:=FOUND;
 IF NOT existed THEN
    SELECT c.code INTO STRICT chosen FROM card c WHERE c.deck='legacy-tarot' ORDER BY c.code
    LIMIT 1 OFFSET mod(abs(hashtext(actor::text||':'||today::text)),(SELECT count(*)::int FROM card WHERE deck='legacy-tarot'));
    INSERT INTO daily_card_draw(account_id,day,deck,card) VALUES(actor,today,'legacy-tarot',chosen) ON CONFLICT DO NOTHING;
 END IF;
 RETURN QUERY SELECT today,d.card,c.asset_key,existed,((today+1)::timestamp AT TIME ZONE 'Europe/Istanbul')
     FROM daily_card_draw d JOIN card c ON c.deck=d.deck AND c.code=d.card
     WHERE d.account_id=actor AND d.day=today;
END $$;

CREATE OR REPLACE FUNCTION app.confirm_chart(actor uuid, quote_key uuid, request uuid, chart jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE w uuid; prior uuid; rid uuid; fingerprint bytea=sha256(convert_to(chart::text,'UTF8'));
BEGIN
 SELECT q.wallet_id INTO STRICT w FROM quote q JOIN wallet a ON a.id=q.wallet_id
 WHERE q.id=quote_key AND q.kind IN ('natal','solar','transit','compatibility') AND a.owner_id=actor FOR UPDATE OF a;
 SELECT quote_id INTO prior FROM booking_key WHERE wallet_id=w AND request_key=request;
 IF prior=quote_key THEN
    SELECT reading_id INTO rid FROM reservation WHERE quote_id=quote_key;
    IF rid IS NOT NULL AND (SELECT input_hash FROM booking_key WHERE quote_id=quote_key) IS DISTINCT FROM fingerprint THEN
       RAISE EXCEPTION 'request_conflict' USING ERRCODE='P1001'; END IF;
    RETURN rid;
 END IF;
 IF EXISTS(SELECT FROM reservation WHERE quote_id=quote_key) THEN RAISE EXCEPTION 'already_booked' USING ERRCODE='P1001'; END IF;
 rid:=book_quote(actor,quote_key,request);
 UPDATE booking_key SET input_hash=fingerprint WHERE quote_id=quote_key;
 INSERT INTO chart_facts VALUES(rid,chart);
 RETURN rid;
END $$;

CREATE FUNCTION app.confirm_coffee(actor uuid, quote_key uuid, request uuid, note text, p1 bytea, p2 bytea, p3 bytea) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE w uuid; prior uuid; rid uuid;
        fingerprint bytea=sha256(convert_to(coalesce(note,''),'UTF8')||sha256(coalesce(p1,''::bytea))||sha256(coalesce(p2,''::bytea))||sha256(coalesce(p3,''::bytea)));
BEGIN
 SELECT q.wallet_id INTO STRICT w FROM quote q JOIN wallet a ON a.id=q.wallet_id
 WHERE q.id=quote_key AND q.kind='coffee' AND a.owner_id=actor FOR UPDATE OF a;
 SELECT quote_id INTO prior FROM booking_key WHERE wallet_id=w AND request_key=request;
 IF prior=quote_key THEN
    SELECT reading_id INTO rid FROM reservation WHERE quote_id=quote_key;
    IF rid IS NOT NULL AND (SELECT input_hash FROM booking_key WHERE quote_id=quote_key) IS DISTINCT FROM fingerprint THEN
       RAISE EXCEPTION 'request_conflict' USING ERRCODE='P1001'; END IF;
    RETURN rid;
 END IF;
 IF EXISTS(SELECT FROM reservation WHERE quote_id=quote_key) THEN RAISE EXCEPTION 'already_booked' USING ERRCODE='P1001'; END IF;
 IF length(coalesce(note,''))>4000 OR p1 IS NULL OR p2 IS NULL OR p3 IS NULL
    OR octet_length(p1) NOT BETWEEN 1 AND 2097152 OR octet_length(p2) NOT BETWEEN 1 AND 2097152 OR octet_length(p3) NOT BETWEEN 1 AND 2097152 THEN
    RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002';
 END IF;
 rid:=book_quote(actor,quote_key,request);
 UPDATE booking_key SET input_hash=fingerprint WHERE quote_id=quote_key;
 IF nullif(trim(coalesce(note,'')),'') IS NOT NULL THEN INSERT INTO reading_input VALUES(rid,trim(note)); END IF;
 INSERT INTO transient_photo(reading_id,position,payload) VALUES(rid,1,p1),(rid,2,p2),(rid,3,p3);
 RETURN rid;
END $$;

CREATE FUNCTION app.mark_reading_read(actor uuid, rid uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 UPDATE reading SET read_at=coalesce(read_at,now())
 WHERE id=rid AND owner_id=actor AND state='complete' AND ready_at<=now();
 RETURN FOUND;
END $$;

CREATE FUNCTION app.set_reading_liked(actor uuid, rid uuid, is_liked boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 UPDATE reading SET liked=is_liked
 WHERE id=rid AND owner_id=actor AND state='complete' AND ready_at<=now();
 RETURN FOUND;
END $$;

CREATE FUNCTION app.delete_reading(actor uuid, rid uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 DELETE FROM reading WHERE id=rid AND owner_id=actor;
 RETURN FOUND;
END $$;

CREATE FUNCTION app.pending_readings(actor uuid)
RETURNS TABLE(id uuid, kind text, advisor text, state text, created_at timestamptz, ready_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 SELECT r.id,r.kind,r.advisor,
        CASE WHEN r.state='complete' AND r.ready_at>now() THEN 'processing' ELSE r.state END,
        r.created_at,r.ready_at
 FROM reading r
 WHERE r.owner_id=actor AND (r.state IN ('queued','processing') OR (r.state='complete' AND r.ready_at>now()))
 ORDER BY r.created_at DESC,r.id DESC LIMIT 20
$$;

CREATE FUNCTION app.wallet_ledger(actor uuid, max_rows integer)
RETURNS TABLE(operation uuid, available_delta bigint, held_delta bigint, reason text, created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 SELECT l.operation,l.available_delta,l.held_delta,l.reason,l.created_at
 FROM wallet w JOIN ledger l ON l.wallet_id=w.id
 WHERE w.owner_id=actor
 ORDER BY l.created_at DESC LIMIT greatest(1,least(100,max_rows))
$$;

CREATE FUNCTION app.record_ad_reward(actor uuid, net text, evt text, amt bigint) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE w uuid; op uuid=gen_random_uuid();
BEGIN
 IF nullif(trim(coalesce(net,'')),'') IS NULL OR nullif(trim(coalesce(evt,'')),'') IS NULL OR amt<=0 OR amt>10 THEN
    RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002';
 END IF;
 SELECT id INTO STRICT w FROM wallet WHERE owner_id=actor FOR UPDATE;
 IF EXISTS(SELECT FROM ad_reward WHERE network=net AND event_id=evt) THEN RETURN false; END IF;
 PERFORM post_entry(w,op,amt,0,'ad_reward');
 INSERT INTO ad_reward(network,event_id,wallet_id,operation) VALUES(net,evt,w,op);
 RETURN true;
END $$;

CREATE FUNCTION app.upsert_device(actor uuid, dev_id uuid, plat text, push_tok text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 IF plat NOT IN ('android','ios') THEN RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002'; END IF;
 IF nullif(trim(coalesce(push_tok,'')),'') IS NOT NULL THEN
    UPDATE device SET push_token=NULL WHERE push_token=push_tok AND id<>dev_id;
 END IF;
 INSERT INTO device(id,account_id,platform,push_token) VALUES(dev_id,actor,plat,nullif(trim(coalesce(push_tok,'')),''))
 ON CONFLICT(id) DO UPDATE SET account_id=actor, platform=plat, push_token=nullif(trim(coalesce(push_tok,'')),'');
 RETURN true;
END $$;

REVOKE ALL ON FUNCTION
    app.draw_daily_card(uuid,timestamptz),
    app.confirm_chart(uuid,uuid,uuid,jsonb),
    app.confirm_coffee(uuid,uuid,uuid,text,bytea,bytea,bytea),
    app.mark_reading_read(uuid,uuid),
    app.set_reading_liked(uuid,uuid,boolean),
    app.delete_reading(uuid,uuid),
    app.pending_readings(uuid),
    app.wallet_ledger(uuid,integer),
    app.record_ad_reward(uuid,text,text,bigint),
    app.upsert_device(uuid,uuid,text,text)
FROM PUBLIC;
