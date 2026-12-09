INSERT INTO app.kind(code, title, enabled, min_client) VALUES
    ('palm', 'El Falı', true, 1),
    ('katina', 'Katina Aşk Falı', true, 1),
    ('iskambil', 'İskambil Falı', true, 1),
    ('angel', 'Melek Kartları', true, 1),
    ('numerology', 'Numeroloji', true, 1),
    ('career_astro', 'Kariyer & Para Astrolojisi', true, 1),
    ('lunar', 'Yeniay & Dolunay Etkisi', true, 1),
    ('karmic', 'Karmik Astroloji', true, 1)
ON CONFLICT (code) DO UPDATE SET
    title = EXCLUDED.title,
    enabled = true,
    min_client = 1;

INSERT INTO app.offering(kind, advisor, amethyst, enabled, daily_free_slots) VALUES
    ('palm', 'ruhsar', 40, true, 0),
    ('palm', 'medyum_nebis', 50, true, 0),
    ('palm', 'yalvac', 60, true, 0),
    ('katina', 'ilham_perisi_mira', 35, true, 0),
    ('katina', 'medyum_nebis', 45, true, 0),
    ('katina', 'ruhsar', 50, true, 0),
    ('iskambil', 'ruhsar', 30, true, 0),
    ('iskambil', 'kareemjan', 35, true, 0),
    ('iskambil', 'medyum_nebis', 40, true, 0),
    ('angel', 'ilham_perisi_mira', 25, true, 0),
    ('angel', 'kareemjan', 35, true, 0),
    ('numerology', 'astro_leyla', 120, true, 0),
    ('numerology', 'yalvac', 150, true, 0),
    ('lunar', 'astro_leyla', 45, true, 0),
    ('lunar', 'ilham_perisi_mira', 60, true, 0),
    ('career_astro', 'astro_leyla', 160, true, 0),
    ('career_astro', 'yalvac', 200, true, 0),
    ('karmic', 'yalvac', 220, true, 0),
    ('karmic', 'astro_leyla', 260, true, 0)
ON CONFLICT (kind, advisor) DO UPDATE SET
    amethyst = EXCLUDED.amethyst,
    enabled = EXCLUDED.enabled,
    daily_free_slots = EXCLUDED.daily_free_slots;

INSERT INTO app.prompt(kind, version, template) VALUES
    ('palm', 1, 'Gönderilen üç avuç içi ve el çizgisi fotoğrafını dikkatle incele. Yalnızca görsellerde seçilen yaşam, akıl, kalp ve kader çizgilerini, tepe noktalarını ve el formunu yorumla; kullanıcının niyeti varsa bağla. Karakter, duygusal bağlar, üretkenlik/kariyer eğilimleri ve yapıcı bir kapanışla 4 akıcı Türkçe paragraf yaz.'),
    ('katina', 1, 'Katina Aşk Destesinden seçilen üç kartın kimliğini ve sırasını kesinlikle değiştirme. Kartları aşk, kalp bağı, karşılıklı niyetler ve yakın dönem ilişki dinamikleri açısından 1., 2. ve 3. pozisyonlarıyla ayrı ayrı yorumla, ardından üçünü duygusal ve zarif bir sentezle birleştir.'),
    ('iskambil', 1, 'İskambil destesinden seçilen üç kartı sırasıyla değerlendir. Kupa, Maça, Karo ve Sinek sembollerinin geleneksel anlamlarını kullanıcının niyetiyle birleştirerek yakın dönem kısmet, iş/para, ilişkiler ve pratik bir tavsiye sunan 4 paragraflık akıcı bir Türkçe yorum yaz.'),
    ('angel', 1, 'Seçilen üç Melek Kartının sırasını ve adını koruyarak ruhsal rehberlik, şifa, sabır ve kalpten gelen destekleyici mesajlar üret. Yumuşak, umut verici ve içsel huzuru güçlendiren 3-4 akıcı Türkçe paragraf yaz.'),
    ('numerology', 1, 'Paylaşılan ad soyad ve doğum tarihi bilgilerine dayanarak Yaşam Yolu Sayısı, Kader/İsim Sayısı ve Kişilik Sayısı temalarını hesaplayıp açıkla. Kişinin güçlü yönlerini, ilişki ve kariyer eğilimlerini, bu dönemin sayı enerjisini ve somut önerileri 4-5 akıcı Türkçe paragrafta yaz.'),
    ('career_astro', 1, 'Verilen doğum haritasındaki Güneş, Satürn, Jüpiter, Merkür yerleşimlerini, 2., 6. ve 10. ev / MC dinamiklerini ve öne çıkan açıları merkeze al. İş, para, mesleki yönelim, güçlü yetenekler ve finansal büyüme zamanlaması üzerine 4 kapsamlı Türkçe paragraf yaz.'),
    ('lunar', 1, 'Verilen doğum haritası verilerini bugünkü/yaklaşan Ay fazı ve Yeniay-Dolunay döngüsüyle ilişkilendir. Bu ay döngüsünün kişinin duygularında, bırakması gereken yüklerde ve yeni niyetlerinde neyi tetiklediğini 3-4 akıcı Türkçe paragrafta anlat.'),
    ('karmic', 1, 'Verilen doğum haritasındaki Ay Düğümleri, Satürn dersleri, Plüton/Chiron temaları ve derin açıları sentezle. Kişinin yaşam amacı, tekrar eden ruhsal kalıpları, aşması gereken sınavları ve şifa/olgunlaşma yolunu bilge ve derinlikli 4-5 Türkçe paragrafta yorumla.')
