CREATE OR REPLACE FUNCTION app.check_photo() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM FROM app.reading WHERE id=NEW.reading_id AND kind IN ('coffee','palm')
        AND state IN ('queued','processing') FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'reading cannot accept photos'; END IF;
    NEW.uploaded_at := now();
    RETURN NEW;
END $$;

CREATE FUNCTION app.confirm_palm(actor uuid, quote_key uuid, request uuid, photo bytea) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE w uuid; prior uuid; rid uuid; fingerprint bytea=sha256(coalesce(photo,''::bytea));
BEGIN
 SELECT q.wallet_id INTO STRICT w FROM quote q JOIN wallet a ON a.id=q.wallet_id
 WHERE q.id=quote_key AND q.kind='palm' AND a.owner_id=actor FOR UPDATE OF a;
 SELECT quote_id INTO prior FROM booking_key WHERE wallet_id=w AND request_key=request;
 IF prior=quote_key THEN
    SELECT reading_id INTO rid FROM reservation WHERE quote_id=quote_key;
    IF rid IS NOT NULL AND (SELECT input_hash FROM booking_key WHERE quote_id=quote_key) IS DISTINCT FROM fingerprint THEN
       RAISE EXCEPTION 'request_conflict' USING ERRCODE='P1001'; END IF;
    RETURN rid;
 END IF;
 IF EXISTS(SELECT FROM reservation WHERE quote_id=quote_key) THEN RAISE EXCEPTION 'already_booked' USING ERRCODE='P1001'; END IF;
 IF photo IS NULL OR octet_length(photo) NOT BETWEEN 1 AND 2097152 THEN
    RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002';
 END IF;
 rid:=book_quote(actor,quote_key,request);
 UPDATE booking_key SET input_hash=fingerprint WHERE quote_id=quote_key;
 INSERT INTO transient_photo(reading_id,position,payload) VALUES(rid,1,photo);
 RETURN rid;
END $$;
REVOKE ALL ON FUNCTION app.confirm_palm(uuid,uuid,uuid,bytea) FROM PUBLIC;

INSERT INTO app.prompt(kind,version,template) VALUES
('palm',2,'Gönderilen avuç içi fotoğrafındaki görünür çizgileri ve el şeklini incele. Görünmeyen ayrıntıları uydurma. Karakter, ilişkiler ve günlük yaşam üzerine sıcak, yapıcı ve sembolik bir Türkçe yorum yaz.')
ON CONFLICT (kind,version) DO NOTHING;
