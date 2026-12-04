CREATE TABLE app.reading(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES app.account ON DELETE CASCADE, kind text NOT NULL REFERENCES app.kind, advisor text, request_key uuid NOT NULL, state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','processing','complete','failed','cancelled')), created_at timestamptz NOT NULL DEFAULT now(), ready_at timestamptz NOT NULL, read_at timestamptz, liked boolean, UNIQUE(owner_id,request_key), FOREIGN KEY(kind,advisor) REFERENCES app.offering);
CREATE INDEX reading_history ON app.reading(owner_id,created_at DESC,id DESC);
CREATE TABLE app.result(reading_id uuid PRIMARY KEY REFERENCES app.reading ON DELETE CASCADE, body jsonb NOT NULL CHECK(jsonb_typeof(body)='object'));
CREATE TABLE app.card_choice(reading_id uuid REFERENCES app.reading ON DELETE CASCADE, position integer CHECK(position>0), deck text NOT NULL, card text NOT NULL, PRIMARY KEY(reading_id,position), UNIQUE(reading_id,deck,card), FOREIGN KEY(deck,card) REFERENCES app.card);
CREATE FUNCTION app.guard_reading_state() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.state <> 'queued' THEN RAISE EXCEPTION 'initial reading state'; END IF;
 ELSIF OLD.state<>NEW.state AND NOT ((OLD.state='queued' AND NEW.state IN ('processing','cancelled','failed')) OR (OLD.state='processing' AND NEW.state IN ('complete','failed','cancelled'))) THEN
   RAISE EXCEPTION 'invalid reading transition';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER reading_transition BEFORE INSERT OR UPDATE OF state ON app.reading FOR EACH ROW EXECUTE FUNCTION app.guard_reading_state();
CREATE FUNCTION app.history(owner uuid, before_time timestamptz, before_id uuid, page_size integer)
RETURNS SETOF app.reading LANGUAGE sql STABLE AS $$
 SELECT r.* FROM app.reading r WHERE owner_id=owner AND state='complete' AND ready_at<=now()
 AND (created_at,id)<(before_time,before_id) ORDER BY created_at DESC,id DESC LIMIT greatest(1,least(100,page_size))
$$;
