CREATE FUNCTION app.charge_feature_amethyst(actor uuid, p_amount bigint, p_reason text)
RETURNS TABLE(charged boolean, available bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE
    w uuid;
    op uuid = gen_random_uuid();
    avail bigint;
    held_amt bigint;
BEGIN
    IF p_amount <= 0 OR nullif(trim(coalesce(p_reason, '')), '') IS NULL THEN
        RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002';
    END IF;

    SELECT id INTO STRICT w FROM wallet WHERE owner_id = actor FOR UPDATE;
    SELECT p.available, p.held INTO avail, held_amt FROM get_profile(actor) p;
    IF COALESCE(avail, 0) < p_amount THEN
        RETURN QUERY SELECT false, COALESCE(avail, 0::bigint);
        RETURN;
    END IF;

    PERFORM post_entry(w, op, -p_amount, 0, p_reason);
    SELECT p.available INTO avail FROM get_profile(actor) p;
    RETURN QUERY SELECT true, COALESCE(avail, 0::bigint);
END $$;
REVOKE ALL ON FUNCTION app.charge_feature_amethyst(uuid, bigint, text) FROM PUBLIC;
