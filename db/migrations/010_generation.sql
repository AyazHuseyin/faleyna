INSERT INTO app.prompt(kind,version,template) VALUES
('coffee',1,'Yalnızca fincan ve tabakta görünen şekilleri tarif et ve sembolik bir okuma sun.'),
('tarot',1,'Verilen üç kart kimliğini ve sırasını koru, her pozisyona bir cümle ayır.'),
('dream',1,'Rüya anlatısındaki sembolleri kişinin paylaştığı bağlama göre yorumla. Tanı koyma.'),
('natal',1,'Hesaplanan tropikal gezegen derecelerine dayan. Saat yaklaşık ise ev ve yükselen kullanma.'),
('solar',1,'Yalnızca hesaplanmış güneş dönüşünün verilerini kullan.'),
('transit',1,'Verilen dönemde hesaplanmış geçiş ve açılarla sınırlı kal.'),
('compatibility',1,'İki anonim haritanın verilen açılarını kullan. Kişilerin hisleri hakkında kesinlik ileri sürme.');
CREATE TABLE app.chart_facts(reading_id uuid PRIMARY KEY REFERENCES app.reading ON DELETE CASCADE, facts jsonb NOT NULL);
CREATE FUNCTION app.confirm_chart(actor uuid, quote_key uuid, request uuid, chart jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE w uuid; prior uuid; rid uuid; fingerprint bytea=sha256(convert_to(chart::text,'UTF8'));
BEGIN
 SELECT q.wallet_id INTO STRICT w FROM quote q JOIN wallet a ON a.id=q.wallet_id
 WHERE q.id=quote_key AND q.kind='natal' AND a.owner_id=actor FOR UPDATE OF a;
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
CREATE FUNCTION app.generation_input(job_key uuid, token uuid)
RETURNS TABLE(kind text, version integer, template text, note text, cards text[], chart jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 SELECT r.kind,p.version,p.template,i.note,
 ARRAY(SELECT c.card FROM card_choice c WHERE c.reading_id=r.id ORDER BY c.position),f.facts
 FROM job j JOIN reading r ON r.id=j.reading_id LEFT JOIN reading_input i ON i.reading_id=r.id
 LEFT JOIN chart_facts f ON f.reading_id=r.id
 JOIN LATERAL(SELECT v.version,v.template FROM prompt v WHERE v.kind=r.kind ORDER BY v.version DESC LIMIT 1)p ON true
 WHERE j.id=job_key AND j.state='leased' AND j.lease_token=token AND j.lease_until>now()
$$;
REVOKE ALL ON FUNCTION app.confirm_chart(uuid,uuid,uuid,jsonb),app.generation_input(uuid,uuid) FROM PUBLIC;
CREATE FUNCTION app.generation_photos(job_key uuid, token uuid) RETURNS SETOF bytea
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 SELECT p.payload FROM job j JOIN transient_photo p ON p.reading_id=j.reading_id
 WHERE j.id=job_key AND j.state='leased' AND j.lease_token=token AND j.lease_until>now()
 AND octet_length(p.payload)<=2097152 ORDER BY p.position
$$;
REVOKE ALL ON FUNCTION app.generation_photos(uuid,uuid) FROM PUBLIC;