ON CONFLICT (kind, version) DO UPDATE SET template = EXCLUDED.template;

INSERT INTO app.deck(code) VALUES ('katina'), ('iskambil'), ('angel') ON CONFLICT DO NOTHING;

INSERT INTO app.asset(key) VALUES
    ('katina/gamze'),('katina/saadet'),('katina/alyans'),('katina/kalp'),('katina/ay'),('katina/gunes'),
    ('katina/yildiz'),('katina/mektup'),('katina/anahtar'),('katina/yol'),('katina/kapi'),('katina/ayna'),
    ('katina/golge'),('katina/firtina'),('katina/kugu'),('katina/cicek'),('katina/kopru'),('katina/muhur'),
    ('katina/bedel'),('katina/hazine'),('katina/zaman'),('katina/kader'),('katina/ruya'),('katina/vesile'),
    ('iskambil/kupa_asi'),('iskambil/kupa_kizi'),('iskambil/kupa_papazi'),('iskambil/kupa_valesi'),('iskambil/kupa_onlusu'),('iskambil/kupa_dokuzlusu'),
    ('iskambil/karo_asi'),('iskambil/karo_kizi'),('iskambil/karo_papazi'),('iskambil/karo_valesi'),('iskambil/karo_onlusu'),('iskambil/karo_yedilisi'),
    ('iskambil/maca_asi'),('iskambil/maca_kizi'),('iskambil/maca_papazi'),('iskambil/maca_valesi'),('iskambil/maca_dokuzlusu'),('iskambil/maca_sekizlisi'),
    ('iskambil/sinek_asi'),('iskambil/sinek_kizi'),('iskambil/sinek_papazi'),('iskambil/sinek_valesi'),('iskambil/sinek_onlusu'),('iskambil/sinek_altilisi'),
    ('angel/umut'),('angel/sifa'),('angel/cesaret'),('angel/bolluk'),('angel/ask'),('angel/sabir'),
    ('angel/koruma'),('angel/mucize'),('angel/affetme'),('angel/yenilenme'),('angel/icgoru'),('angel/huzur'),
    ('angel/denge'),('angel/ozgurluk'),('angel/bereket'),('angel/sadakat'),('angel/ilham'),('angel/isik')
ON CONFLICT (key) DO NOTHING;

