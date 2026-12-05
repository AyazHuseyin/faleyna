CREATE TABLE app.daily_editorial (
    kind text NOT NULL, locale text NOT NULL, position integer NOT NULL,
    body text NOT NULL CHECK(length(trim(body))>0), PRIMARY KEY(kind,locale,position)
);
INSERT INTO app.daily_editorial VALUES
('intention','tr',0,'Bugün kendime acele etmeden başlayacak zaman veriyorum.'),
('intention','tr',1,'Bugün merak ettiğim bir sorunun peşinden gidiyorum.'),
('intention','tr',2,'Bugün küçük bir adımı tamamlamak bana yeter.'),
('intention','tr',3,'Bugün kendimi dinlemek için bir ara veriyorum.'),
('koc','tr',0,'Bir işe başlamadan önce neyi tamamlamak istediğini kendine sor.'),
('koc','tr',1,'Aklına ilk gelen çözümün yanına ikinci bir seçenek yaz.'),
('boga','tr',0,'Sevdiğin bir alışkanlığa bugün biraz daha zaman ayır.'),
('boga','tr',1,'Çalışma alanında işini kolaylaştıracak küçük bir değişiklik dene.'),
('ikizler','tr',0,'Aklındaki iki sorudan birini seçip yanıtını dikkatle dinle.'),
('ikizler','tr',1,'Uzun bir konuşmada duyduğun önemli bir cümleyi not et.'),
('yengec','tr',0,'Kendini evinde hissettiren bir ayrıntıyı fark et.'),
('yengec','tr',1,'Bir yakınını aramak istiyorsan ona uygun bir zaman sor.'),
('aslan','tr',0,'Ürettiğin bir şeyin en çok hangi ayrıntısını sevdiğini düşün.'),
('aslan','tr',1,'Birlikte çalıştığın birinin katkısını görünür kıl.'),
('basak','tr',0,'Listende çok küçük göründüğü için ertelediğin bir işi seç.'),
('basak','tr',1,'Bugün yeterince iyi bulduğun bir sonucu olduğu gibi bırak.'),
('terazi','tr',0,'Bir kararda kendi isteğini de seçeneklerin arasına yaz.'),
('terazi','tr',1,'Ortak plan yaparken diğer kişinin önceliğini dinle.'),
('akrep','tr',0,'Sakince düşünmek istediğin konuya kısa bir ara ver.'),
('akrep','tr',1,'Güvendiğin biriyle paylaşmaya hazır olduğun kadarını anlat.'),
('yay','tr',0,'Merak ettiğin bir yer hakkında yeni bir ayrıntı öğren.'),
('yay','tr',1,'Bugünkü yoluna daha önce dikkat etmediğin bir durak ekle.'),
('oglak','tr',0,'Uzun vadeli hedefini bu hafta atılacak küçük bir adıma böl.'),
('oglak','tr',1,'Sorumluluklarının arasına dinlenmek için de zaman koy.'),
('kova','tr',0,'Bir fikrini denemek için küçük ve geri alınabilir bir yol bul.'),
('kova','tr',1,'Bir arkadaşının aynı soruna nasıl yaklaştığını sor.'),
('balik','tr',0,'Aklında kalan bir görüntüyü birkaç kelimeyle tarif et.'),
('balik','tr',1,'Duygularına yer açmak için sevdiğin bir şarkıya zaman ayır.');

CREATE FUNCTION app.daily_message(k text, lang text, at_time timestamptz)
RETURNS TABLE(day date, body text, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE today date=(at_time AT TIME ZONE 'Europe/Istanbul')::date;
BEGIN
    INSERT INTO daily_content(kind,day,locale,body)
    SELECT k,today,lang,e.body FROM daily_editorial e WHERE e.kind=k AND e.locale=lang
    ORDER BY e.position LIMIT 1 OFFSET (
        SELECT mod(today-date '2000-01-01',greatest(count(*)::int,1)) FROM daily_editorial
        WHERE kind=k AND locale=lang
    ) ON CONFLICT DO NOTHING;
    RETURN QUERY SELECT today,d.body,((today+1)::timestamp AT TIME ZONE 'Europe/Istanbul')
        FROM daily_content d WHERE d.kind=k AND d.locale=lang AND d.day=today;
END $$;
REVOKE ALL ON FUNCTION app.daily_message(text,text,timestamptz) FROM PUBLIC;
