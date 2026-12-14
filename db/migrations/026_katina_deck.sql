ALTER TABLE app.quote ADD COLUMN katina_count integer CHECK(katina_count IN (1,3,7));
INSERT INTO app.deck(code) VALUES ('katina_v2') ON CONFLICT DO NOTHING;
INSERT INTO app.asset(key) VALUES
('katina_v2/katina2-01-attart'),
('katina_v2/katina2-02-valide'),
('katina_v2/katina2-03-dervis'),
('katina_v2/katina2-04-ishafan'),
('katina_v2/katina2-05-bedes'),
('katina_v2/katina2-06-ariman'),
('katina_v2/katina2-07-selena'),
('katina_v2/katina2-08-abanozun_carki'),
('katina_v2/katina2-09-atesin_yakutu'),
('katina_v2/katina2-10-sularin_zumrudu'),
('katina_v2/katina2-11-buyuk_elmas'),
('katina_v2/katina2-12-zara'),
('katina_v2/katina2-13-hesse'),
('katina_v2/katina2-14-kalif'),
('katina_v2/katina2-15-munzur'),
('katina_v2/katina2-16-dastar'),
('katina_v2/katina2-17-mida'),
('katina_v2/katina2-18-selcuksassa'),
('katina_v2/katina2-19-tattaret'),
('katina_v2/katina2-20-gamhat'),
('katina_v2/katina2-21-aral'),
('katina_v2/katina2-22-saah'),
('katina_v2/katina2-23-sunit'),
('katina_v2/katina2-24-adhamdeva'),
('katina_v2/katina2-25-parsadra'),
('katina_v2/katina2-26-urmiaa'),
('katina_v2/katina2-27-assyranta'),
('katina_v2/katina2-28-dare'),
('katina_v2/katina2-29-eprahhat'),
('katina_v2/katina2-30-tagral'),
('katina_v2/katina2-31-turan'),
('katina_v2/katina2-32-capa'),
('katina_v2/katina2-33-tilki'),
('katina_v2/katina2-34-cicekler'),
('katina_v2/katina2-35-yildizlar'),
('katina_v2/katina2-36-alyans'),
('katina_v2/katina2-37-dag'),
('katina_v2/katina2-38-yatagan'),
('katina_v2/katina2-39-mektup'),
('katina_v2/katina2-40-agac'),
('katina_v2/katina2-41-yol'),
('katina_v2/katina2-42-gunes'),
('katina_v2/katina2-43-deve'),
('katina_v2/katina2-44-kalp'),
('katina_v2/katina2-45-bahceler'),
('katina_v2/katina2-46-anahtar'),
('katina_v2/katina2-47-kitap'),
('katina_v2/katina2-48-baykus'),
('katina_v2/katina2-49-mezar'),
('katina_v2/katina2-50-yelkenli'),
('katina_v2/katina2-51-nil'),
('katina_v2/katina2-52-afyon'),
('katina_v2/katina2-53-kiz_cocugu'),
('katina_v2/katina2-54-fareler'),
('katina_v2/katina2-55-kapi'),
('katina_v2/katina2-56-kale'),
('katina_v2/katina2-57-samyeli'),
('katina_v2/katina2-58-kopek'),
('katina_v2/katina2-59-ev'),
('katina_v2/katina2-60-hac'),
('katina_v2/katina2-61-bulutlar'),
('katina_v2/katina2-62-ay'),
('katina_v2/katina2-63-yilan'),
('katina_v2/katina2-64-supurge'),
('katina_v2/katina2-65-balik') ON CONFLICT DO NOTHING;
INSERT INTO app.card(deck,code,asset_key) VALUES
('katina_v2','katina2-01-attart','katina_v2/katina2-01-attart'),
('katina_v2','katina2-02-valide','katina_v2/katina2-02-valide'),
('katina_v2','katina2-03-dervis','katina_v2/katina2-03-dervis'),
('katina_v2','katina2-04-ishafan','katina_v2/katina2-04-ishafan'),
('katina_v2','katina2-05-bedes','katina_v2/katina2-05-bedes'),
('katina_v2','katina2-06-ariman','katina_v2/katina2-06-ariman'),
('katina_v2','katina2-07-selena','katina_v2/katina2-07-selena'),
('katina_v2','katina2-08-abanozun_carki','katina_v2/katina2-08-abanozun_carki'),
('katina_v2','katina2-09-atesin_yakutu','katina_v2/katina2-09-atesin_yakutu'),
('katina_v2','katina2-10-sularin_zumrudu','katina_v2/katina2-10-sularin_zumrudu'),
('katina_v2','katina2-11-buyuk_elmas','katina_v2/katina2-11-buyuk_elmas'),
('katina_v2','katina2-12-zara','katina_v2/katina2-12-zara'),
('katina_v2','katina2-13-hesse','katina_v2/katina2-13-hesse'),
('katina_v2','katina2-14-kalif','katina_v2/katina2-14-kalif'),
('katina_v2','katina2-15-munzur','katina_v2/katina2-15-munzur'),
('katina_v2','katina2-16-dastar','katina_v2/katina2-16-dastar'),
('katina_v2','katina2-17-mida','katina_v2/katina2-17-mida'),
('katina_v2','katina2-18-selcuksassa','katina_v2/katina2-18-selcuksassa'),
('katina_v2','katina2-19-tattaret','katina_v2/katina2-19-tattaret'),
('katina_v2','katina2-20-gamhat','katina_v2/katina2-20-gamhat'),
('katina_v2','katina2-21-aral','katina_v2/katina2-21-aral'),
('katina_v2','katina2-22-saah','katina_v2/katina2-22-saah'),
('katina_v2','katina2-23-sunit','katina_v2/katina2-23-sunit'),
('katina_v2','katina2-24-adhamdeva','katina_v2/katina2-24-adhamdeva'),
('katina_v2','katina2-25-parsadra','katina_v2/katina2-25-parsadra'),
('katina_v2','katina2-26-urmiaa','katina_v2/katina2-26-urmiaa'),
('katina_v2','katina2-27-assyranta','katina_v2/katina2-27-assyranta'),
('katina_v2','katina2-28-dare','katina_v2/katina2-28-dare'),
('katina_v2','katina2-29-eprahhat','katina_v2/katina2-29-eprahhat'),
('katina_v2','katina2-30-tagral','katina_v2/katina2-30-tagral'),
('katina_v2','katina2-31-turan','katina_v2/katina2-31-turan'),
('katina_v2','katina2-32-capa','katina_v2/katina2-32-capa'),
('katina_v2','katina2-33-tilki','katina_v2/katina2-33-tilki'),
('katina_v2','katina2-34-cicekler','katina_v2/katina2-34-cicekler'),
('katina_v2','katina2-35-yildizlar','katina_v2/katina2-35-yildizlar'),
('katina_v2','katina2-36-alyans','katina_v2/katina2-36-alyans'),
('katina_v2','katina2-37-dag','katina_v2/katina2-37-dag'),
('katina_v2','katina2-38-yatagan','katina_v2/katina2-38-yatagan'),
('katina_v2','katina2-39-mektup','katina_v2/katina2-39-mektup'),
('katina_v2','katina2-40-agac','katina_v2/katina2-40-agac'),
('katina_v2','katina2-41-yol','katina_v2/katina2-41-yol'),
('katina_v2','katina2-42-gunes','katina_v2/katina2-42-gunes'),
('katina_v2','katina2-43-deve','katina_v2/katina2-43-deve'),
('katina_v2','katina2-44-kalp','katina_v2/katina2-44-kalp'),
('katina_v2','katina2-45-bahceler','katina_v2/katina2-45-bahceler'),
('katina_v2','katina2-46-anahtar','katina_v2/katina2-46-anahtar'),
('katina_v2','katina2-47-kitap','katina_v2/katina2-47-kitap'),
('katina_v2','katina2-48-baykus','katina_v2/katina2-48-baykus'),
('katina_v2','katina2-49-mezar','katina_v2/katina2-49-mezar'),
('katina_v2','katina2-50-yelkenli','katina_v2/katina2-50-yelkenli'),
('katina_v2','katina2-51-nil','katina_v2/katina2-51-nil'),
('katina_v2','katina2-52-afyon','katina_v2/katina2-52-afyon'),
('katina_v2','katina2-53-kiz_cocugu','katina_v2/katina2-53-kiz_cocugu'),
('katina_v2','katina2-54-fareler','katina_v2/katina2-54-fareler'),
('katina_v2','katina2-55-kapi','katina_v2/katina2-55-kapi'),
('katina_v2','katina2-56-kale','katina_v2/katina2-56-kale'),
('katina_v2','katina2-57-samyeli','katina_v2/katina2-57-samyeli'),
('katina_v2','katina2-58-kopek','katina_v2/katina2-58-kopek'),
('katina_v2','katina2-59-ev','katina_v2/katina2-59-ev'),
('katina_v2','katina2-60-hac','katina_v2/katina2-60-hac'),
('katina_v2','katina2-61-bulutlar','katina_v2/katina2-61-bulutlar'),
('katina_v2','katina2-62-ay','katina_v2/katina2-62-ay'),
('katina_v2','katina2-63-yilan','katina_v2/katina2-63-yilan'),
('katina_v2','katina2-64-supurge','katina_v2/katina2-64-supurge'),
('katina_v2','katina2-65-balik','katina_v2/katina2-65-balik') ON CONFLICT DO NOTHING;
CREATE FUNCTION app.make_katina_quote(actor uuid, advisor_code text, card_count integer) RETURNS app.quote
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE q app.quote;
BEGIN
 IF card_count NOT IN (1,3,7) OR card_count IS NULL THEN RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002'; END IF;
 q:=make_quote(actor,'katina',advisor_code);
 UPDATE quote SET katina_count=card_count, amount=amount+CASE card_count WHEN 3 THEN 10 WHEN 7 THEN 20 ELSE 0 END WHERE id=q.id RETURNING * INTO q;
 RETURN q;