INSERT INTO app.card(deck, code, asset_key) VALUES
    ('katina', 'katina-01-gamze', 'katina/gamze'),
    ('katina', 'katina-02-saadet', 'katina/saadet'),
    ('katina', 'katina-03-alyans', 'katina/alyans'),
    ('katina', 'katina-04-kalp', 'katina/kalp'),
    ('katina', 'katina-05-ay', 'katina/ay'),
    ('katina', 'katina-06-gunes', 'katina/gunes'),
    ('katina', 'katina-07-yildiz', 'katina/yildiz'),
    ('katina', 'katina-08-mektup', 'katina/mektup'),
    ('katina', 'katina-09-anahtar', 'katina/anahtar'),
    ('katina', 'katina-10-yol', 'katina/yol'),
    ('katina', 'katina-11-kapi', 'katina/kapi'),
    ('katina', 'katina-12-ayna', 'katina/ayna'),
    ('katina', 'katina-13-golge', 'katina/golge'),
    ('katina', 'katina-14-firtina', 'katina/firtina'),
    ('katina', 'katina-15-kugu', 'katina/kugu'),
    ('katina', 'katina-16-cicek', 'katina/cicek'),
    ('katina', 'katina-17-kopru', 'katina/kopru'),
    ('katina', 'katina-18-muhur', 'katina/muhur'),
    ('katina', 'katina-19-bedel', 'katina/bedel'),
    ('katina', 'katina-20-hazine', 'katina/hazine'),
    ('katina', 'katina-21-zaman', 'katina/zaman'),
    ('katina', 'katina-22-kader', 'katina/kader'),
    ('katina', 'katina-23-ruya', 'katina/ruya'),
    ('katina', 'katina-24-vesile', 'katina/vesile'),

    ('iskambil', 'iskambil-kupa_asi', 'iskambil/kupa_asi'),
    ('iskambil', 'iskambil-kupa_kizi', 'iskambil/kupa_kizi'),
    ('iskambil', 'iskambil-kupa_papazi', 'iskambil/kupa_papazi'),
    ('iskambil', 'iskambil-kupa_valesi', 'iskambil/kupa_valesi'),
    ('iskambil', 'iskambil-kupa_onlusu', 'iskambil/kupa_onlusu'),
    ('iskambil', 'iskambil-kupa_dokuzlusu', 'iskambil/kupa_dokuzlusu'),
    ('iskambil', 'iskambil-karo_asi', 'iskambil/karo_asi'),
    ('iskambil', 'iskambil-karo_kizi', 'iskambil/karo_kizi'),
    ('iskambil', 'iskambil-karo_papazi', 'iskambil/karo_papazi'),
    ('iskambil', 'iskambil-karo_valesi', 'iskambil/karo_valesi'),
    ('iskambil', 'iskambil-karo_onlusu', 'iskambil/karo_onlusu'),
    ('iskambil', 'iskambil-karo_yedilisi', 'iskambil/karo_yedilisi'),
    ('iskambil', 'iskambil-maca_asi', 'iskambil/maca_asi'),
    ('iskambil', 'iskambil-maca_kizi', 'iskambil/maca_kizi'),
    ('iskambil', 'iskambil-maca_papazi', 'iskambil/maca_papazi'),
    ('iskambil', 'iskambil-maca_valesi', 'iskambil/maca_valesi'),
    ('iskambil', 'iskambil-maca_dokuzlusu', 'iskambil/maca_dokuzlusu'),
    ('iskambil', 'iskambil-maca_sekizlisi', 'iskambil/maca_sekizlisi'),
    ('iskambil', 'iskambil-sinek_asi', 'iskambil/sinek_asi'),
    ('iskambil', 'iskambil-sinek_kizi', 'iskambil/sinek_kizi'),
    ('iskambil', 'iskambil-sinek_papazi', 'iskambil/sinek_papazi'),
    ('iskambil', 'iskambil-sinek_valesi', 'iskambil/sinek_valesi'),
    ('iskambil', 'iskambil-sinek_onlusu', 'iskambil/sinek_onlusu'),
    ('iskambil', 'iskambil-sinek_altilisi', 'iskambil/sinek_altilisi'),

    ('angel', 'angel-01-umut', 'angel/umut'),
    ('angel', 'angel-02-sifa', 'angel/sifa'),
    ('angel', 'angel-03-cesaret', 'angel/cesaret'),
    ('angel', 'angel-04-bolluk', 'angel/bolluk'),
    ('angel', 'angel-05-ask', 'angel/ask'),
    ('angel', 'angel-06-sabir', 'angel/sabir'),
    ('angel', 'angel-07-koruma', 'angel/koruma'),
    ('angel', 'angel-08-mucize', 'angel/mucize'),
    ('angel', 'angel-09-affetme', 'angel/affetme'),
    ('angel', 'angel-10-yenilenme', 'angel/yenilenme'),
    ('angel', 'angel-11-icgoru', 'angel/icgoru'),
    ('angel', 'angel-12-huzur', 'angel/huzur'),
    ('angel', 'angel-13-denge', 'angel/denge'),
    ('angel', 'angel-14-ozgurluk', 'angel/ozgurluk'),
    ('angel', 'angel-15-bereket', 'angel/bereket'),
    ('angel', 'angel-16-sadakat', 'angel/sadakat'),
    ('angel', 'angel-17-ilham', 'angel/ilham'),
    ('angel', 'angel-18-isik', 'angel/isik')
