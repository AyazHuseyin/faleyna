-- Only accounting metadata is retained; questions and responses are never stored here.
CREATE TABLE app.pendulum_operation (
    actor_key text NOT NULL,
    request_id uuid NOT NULL,
    paid boolean NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (actor_key, request_id)
);

CREATE FUNCTION app.settle_pendulum(p_actor_key text, p_actor uuid, p_request uuid, p_paid boolean)
RETURNS TABLE(status text, available bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE prior boolean; w uuid; balance bigint;
BEGIN
    IF nullif(trim(p_actor_key), '') IS NULL OR p_request IS NULL OR p_paid IS NULL THEN
        RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(p_actor_key || p_request::text, 0));
    SELECT o.paid INTO prior FROM pendulum_operation o
        WHERE o.actor_key=p_actor_key AND o.request_id=p_request;
    IF FOUND THEN
        IF prior IS DISTINCT FROM p_paid THEN RAISE EXCEPTION 'request_conflict' USING ERRCODE='P1001'; END IF;
        IF p_paid THEN
            SELECT wallet.available INTO balance FROM wallet WHERE owner_id=p_actor;
        END IF;
        RETURN QUERY SELECT 'ok'::text, balance;
        RETURN;
    END IF;
    IF p_paid THEN
        IF p_actor IS NULL THEN RETURN QUERY SELECT 'unauthorized'::text, NULL::bigint; RETURN; END IF;
        SELECT id, wallet.available INTO w, balance FROM wallet WHERE owner_id=p_actor FOR UPDATE;
        IF w IS NULL THEN RETURN QUERY SELECT 'unauthorized'::text, NULL::bigint; RETURN; END IF;
        IF balance < 5 THEN RETURN QUERY SELECT 'insufficient'::text, balance; RETURN; END IF;
        PERFORM post_entry(w, p_request, -5, 0, 'pendulum');
        SELECT wallet.available INTO balance FROM wallet WHERE id=w;
    ELSE
        IF NOT consume_pendulum_free(p_actor_key, now()) THEN
            RETURN QUERY SELECT 'payment_required'::text, NULL::bigint;
            RETURN;
        END IF;
    END IF;
    INSERT INTO pendulum_operation(actor_key, request_id, paid) VALUES(p_actor_key, p_request, p_paid);
    RETURN QUERY SELECT 'ok'::text, balance;
END $$;
REVOKE ALL ON FUNCTION app.settle_pendulum(text,uuid,uuid,boolean) FROM PUBLIC;

CREATE FUNCTION app.pendulum_operation_exists(p_actor_key text, p_request uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT EXISTS(SELECT FROM pendulum_operation WHERE actor_key=p_actor_key AND request_id=p_request)
$$;
REVOKE ALL ON FUNCTION app.pendulum_operation_exists(text,uuid) FROM PUBLIC;