END $$;
REVOKE ALL ON FUNCTION app.make_katina_quote(uuid,text,integer) FROM PUBLIC;
CREATE OR REPLACE FUNCTION app.book_quote(actor uuid,quote_key uuid,request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE q app.quote; offer app.offering; booked uuid; rid uuid; free_slot integer;
BEGIN
 SELECT x.* INTO STRICT q FROM quote x JOIN wallet w ON w.id=x.wallet_id WHERE x.id=quote_key AND w.owner_id=actor FOR UPDATE OF w;
 SELECT quote_id INTO booked FROM booking_key WHERE wallet_id=q.wallet_id AND request_key=request;
 IF FOUND AND booked<>quote_key THEN RAISE EXCEPTION 'request_conflict' USING ERRCODE='P1001'; END IF;
 SELECT reading_id INTO rid FROM reservation WHERE quote_id=quote_key;
 IF FOUND THEN RETURN rid; END IF;
 SELECT o.* INTO offer FROM offering o JOIN kind t ON t.code=o.kind WHERE t.enabled AND o.enabled AND o.kind=q.kind AND o.advisor=q.advisor FOR SHARE OF o,t;
 IF NOT FOUND OR q.expires_at<=now() THEN RAISE EXCEPTION 'quote_expired' USING ERRCODE='P1001'; END IF;
 IF q.quota_day IS NOT NULL THEN
   SELECT i INTO free_slot FROM generate_series(1,offer.daily_free_slots) i
   WHERE NOT EXISTS(SELECT FROM free_use WHERE wallet_id=q.wallet_id AND quota=q.kind AND day=q.quota_day AND slot=i) LIMIT 1;
   IF free_slot IS NULL OR q.quota_day<>(now() AT TIME ZONE 'Europe/Istanbul')::date THEN RAISE EXCEPTION 'quota_changed' USING ERRCODE='P1001'; END IF;
   INSERT INTO free_use VALUES(q.wallet_id,q.kind,q.quota_day,free_slot);
   INSERT INTO quota_hold VALUES(q.id,q.wallet_id,q.kind,q.quota_day,free_slot);
 ELSIF q.amount<>offer.amethyst + (CASE q.katina_count WHEN 3 THEN 10 WHEN 7 THEN 20 ELSE 0 END) THEN RAISE EXCEPTION 'price_changed' USING ERRCODE='P1001';
 ELSIF q.amount>0 THEN
   IF (SELECT available FROM wallet WHERE id=q.wallet_id)<q.amount THEN RAISE EXCEPTION 'insufficient_balance' USING ERRCODE='P1001'; END IF;
   PERFORM post_entry(q.wallet_id,q.id,-q.amount,q.amount,'hold');
 END IF;
 INSERT INTO reading(owner_id,kind,advisor,request_key,ready_at) VALUES(actor,q.kind,q.advisor,request,now()+interval '5 minutes') RETURNING id INTO rid;
 INSERT INTO reservation VALUES(q.id,rid,'held');
 INSERT INTO booking_key(wallet_id,request_key,quote_id) VALUES(q.wallet_id,request,q.id);
 INSERT INTO job(reading_id,task,state) VALUES(rid,'generate','queued');
 RETURN rid;
END $$;

CREATE OR REPLACE FUNCTION app.confirm_input(actor uuid, quote_key uuid, request uuid, note text, cards text[]) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE
    k text;
    selected_count integer;
    rid uuid;
    existing uuid;
    deck_name text;
    fingerprint bytea = sha256(convert_to(jsonb_build_array(coalesce(note,''), cards)::text, 'UTF8'));
BEGIN
    SELECT q.kind, q.katina_count INTO STRICT k, selected_count FROM quote q JOIN wallet w ON w.id=q.wallet_id WHERE q.id=quote_key AND w.owner_id=actor FOR UPDATE OF w;
    SELECT b.quote_id INTO existing FROM booking_key b JOIN wallet w ON w.id=b.wallet_id WHERE w.owner_id=actor AND b.request_key=request;
    IF existing = quote_key THEN
        IF NOT EXISTS(SELECT FROM reservation WHERE quote_id=quote_key AND reading_id IS NOT NULL) THEN RETURN NULL; END IF;
        IF (SELECT input_hash FROM booking_key WHERE quote_id=quote_key) IS DISTINCT FROM fingerprint THEN
            RAISE EXCEPTION 'request_conflict' USING ERRCODE='P1001';
        END IF;
        RETURN (SELECT reading_id FROM reservation WHERE quote_id=quote_key);
    END IF;
    IF EXISTS(SELECT FROM reservation WHERE quote_id=quote_key) THEN RAISE EXCEPTION 'already_booked' USING ERRCODE='P1001'; END IF;

    IF length(coalesce(note,'')) > 4000 OR k NOT IN ('tarot','dream','katina','iskambil','angel','numerology') THEN
        RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002';
    END IF;

    IF k IN ('dream','numerology') THEN
        IF trim(coalesce(note,'')) = '' OR cardinality(cards) <> 0 THEN
            RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002';
        END IF;
    ELSE
        deck_name := CASE k
            WHEN 'tarot' THEN 'legacy-tarot'
            WHEN 'katina' THEN CASE WHEN selected_count IS NULL THEN 'katina' ELSE 'katina_v2' END
            WHEN 'iskambil' THEN 'iskambil'
            WHEN 'angel' THEN 'angel'
        END;
        IF cardinality(cards) IS DISTINCT FROM COALESCE(selected_count, 3) OR (SELECT count(*) FROM card WHERE deck = deck_name AND code = ANY(cards)) <> COALESCE(selected_count, 3) THEN
            RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002';
        END IF;
    END IF;

    rid := book_quote(actor, quote_key, request);
    UPDATE booking_key SET input_hash = fingerprint WHERE quote_id = quote_key;
    INSERT INTO reading_input VALUES(rid, coalesce(note, ''));
    IF deck_name IS NOT NULL THEN
        INSERT INTO card_choice SELECT rid, i, deck_name, cards[i] FROM generate_subscripts(cards, 1) i;
    END IF;
    RETURN rid;
END $$;


INSERT INTO app.prompt(kind,version,template) VALUES ('katina',2,'Katina aşk ve ilişki açılımında verilen kartları seçildikleri sırayla oku. Tek kartta sorunun ana temasını açıkla. Üç kartta geçmiş, bugün ve olası yönü yorumla. Yedi kartta sırasıyla konunun özü, kullanıcının duyguları, karşı tarafla ilgili algısı, görünür durum, söylenmeyenler, olası gelişme ve rehberliği ele al. Kart kimliklerini koru, aralarındaki bağlantıları kur. Niyete ve yorumcunun mizacına uygun sıcak, özgün bir dil kullan. Başkasının gerçek duygu veya niyetlerini kesin bilgi gibi sunma; tarih veya sonuç garantisi verme.') ON CONFLICT DO NOTHING;