ON CONFLICT (deck, code) DO NOTHING;

CREATE OR REPLACE FUNCTION app.confirm_coffee(actor uuid, quote_key uuid, request uuid, note text, p1 bytea, p2 bytea, p3 bytea) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE w uuid; prior uuid; rid uuid;
        fingerprint bytea=sha256(convert_to(coalesce(note,''),'UTF8')||sha256(coalesce(p1,''::bytea))||sha256(coalesce(p2,''::bytea))||sha256(coalesce(p3,''::bytea)));
BEGIN
 SELECT q.wallet_id INTO STRICT w FROM quote q JOIN wallet a ON a.id=q.wallet_id
 WHERE q.id=quote_key AND q.kind IN ('coffee','palm') AND a.owner_id=actor FOR UPDATE OF a;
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

CREATE OR REPLACE FUNCTION app.confirm_chart(actor uuid, quote_key uuid, request uuid, chart jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE w uuid; prior uuid; rid uuid; fingerprint bytea=sha256(convert_to(chart::text,'UTF8'));
BEGIN
 SELECT q.wallet_id INTO STRICT w FROM quote q JOIN wallet a ON a.id=q.wallet_id
 WHERE q.id=quote_key AND q.kind IN ('natal','solar','transit','compatibility','career_astro','lunar','karmic') AND a.owner_id=actor FOR UPDATE OF a;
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

CREATE OR REPLACE FUNCTION app.confirm_input(actor uuid, quote_key uuid, request uuid, note text, cards text[]) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE
    k text;
    rid uuid;
    existing uuid;
    deck_name text;
    fingerprint bytea = sha256(convert_to(jsonb_build_array(coalesce(note,''), cards)::text, 'UTF8'));
BEGIN
    SELECT q.kind INTO STRICT k FROM quote q JOIN wallet w ON w.id=q.wallet_id WHERE q.id=quote_key AND w.owner_id=actor FOR UPDATE OF w;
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
            WHEN 'katina' THEN 'katina'
            WHEN 'iskambil' THEN 'iskambil'
            WHEN 'angel' THEN 'angel'
        END;
        IF cardinality(cards) <> 3 OR (SELECT count(*) FROM card WHERE deck = deck_name AND code = ANY(cards)) <> 3 THEN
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

-- Daily Check-in Streak (1-6 day: +2 Ametist, 7th day: +10 Ametist)
CREATE TABLE app.daily_checkin(
    account_id uuid PRIMARY KEY REFERENCES app.account ON DELETE CASCADE,
    last_day date NOT NULL,
    streak integer NOT NULL DEFAULT 1,
    total_claims integer NOT NULL DEFAULT 1,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION app.get_daily_checkin_status(actor uuid, at_time timestamptz)
RETURNS TABLE(claimed_today boolean, streak integer, next_reward bigint, last_day date)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE
    today date = (at_time AT TIME ZONE 'Europe/Istanbul')::date;
    rec app.daily_checkin%ROWTYPE;
    effective_streak integer;
BEGIN
    SELECT * INTO rec FROM daily_checkin c WHERE c.account_id = actor;
    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 0, 2::bigint, NULL::date;
        RETURN;
    END IF;
    IF rec.last_day = today THEN
        RETURN QUERY SELECT true, rec.streak, CASE WHEN (rec.streak % 7) = 6 THEN 10::bigint ELSE 2::bigint END, rec.last_day;
    ELSIF rec.last_day = today - 1 THEN
        effective_streak := rec.streak;
        RETURN QUERY SELECT false, effective_streak, CASE WHEN ((effective_streak + 1) % 7) = 0 THEN 10::bigint ELSE 2::bigint END, rec.last_day;
    ELSE
        RETURN QUERY SELECT false, 0, 2::bigint, rec.last_day;
    END IF;
END $$;
REVOKE ALL ON FUNCTION app.get_daily_checkin_status(uuid, timestamptz) FROM PUBLIC;

CREATE FUNCTION app.claim_daily_checkin(actor uuid, at_time timestamptz)
RETURNS TABLE(claimed boolean, streak integer, reward bigint, available bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE
    today date = (at_time AT TIME ZONE 'Europe/Istanbul')::date;
    rec app.daily_checkin%ROWTYPE;
    new_streak integer;
    rew bigint;
    w uuid;
    op uuid = gen_random_uuid();
    avail bigint;
BEGIN
    SELECT id INTO STRICT w FROM wallet WHERE owner_id = actor FOR UPDATE;
    SELECT * INTO rec FROM daily_checkin c WHERE c.account_id = actor FOR UPDATE;
    IF FOUND AND rec.last_day = today THEN
        SELECT p.available INTO avail FROM get_profile(actor) p;
        RETURN QUERY SELECT false, rec.streak, 0::bigint, COALESCE(avail, 0::bigint);
        RETURN;
    END IF;

    IF FOUND AND rec.last_day = today - 1 THEN
        new_streak := rec.streak + 1;
    ELSE
        new_streak := 1;
    END IF;

    rew := CASE WHEN (new_streak % 7) = 0 THEN 10::bigint ELSE 2::bigint END;
    INSERT INTO daily_checkin(account_id, last_day, streak, total_claims, updated_at)
    VALUES (actor, today, new_streak, 1, now())
    ON CONFLICT (account_id) DO UPDATE
    SET last_day = EXCLUDED.last_day,
        streak = EXCLUDED.streak,
        total_claims = daily_checkin.total_claims + 1,
        updated_at = now();

    PERFORM post_entry(w, op, rew, 0, 'daily_checkin');
    SELECT p.available INTO avail FROM get_profile(actor) p;
    RETURN QUERY SELECT true, new_streak, rew, COALESCE(avail, 0::bigint);
END $$;
REVOKE ALL ON FUNCTION app.claim_daily_checkin(uuid, timestamptz) FROM PUBLIC;

-- Pendulum (Evet / Hayır Sarkacı: 1 free/day)
CREATE TABLE app.pendulum_draw(
    actor_key text NOT NULL,
    day date NOT NULL,
    draw_count integer NOT NULL DEFAULT 0,
    PRIMARY KEY(actor_key, day)
);

CREATE FUNCTION app.consume_pendulum_free(p_actor_key text, at_time timestamptz)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE
    today date = (at_time AT TIME ZONE 'Europe/Istanbul')::date;
    cnt integer;
BEGIN
    INSERT INTO pendulum_draw(actor_key, day, draw_count)
    VALUES (p_actor_key, today, 0)
    ON CONFLICT (actor_key, day) DO NOTHING;

    UPDATE pendulum_draw AS p
    SET draw_count = p.draw_count + 1
    WHERE p.actor_key = p_actor_key AND p.day = today AND p.draw_count < 1
    RETURNING p.draw_count INTO cnt;

    RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION app.consume_pendulum_free(text, timestamptz) FROM PUBLIC;

-- Dream Symbol Dictionary (Free)
CREATE TABLE app.dream_symbol(
    slug text PRIMARY KEY,
    title text NOT NULL,
    summary text NOT NULL,
    keywords text NOT NULL DEFAULT ''
);

INSERT INTO app.dream_symbol(slug, title, summary, keywords) VALUES
    ('yilan', 'Yılan Görmek', 'Dönüşüm, gizli bir gerilim ya da çevrendeki dikkat gerektiren bir kişiyi simgeler. Yılan senden uzaklaşıyorsa bir endişenin dağılacağına işaret eder.', 'yilan surungen korku dusman sifa'),
    ('su', 'Su / Deniz Görmek', 'Duygusal akış, arınma ve iç huzurla bağlantılıdır. Berrak su ferahlığa ve berekete, dalgalı su ise bastırılmış hislerin yüzeye çıkmasına işaret eder.', 'su deniz nehir gol sel berrak'),
    ('dis-dusmesi', 'Diş Düşmesi', 'Kontrol kaybı hissi, ertelenmiş bir karar veya yakın çevrede yaşanacak önemli bir değişim öncesi duyulan kaygıyı yansıtır.', 'dis kirilmasi dusmesi agiz'),
    ('ucmak', 'Uçmak', 'Özgürleşme arzusu, üzerindeki yüklerden kurtulma ve yeni bir bakış açısı kazanma dönemine girdiğini gösterir.', 'ucmak kanat gokyuzu yuksek'),
    ('altin', 'Altın / Mücevher', 'Değer görme, emeklerinin karşılığını alma, özgüven artışı ve maddi-manevi kıymetli bir haber anlamı taşır.', 'altin bilezik yuzuk kolye para'),
    ('bebek', 'Bebek Görmek', 'Yeni bir başlangıç, saf bir niyet, büyümekte olan bir proje veya kalbine doğacak taze bir umudu simgeler.', 'bebek cocuk dogum'),
    ('araba', 'Araba Sürmek', 'Hayatının direksiyonunu ne kadar elinde tuttuğunu gösterir. Rahat sürüş kontrollü ilerleyişe, fren tutmaması ise acele kararlara dikkat çeker.', 'araba arac yol kaza direksiyon'),
    ('ev', 'Ev / Yeni Ev', 'Kendi iç dünyanı, güven alanını ve aile düzenini simgeler. Aydınlık ve geniş bir ev içsel ferahlığa ve yeni bir düzene işaret eder.', 'ev oda kapi tasinma'),
    ('kopek', 'Köpek Görmek', 'Sadakat, dostluk ve koruyuculuk sembolüdür. Sakin bir köpek güvenilir bir desteği, havlayan köpek ise sınırlarını koruman gerektiğini anlatır.', 'kopek dost sadakat'),
    ('kedi', 'Kedi Görmek', 'Sezgi, bağımsızlık ve gizemli durumları temsil eder. Kendi iç sesine daha çok güvenmen gereken bir sürece işaret eder.', 'kedi yavru sezgi'),
    ('yagmur', 'Yağmur Yağması', 'Ruhsal tazelenme, bereket ve birikmiş duyguların yumuşayarak çözülmesi anlamına gelir.', 'yagmur firtina islanmak'),
    ('aglamak', 'Rüyada Ağlamak', 'Gerçek hayatta birikmiş stresin boşalmasına, kalbinin hafiflemesine ve ardından gelecek güzel bir habere yorulur.', 'aglamak gozyasi uzuntu'),
    ('olum', 'Ölüm Görmek', 'Çoğu zaman eski bir dönemin kapanıp tamamen yeni bir sayfanın açılmasını simgeler; fiziksel değil sembolik bir yenilenmedir.', 'olum cenaze mezar'),
    ('dugun', 'Düğün / Nişan', 'Yeni bir anlaşma, uyum, kalabalık bir sevinç veya iki farklı alanın hayatında birleşmesini ifade eder.', 'dugun gelinlik nikah'),
    ('para', 'Para Bulmak / Saymak', 'Maddi fırsatlar kadar kendi öz değerini ve harcadığın emeğin karşılığını sorguladığın bir dönemi gösterir.', 'para kagit bozuk zengin'),
    ('ayakkabi', 'Ayakkabı Görmek', 'Yaklaşan bir yolculuk, iş veya ilişki yolunda atacağın yeni bir adımı ve hayatındaki uyumu simgeler.', 'ayakkabi bot terlik yurumek'),
    ('sac', 'Saç Kesmek / Taramak', 'Düşüncelerini toparlama, eski bir yükü geride bırakma ve imaj/karar tazeleme ihtiyacını anlatır.', 'sac kesmek uzun dokulme'),
    ('ates', 'Ateş / Yangın', 'Güçlü tutku, öfke ya da hızlı dönüşüm enerjisidir. Kontrollü ateş yaratıcılığı, büyüyen ateş ise sabır sınavını gösterir.', 'ates yangin alev duman'),
    ('anahtar', 'Anahtar Bulmak', 'Çözümsüz görünen bir kapının açılacağına, eline geçecek yeni bir bilgiye veya fırsata işaret eder.', 'anahtar kilit kapi'),
    ('yol', 'Uzun Yol / Merdiven', 'Hayatındaki yön arayışını, kariyer veya kişisel gelişimde adım adım yükselişi simgeler.', 'yol merdiven asansor yurumek'),
    ('kopru', 'Köprüden Geçmek', 'İki dönem arasındaki geçişi, kararsızlıktan netliğe adım atmayı ve önemli bir eşiği aşmayı temsil eder.', 'kopru nehir gecis'),
    ('balik', 'Balık Görmek', 'Bereket, kısmet, beklenmedik bir kazanç ve kalbini sevindirecek temiz bir haberin habercisidir.', 'balik deniz kismet'),
    ('kus', 'Kuş Görmek', 'Haberci, özgürlük ve uzaklardan gelecek güzel bir mesaj anlamına gelir.', 'kus guvercin kanat'),
    ('at', 'At Görmek', 'Güç, asalet, hızlanan işler ve muradına doğru kararlı bir ilerleyişi simgeler.', 'at beyaz siyah kosmak'),
    ('kar', 'Kar Yağması', 'Zihnindeki karmaşanın durulması, temiz bir başlangıç ve sessiz bir huzur dönemine işaret eder.', 'kar kis soguk beyaz'),
    ('deprem', 'Deprem Görmek', 'Hayatında köklü bir alışkanlığın veya düzenin sarsılarak yerini daha sağlam bir yapıya bırakacağını gösterir.', 'deprem sarsinti bina'),
    ('sinav', 'Sınava Girmek', 'Kendini yetersiz hissettiğin ya da bir konuda onay beklediğin içsel bir sorumluluk duygusunu yansıtır.', 'sinav okul ders kalem'),
    ('cicek', 'Çiçek / Bahçe', 'Sevgi, incelik, kalbinin açılması ve emeğinin güzel sonuçlar vermesini simgeler.', 'cicek gul bahce'),
    ('ekmek', 'Ekmek / Sofra', 'Ev içi bereket, paylaşım, temel güven duygusu ve alın teriyle gelen kazanç demektir.', 'ekmek yemek sofra sut'),
    ('ay-gunes', 'Ay ve Güneş Görmek', 'İçsel sezgiyle dışsal başarının dengelenmesine, aile veya kariyerde parlayan bir döneme işaret eder.', 'ay gunes yildiz gokyuzu')
ON CONFLICT (slug) DO UPDATE SET
    title = EXCLUDED.title,
    summary = EXCLUDED.summary,
    keywords = EXCLUDED.keywords;

CREATE FUNCTION app.search_dream_symbols(q text)
RETURNS TABLE(slug text, title text, summary text)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT d.slug, d.title, d.summary
    FROM dream_symbol d
    WHERE nullif(trim(coalesce(q, '')), '') IS NULL
       OR d.title ILIKE '%' || trim(q) || '%'
       OR d.summary ILIKE '%' || trim(q) || '%'
       OR d.keywords ILIKE '%' || trim(q) || '%'
    ORDER BY d.title
    LIMIT 30;
$$;
REVOKE ALL ON FUNCTION app.search_dream_symbols(text) FROM PUBLIC;

CREATE FUNCTION app.get_cached_daily_content(k text, d date, lang text)
RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT body FROM daily_content WHERE kind = k AND day = d AND locale = lang;
$$;
REVOKE ALL ON FUNCTION app.get_cached_daily_content(text, date, text) FROM PUBLIC;
