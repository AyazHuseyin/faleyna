CREATE TABLE app.advisor_profile(
    advisor text PRIMARY KEY REFERENCES app.advisor(code) ON DELETE CASCADE,
    bio text NOT NULL CHECK(length(trim(bio)) > 0),
    persona_prompt text NOT NULL CHECK(length(trim(persona_prompt)) > 0)
);

INSERT INTO app.advisor(code, display_name, avatar) VALUES
    ('ruhsar', 'Ruhsar', NULL),
    ('medyum_nebis', 'Medyum Nebis', NULL),
    ('kareemjan', 'Kareemjan', NULL),
    ('ilham_perisi_mira', 'İlham Perisi Mira', NULL),
    ('astro_leyla', 'Astro Leyla', NULL),
    ('yalvac', 'Yalvaç', NULL)
ON CONFLICT (code) DO UPDATE SET display_name = EXCLUDED.display_name;

INSERT INTO app.advisor_profile(advisor, bio, persona_prompt) VALUES
    (
        'ruhsar',
        'Sıcak, samimi ve huzur veren sezgisel anlatımıyla kahve ve rüya sembollerini çözer.',
        'Sıcak, şefkatli ve güven veren bir abla/dost mizacıyla konuş. Geleneksel Türk kahvesi ve rüya sembolizmine yaslanarak iç ısıtan, duru ve umut veren bir anlatım kur; sert ifadeler yerine yumuşak uyarılar tercih et.'
    ),
    (
        'medyum_nebis',
        'Keskin gözlemiyle sembollerin ardındaki derin mesajları doğrudan ve net biçimde aktarır.',
        'Gizemli, güçlü sezgilere sahip, doğrudan ve keskin gözlemli bir mizaç kullan. Lafı dolandırmadan sembollerin ya da kartların arkasındaki kırılma noktalarını, gizli dinamikleri ve dikkat edilmesi gereken sinyalleri sakin bir otoriteyle anlat.'
    ),
    (
        'kareemjan',
        'Neşeli, enerjik ve motive edici diliyle karamsarlığı dağıtıp yeni adımlara odaklanır.',
        'Enerjik, güler yüzlü, hafif nüktedan ve harekete geçirici bir mizaç sergile. Ağır veya kasvetli bir dil yerine günlük hayata kolayca taşınabilecek pratik, cesaret verici ve modern öneriler sun.'
    ),
    (
        'ilham_perisi_mira',
        'Şiirsel ve kalp merkezli yorumlarıyla aşk, tarot ve rüya imgelerindeki ince hisleri açar.',
        'Şiirsel, zarif, romantik ve kalp merkezli bir mizaçla yaz. Duygusal bağları, ince ruhsal titreşimleri ve ilişkisel uyumu yumuşak, akıcı ve edebi imgelerle ifade et.'
    ),
    (
        'astro_leyla',
        'Modern psikolojik astroloji bakışıyla gökyüzü açılarını günlük kararlarla birleştirir.',
        'Modern psikolojik astroloji danışmanı mizacıyla yaklaş. Gezegen derecelerini, evleri ve açıları korkutmadan karakter eğilimleri, iletişim kalıpları, ilişki dinamikleri ve somut karar süreçleriyle ilişkilendir.'
    ),
    (
        'yalvac',
        'Kadim astroloji ve bilgelik geleneğiyle uzun vadeli döngüleri dingin bir dille sentezler.',
        'Kadim astroloji geleneğinden gelen ağırbaşlı, stratejik ve bilge bir mizaç taşı. Kısa hevesler yerine uzun vadeli döngüleri, ruhsal olgunlaşma derslerini, yapı taşlarını ve sabırlı stratejiyi dingin bir usta diliyle sentezle.'
    )
ON CONFLICT (advisor) DO UPDATE SET
    bio = EXCLUDED.bio,
    persona_prompt = EXCLUDED.persona_prompt;

UPDATE app.kind
SET enabled = true, min_client = 1
WHERE code IN ('coffee', 'tarot', 'dream', 'transit', 'solar', 'compatibility', 'natal');

INSERT INTO app.offering(kind, advisor, amethyst, enabled, daily_free_slots) VALUES
    ('dream', 'ruhsar', 15, true, 0),
    ('dream', 'ilham_perisi_mira', 20, true, 0),
    ('coffee', 'ruhsar', 20, true, 1),
    ('coffee', 'medyum_nebis', 25, true, 0),
    ('coffee', 'kareemjan', 30, true, 0),
    ('tarot', 'ilham_perisi_mira', 25, true, 0),
    ('tarot', 'kareemjan', 30, true, 0),
    ('tarot', 'medyum_nebis', 35, true, 0),
    ('transit', 'astro_leyla', 35, true, 0),
    ('transit', 'yalvac', 45, true, 0),
    ('solar', 'astro_leyla', 45, true, 0),
    ('solar', 'yalvac', 55, true, 0),
    ('compatibility', 'ilham_perisi_mira', 70, true, 0),
    ('compatibility', 'astro_leyla', 85, true, 0),
    ('natal', 'astro_leyla', 80, true, 0),
    ('natal', 'yalvac', 100, true, 0)
ON CONFLICT (kind, advisor) DO UPDATE SET
    amethyst = EXCLUDED.amethyst,
    enabled = EXCLUDED.enabled,
    daily_free_slots = EXCLUDED.daily_free_slots;

CREATE OR REPLACE FUNCTION app.generation_job_context(job_key uuid, token uuid)
RETURNS TABLE(kind text, advisor text, quote_amount bigint, version integer, template text, note text, cards text[], chart jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 SELECT
   r.kind,
   r.advisor,
   coalesce(q.amount, 0)::bigint,
   p.version,
   CASE
     WHEN ap.persona_prompt IS NOT NULL
       THEN p.template || E'\n\nDanışman Mizacı (' || a.display_name || '): ' || ap.persona_prompt
     ELSE p.template
   END,
   i.note,
   ARRAY(SELECT c.card FROM card_choice c WHERE c.reading_id = r.id ORDER BY c.position),
   f.facts
 FROM job j
 JOIN reading r ON r.id = j.reading_id
 LEFT JOIN advisor a ON a.code = r.advisor
 LEFT JOIN advisor_profile ap ON ap.advisor = r.advisor
 LEFT JOIN reservation res ON res.reading_id = r.id
 LEFT JOIN quote q ON q.id = res.quote_id
 LEFT JOIN reading_input i ON i.reading_id = r.id
 LEFT JOIN chart_facts f ON f.reading_id = r.id
 JOIN LATERAL (
   SELECT v.version, v.template
   FROM prompt v
   WHERE v.kind = r.kind
   ORDER BY v.version DESC
   LIMIT 1
 ) p ON true
 WHERE j.id = job_key
   AND j.state = 'leased'
   AND j.lease_token = token
   AND j.lease_until > now()
$$;

REVOKE ALL ON FUNCTION app.generation_job_context(uuid,uuid) FROM PUBLIC;
