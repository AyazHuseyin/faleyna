-- Session media is transient. Exclude app.transient_photo from logical backup data.
CREATE UNLOGGED TABLE app.transient_photo (
    reading_id uuid REFERENCES app.reading ON DELETE CASCADE,
    position smallint CHECK(position BETWEEN 1 AND 3),
    uploaded_at timestamptz NOT NULL DEFAULT now(),
    payload bytea NOT NULL CHECK(octet_length(payload) BETWEEN 1 AND 8388608),
    PRIMARY KEY(reading_id,position)
);
CREATE FUNCTION app.check_photo() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM FROM app.reading WHERE id=NEW.reading_id AND kind='coffee'
        AND state IN ('queued','processing') FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'reading cannot accept photos'; END IF;
    NEW.uploaded_at := now();
    RETURN NEW;
END $$;
CREATE TRIGGER photo_input BEFORE INSERT OR UPDATE ON app.transient_photo
    FOR EACH ROW EXECUTE FUNCTION app.check_photo();
CREATE FUNCTION app.discard_photo() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    DELETE FROM app.transient_photo WHERE reading_id=NEW.id;
    RETURN NEW;
END $$;
CREATE TRIGGER photo_finished AFTER UPDATE OF state ON app.reading
    FOR EACH ROW WHEN (NEW.state IN ('complete','failed','cancelled')) EXECUTE FUNCTION app.discard_photo();
CREATE INDEX transient_photo_expiry ON app.transient_photo(uploaded_at);

CREATE FUNCTION app.maintain_data() RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
BEGIN
    IF NOT pg_try_advisory_xact_lock(861406) THEN RETURN; END IF;
    DELETE FROM app.transient_photo WHERE uploaded_at <= now()-interval '1 hour';
    WITH ranked AS (
        SELECT r.id, row_number() OVER (PARTITION BY r.owner_id ORDER BY r.ready_at DESC,r.created_at DESC,r.id DESC) AS n
        FROM app.reading r JOIN app.result x ON x.reading_id=r.id
        WHERE r.state='complete' AND r.ready_at<=now()
    ) DELETE FROM app.reading WHERE id IN (SELECT id FROM ranked WHERE n>10 LIMIT 1000);
    UPDATE app.job SET state=CASE WHEN attempts>=5 THEN 'dead' ELSE 'queued' END,
        next_at=now(), lease_token=NULL,lease_until=NULL
        WHERE state='leased' AND lease_until<=now();
END $$;
REVOKE ALL ON FUNCTION app.maintain_data() FROM PUBLIC;
