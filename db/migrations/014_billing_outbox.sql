CREATE TABLE app.refund_shortfall(
    store text NOT NULL,
    transaction_id text NOT NULL,
    refund_key text NOT NULL,
    wallet_id uuid NOT NULL REFERENCES app.wallet,
    requested_amount bigint NOT NULL CHECK(requested_amount>0),
    uncollected_amount bigint NOT NULL CHECK(uncollected_amount>0),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(store,transaction_id,refund_key),
    FOREIGN KEY(store,transaction_id,wallet_id) REFERENCES app.purchase(store,transaction_id,wallet_id)
);

CREATE FUNCTION app.record_store_purchase(
    p_store text,
    p_transaction_id text,
    p_owner_id uuid,
    p_operation uuid,
    p_amount bigint
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE w uuid;
BEGIN
 IF p_store NOT IN ('google_play','app_store','stripe','test')
    OR nullif(trim(coalesce(p_transaction_id,'')),'') IS NULL
    OR p_amount <= 0 OR p_amount > 50000 THEN
    RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002';
 END IF;
 SELECT id INTO STRICT w FROM wallet WHERE owner_id=p_owner_id FOR UPDATE;
 IF EXISTS(SELECT FROM purchase WHERE store=p_store AND transaction_id=p_transaction_id) THEN
    RETURN false;
 END IF;
 PERFORM post_entry(w, p_operation, p_amount, 0, 'purchase:' || p_store);
 INSERT INTO purchase(store,transaction_id,wallet_id,operation)
 VALUES(p_store,p_transaction_id,w,p_operation);
 RETURN true;
END $$;

CREATE FUNCTION app.record_store_refund(
    p_store text,
    p_transaction_id text,
    p_refund_key text,
    p_operation uuid,
    p_amount bigint
) RETURNS TABLE(applied boolean, reversed bigint, owed bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE w uuid; avail bigint; rev bigint; rem bigint;
BEGIN
 IF nullif(trim(coalesce(p_store,'')),'') IS NULL
    OR nullif(trim(coalesce(p_transaction_id,'')),'') IS NULL
    OR nullif(trim(coalesce(p_refund_key,'')),'') IS NULL
    OR p_amount <= 0 OR p_amount > 50000 THEN
    RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002';
 END IF;
 SELECT wallet_id INTO w FROM purchase WHERE store=p_store AND transaction_id=p_transaction_id;
 IF NOT FOUND THEN
    RETURN QUERY SELECT false, 0::bigint, 0::bigint;
    RETURN;
 END IF;
 IF EXISTS(SELECT FROM refund WHERE store=p_store AND transaction_id=p_transaction_id AND refund_key=p_refund_key)
    OR EXISTS(SELECT FROM refund_shortfall WHERE store=p_store AND transaction_id=p_transaction_id AND refund_key=p_refund_key) THEN
    RETURN QUERY SELECT false, 0::bigint, 0::bigint;
    RETURN;
 END IF;
 SELECT available INTO STRICT avail FROM wallet WHERE id=w FOR UPDATE;
 rev := least(avail, p_amount);
 rem := p_amount - rev;
 IF rev > 0 THEN
    PERFORM post_entry(w, p_operation, -rev, 0, 'refund:' || p_store);
    INSERT INTO refund(store,transaction_id,refund_key,wallet_id,operation)
    VALUES(p_store,p_transaction_id,p_refund_key,w,p_operation);
 END IF;
 IF rem > 0 THEN
    INSERT INTO refund_shortfall(store,transaction_id,refund_key,wallet_id,requested_amount,uncollected_amount)
    VALUES(p_store,p_transaction_id,p_refund_key,w,p_amount,rem);
 END IF;
 RETURN QUERY SELECT true, rev, rem;
END $$;

CREATE FUNCTION app.claim_due_outbox(p_limit integer)
RETURNS TABLE(id uuid, owner_id uuid, reading_id uuid, event text, channel text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 RETURN QUERY
 WITH picked AS (
    SELECT o.id
    FROM outbox o
    WHERE o.delivered_at IS NULL AND o.due_at <= now()
    ORDER BY o.due_at ASC, o.id ASC
    LIMIT greatest(1, least(100, coalesce(p_limit, 25)))
    FOR UPDATE SKIP LOCKED
 ), updated AS (
    UPDATE outbox o
    SET delivered_at = now(), attempts = o.attempts + 1
    FROM picked
    WHERE o.id = picked.id
    RETURNING o.id, o.reading_id, o.event, o.channel
 )
 SELECT u.id, r.owner_id, u.reading_id, u.event, u.channel
 FROM updated u
 LEFT JOIN reading r ON r.id = u.reading_id;
END $$;

REVOKE ALL ON FUNCTION
    app.record_store_purchase(text,text,uuid,uuid,bigint),
    app.record_store_refund(text,text,text,uuid,bigint),
    app.claim_due_outbox(integer)
FROM PUBLIC;
