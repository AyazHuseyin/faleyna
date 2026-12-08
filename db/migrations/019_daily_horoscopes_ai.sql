CREATE FUNCTION app.missing_daily_horoscopes(d date)
RETURNS TABLE(kind text)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT s.kind
    FROM unnest(ARRAY[
        'koc','boga','ikizler','yengec','aslan','basak',
        'terazi','akrep','yay','oglak','kova','balik'
    ]) AS s(kind)
    WHERE NOT EXISTS (
        SELECT 1
        FROM daily_content c
        WHERE c.kind = s.kind
          AND c.day = d
          AND c.locale = 'tr'
          AND length(c.body) >= 220
    );
$$;
REVOKE ALL ON FUNCTION app.missing_daily_horoscopes(date) FROM PUBLIC;

CREATE FUNCTION app.upsert_daily_content(k text, d date, lang text, content text)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    INSERT INTO daily_content(kind, day, locale, body)
    VALUES (k, d, lang, content)
    ON CONFLICT (kind, day, locale) DO UPDATE
    SET body = EXCLUDED.body;
$$;
REVOKE ALL ON FUNCTION app.upsert_daily_content(text,date,text,text) FROM PUBLIC;

DELETE FROM app.daily_content
WHERE kind <> 'intention'
  AND length(body) < 220;
