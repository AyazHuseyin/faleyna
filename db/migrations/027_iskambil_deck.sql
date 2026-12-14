-- Mevcut kart kodları ve geçmiş yorumlar korunarak dört tam takım tamamlanır.
WITH suits(code) AS (VALUES ('kupa'),('karo'),('maca'),('sinek')),
     ranks(code) AS (VALUES ('asi'),('ikilisi'),('uclu'),('dortlu'),('besli'),('altilisi'),('yedilisi'),('sekizlisi'),('dokuzlusu'),('onlusu'),('valesi'),('kizi'),('papazi'))
INSERT INTO app.asset(key)
SELECT 'iskambil/' || suits.code || '_' || ranks.code FROM suits CROSS JOIN ranks
ON CONFLICT (key) DO NOTHING;
WITH suits(code) AS (VALUES ('kupa'),('karo'),('maca'),('sinek')),
     ranks(code) AS (VALUES ('asi'),('ikilisi'),('uclu'),('dortlu'),('besli'),('altilisi'),('yedilisi'),('sekizlisi'),('dokuzlusu'),('onlusu'),('valesi'),('kizi'),('papazi'))
INSERT INTO app.card(deck,code,asset_key)
SELECT 'iskambil', 'iskambil-' || suits.code || '_' || ranks.code, 'iskambil/' || suits.code || '_' || ranks.code FROM suits CROSS JOIN ranks
ON CONFLICT (deck,code) DO NOTHING;
INSERT INTO app.prompt(kind,version,template) VALUES
('iskambil',2,'Üç iskambil kartını verilen sıra, takım ve değerleriyle yorumla. İlk kartı sorunun arka planı, ikinciyi bugünkü durum, üçüncüyü olası yön ve yapıcı tavsiye olarak ele al. Kupa, karo, maça ve sineğin sembolik temalarını kartların kendi değerleri ve kullanıcının niyetiyle ilişkilendir. Kartlar arasındaki bağlantıyı yorumla. Yorumcu mizacını koru, sıcak ve akıcı Türkçe kullan. Sağlık, yatırım veya gelecek hakkında kesin hüküm ve sonuç garantisi verme. Görülmeyen kişi niyetlerini gerçek olarak sunma.')
ON CONFLICT (kind,version) DO NOTHING;
