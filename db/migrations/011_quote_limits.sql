CREATE INDEX quote_recent ON app.quote(wallet_id,expires_at);
CREATE FUNCTION app.limit_quotes() RETURNS trigger LANGUAGE plpgsql
SET search_path=app,pg_temp AS $$
BEGIN
    PERFORM FROM wallet WHERE id=NEW.wallet_id FOR UPDATE;
    IF (SELECT count(*) FROM quote WHERE wallet_id=NEW.wallet_id AND expires_at>now()) >= 30 THEN
        RAISE EXCEPTION 'quote_rate_limited' USING ERRCODE='P1029';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER quote_capacity BEFORE INSERT ON app.quote FOR EACH ROW EXECUTE FUNCTION app.limit_quotes();
