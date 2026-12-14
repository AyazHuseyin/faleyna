-- 036: Doğal niyet yedekleri, somut/kaynağa dayalı fal istemleri, kısa günlük AI temizliği ve kişiselleştirilmiş bildirim bağlamı.

DELETE FROM app.daily_editorial WHERE kind = 'intention' AND locale = 'tr';
INSERT INTO app.daily_editorial(kind, locale, position, body) VALUES
('intention', 'tr', 0, 'Bugün her işe yetişmeye çalışmak yerine en önemli bir işimi sakince bitirmeyi seçiyorum.'),
('intention', 'tr', 1, 'Bugün sevdiğim birine nasıl olduğunu gerçekten merak ederek kısa bir mesaj atıyorum.'),
('intention', 'tr', 2, 'Kendime karşı sabırsızlandığım anlarda biraz nefes alıp tempoyu düşürmeye izin veriyorum.'),
('intention', 'tr', 3, 'Bugün cevabını bilmediğim konular için hemen kaygılanmak yerine akışı izleyip günümü yaşıyorum.'),
('intention', 'tr', 4, 'İçimden geçeni kırmadan ama net bir dille söyleyebileceğim samimi bir alan açıyorum.'),
('intention', 'tr', 5, 'Bugün ertelediğim küçük bir dağınıklığı ya da işi toparlayıp kendime rahat bir akşam bırakıyorum.'),
('intention', 'tr', 6, 'Kendimi başkalarının hızıyla kıyaslamadan bugün attığım kendi adımıma değer veriyorum.'),
('intention', 'tr', 7, 'Yorulduğumda bunu görmezden gelmeyip kısa bir kahve ya da sessizlik molası alıyorum.'),
('intention', 'tr', 8, 'Bugün bir konuşmada hemen cevap hazırlamak yerine karşımdakini gerçekten dinlemeyi deniyorum.'),
('intention', 'tr', 9, 'Eski bir kırgınlığı bugünün omuzlarına yüklemeden önümdeki ana yer açıyorum.'),
('intention', 'tr', 10, 'Zorlandığım yerde tek başıma yüklenmek yerine güvendiğim birinden fikir istemeye açık kalıyorum.'),
('intention', 'tr', 11, 'Gün biterken eksik kalanlara takılmadan bugün iyi götürdüğüm küçük bir şeyi fark ediyorum.');

CREATE OR REPLACE FUNCTION app.enqueue_daily_ai(p_kind text, p_param text, p_locale text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE req_id uuid;
BEGIN
    DELETE FROM daily_ai_request
    WHERE created_at < now() - interval '10 minutes'
       OR (status <> 'pending' AND completed_at IS NOT NULL AND completed_at < now() - interval '2 minutes');
    INSERT INTO daily_ai_request(kind, param, locale)
    VALUES (p_kind, COALESCE(p_param, ''), COALESCE(p_locale, 'tr'))
    RETURNING id INTO req_id;
    PERFORM pg_notify('daily_ai_req', req_id::text);
    RETURN req_id;
END $$;
REVOKE ALL ON FUNCTION app.enqueue_daily_ai(text, text, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION app.reading_push_context(p_reading_id uuid)
RETURNS TABLE(kind text, advisor_name text)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT r.kind, a.display_name
    FROM reading r
    LEFT JOIN advisor a ON a.code = r.advisor
    WHERE r.id = p_reading_id;
$$;
REVOKE ALL ON FUNCTION app.reading_push_context(uuid) FROM PUBLIC;

INSERT INTO app.prompt(kind, version, template) VALUES
('coffee', 3, 'Türk kahvesi fincan ve tabak geleneğine dayanarak yalnızca gönderilen üç fotoğrafta gerçekten seçilebilen şekilleri, telve dağılımını ve kabarcık/çizgi yönlerini tarif et. Fincanı bölerek ilerle: ağız/kenar yakın gündem ve dışarıdan gelecek haberler, orta gövde gelişen olaylar, dip/taban içsel duygular ve kök sebepler, tabak ise hane ve yakın çevre akışıdır. Seçtiğin her belirgin şeklin adını, fincandaki yerini ve geleneksel anlamını söyle; birbirine yakın şekillerin ortak hikayesini kur (örneğin bir yolun yanındaki kuş habere, anahtarın yanındaki kapı açılacak bir fırsata işaret edebilir). Görülmeyen sembol uydurma, belirsiz karartıyı zorlama; gördüklerini kullanıcının niyeti ve günlük hayatından somut tavsiye/dikkat noktalarıyla 4 akıcı Türkçe paragrafta anlat.'),
('palm', 2, 'Geleneksel el falı (palmistry) ilkelerine göre yalnızca gönderilen fotoğrafta gerçekten görülebilen çizgileri ve avuç tepelerini adıyla ve konumuyla yorumla: parmakların hemen altındaki kalp çizgisi (duygusal ifade, beklentiler ve bağ kurma biçimi), onun altındaki baş/akıl çizgisi (karar alma, odak ve düşünce tarzı), başparmağın etrafını saran yaşam çizgisi (canlılık, tempo ve rutinlere dayanıklılık; ASLA ömür süresi iddiası kurma) ve seçilebiliyorsa avuç ortasından yükselen kader çizgisi (iş/sorumluluk yönelimi). Her görünür çizginin derinliğini, kıvrımını veya çatallanmasını tarif ederek günlük ilişkiler ve iş hayatından somut örnekler ve dikkat noktaları çıkar. Fotoğrafta ışık veya odak yüzünden ince detaylar seçilemiyorsa bunu dürüstçe belirt ve yalnızca seçilebilen ana hatlara odaklan; görünmeyen çizgi uydurma, tıbbi tanı ya da kesin gelecek hükmü verme. Yorumu 4 akıcı Türkçe paragraf olarak yaz.'),
('tarot', 3, 'Seçilen üç tarot kartının adını ve sırasını kesinlikle değiştirme; seçilmeyen kart ekleme. Yorumda her bir kartı sırasıyla ele al: 1. Kart (mevcut durum ve içsel arka plan), 2. Kart (karşılaşılan dinamik, fırsat veya zorluk), 3. Kart (olası yön ve somut tavsiye). Her kart için yalnızca yüzeysel övgü veya yuvarlak sözler yazma; kartın geleneksel sembolizmini açıkla, diğer iki kartla nasıl konuştuğunu veya gerilim oluşturduğunu göster ve kullanıcının niyetine göre günlük hayatta ne yapıp neye dikkat edebileceğini somutlaştır. Yorumcu mizacını koruyarak 4-5 akıcı Türkçe paragraf yaz.'),
('katina', 3, 'Katina Aşk Destesinden seçilen kartları verilen sırayla ve kimliklerini bozmadan yorumla. Tek kartta meselenin özünü; üç kartta geçmiş, şimdi ve yakın yönü; yedi kartta konunun kalbi, kullanıcının duyguları, karşı tarafla ilgili algısı, görünür gerçeklik, konuşulmayan etken, olası gelişme ve rehberliği adım adım açıkla. Her kartın sembolünü ve ismini an, kartların birbirine yaptığı etkiyi sentezle ve ilişki/iletişim için günlük hayattan uygulanabilir dikkat noktaları sun. Başkasının kesin niyetini okuyormuş gibi konuşma, tarih veya garanti verme.'),
('iskambil', 3, 'Seçilen üç iskambil kartını verilen sıra, takım (Kupa=duygular/yuva, Karo=para/gündem/haber, Maça=sınav/karar/keskinlik, Sinek=emek/iş/hareket) ve sayısal/figür değerleriyle tek tek adlandırarak yorumla. 1. kart arka planı, 2. kart bugünkü tabloyu, 3. kart yakın akış ve pratik tavsiyeyi göstersin. Kartların birbirini nasıl desteklediğini veya dengelediğini gösterip kullanıcının niyetine göre iş, para ve ilişkilerde dikkat edilecek somut noktalar ver.'),
('angel', 3, 'Seçilen üç Melek Kartını kendi özgün adı ve sırasıyla yorumla. 1. kart şu an ruhunu saran temayı, 2. kart kalbine ve zihnine iyi gelecek yaklaşımı, 3. kart bugün veya bu hafta atabileceğin küçük ama somut adımı göstersin. Kartlar arasındaki bağı kur, klişe teselli cümleleri yerine kullanıcının niyetine dokunan gerçekçi öz bakım ve iletişim önerileri ver; şifayı tıbbi tanı/tedavi anlamında kullanma.'),
('numerology', 2, 'Girdideki "numerology" alanında sunucu tarafından Pisagor ekolüne ve Türkçe harf değerlerine göre hesaplanmış kesin sayılar (Yaşam Yolu / lifePath, Kader-İfade / destiny, Ruh Güdüsü / soulUrge, Kişilik / personality ve Kişisel Yıl / personalYear) verilmiştir. KESİNLİKLE kendi kendine başka sayı hesaplama veya sayıları değiştirme; yalnızca verilen bu hesaplanmış sayıları adıyla ve değeriyle kullan. Her bir sayının geleneksel numeroloji anlamını açıkla, bu sayıların birbiriyle uyumunu ya da içsel zıtlığını (örneğin iç arzu ile dış imaj veya kişisel yıl enerjisi arasındaki ilişkiyi) somutlaştır ve danışanın günlük yaşam, iş ve ilişkilerinde işine yarayacak net öneriler sun. Yorumu sembolik ve farkındalık odaklı tut; bilimsel teşhis veya kesin kehanet iddiasında bulunma. Danışman mizacını koruyarak 4-5 akıcı Türkçe paragraf yaz.'),
('dream', 3, 'Kullanıcının rüya metnindeki her somut nesneyi, mekanı, rengi/atmosferi, kişiyi ve duygu geçişini tek tek alıntılayarak sembolik bağlama oturt. Her duruma uyan genel geçer rüya kalıpları yerine rüyanın başı, dönüm noktası ve uyanış hissi arasındaki bağlantıyı yorumla; kullanıcının gündelik ruh hali ve ilişkileriyle ilgili düşündürücü ama ayakları yere basan somut bir farkındalık sorusu ve öneri sun.'),
('natal', 3, 'Verilen hesaplanmış tropikal gezegen yerleşimlerini, derecelerini, Varsa Yükselen ve Tam Burç evlerini ve hesaplanan açı listesini (Aspects & Orb) tek tek adlandırarak sentezle. "approximate=true" ise kesinlikle Yükselen veya ev yorumu yapma. Güneş-Ay-(varsa)Yükselen omurgasını Merkür/Venüs/Mars ve öne çıkan açılarla bağlayıp kişinin günlük kararlarında, ilişkilerinde ve iş yaklaşımında nasıl çalıştığını somut örneklerle 4-5 akıcı paragrafta anlat.'),
('solar', 3, 'Verilen Güneş Dönüşü anındaki hesaplanmış Yükselen, Tam Burç ev yerleşimleri, gezegen burç/derece konumları ve açılarla sınırlı kal. Teknik listeyi tek tek tekrarlamak yerine yılın ana odağını, duygusal ihtiyacını, üretkenlik/ilişki alanlarını ve dikkat gerektiren sert açıları somut yaşam kararlarıyla bağlayarak yorumla.'),
('transit', 3, 'Verilen tarih aralığındaki örnek geçiş gezegenlerinin doğum haritasındaki gezegenlerle kurduğu spesifik açıları (Aspect ve Orb değerleriyle birlikte) merkeze al. Hangi geçişin hangi yaşam alanında hızlanma, hangisinin sabır veya gözden geçirme istediğini tarih aralığına bağlayarak somut örneklerle anlat.'),
('compatibility', 3, 'İki kişinin hesaplanmış gezegen yerleşimlerini ve verilen sinastri açılarını (Aspects & Orb) adıyla kullan. Uyumlu açıları (Kavuşum, Altmışlık, Üçgen) ve sürtünme açılarının (Kare, Karşıtlık) günlük iletişimde, beklenti yönetiminde ve yakınlıkta nasıl karşılık bulduğunu dengeli ve somut örneklerle sentezle; kesin gelecek ya da başkasının zihnini okuma iddiası kurma.'),
('career_astro', 2, 'Verilen doğum haritasındaki Güneş, Satürn, Jüpiter, Merkür yerleşimlerini, varsa 2., 6. ve 10. ev / MC dinamiklerini ("approximate=true" ise ev ve Yükselen tahmini yapma!) ve açı listesini merkeze al. Somut mesleki eğilimleri, çalışma düzenini, finansal karar alma tarzını ve dikkat edilmesi gereken harcama/risk alışkanlıklarını günlük hayattan örneklerle 4 akıcı Türkçe paragrafta anlat; yatırım tavsiyesi verme.'),
('lunar', 2, 'Verilen doğum haritası yerleşimlerini güncel Ay döngüsü ve Yeniay-Dolunay enerjisiyle birleştir. Haritadaki Ay, Güneş ve kişisel gezegen konumlarına dayanarak duygusal boşaltım, tamamlanma ve yeni niyet adımlarının pratikte neye denk geldiğini somut günlük örneklerle 3-4 akıcı paragrafta anlat.'),
('karmic', 2, 'Verilen doğum haritasındaki Satürn derslerini, Plüton ve varsa Ay/Güneş açılarını sentezleyerek tekrarlayan ilişki/karar kalıplarını ve olgunlaşma fırsatlarını anlat. Soyut kader klişeleri yerine kişinin gündelik hayatta hangi tepkiyi fark edip dönüştürebileceğini gösteren derinlikli, yapıcı 4-5 akıcı Türkçe paragraf yaz.')
ON CONFLICT (kind, version) DO UPDATE SET template = EXCLUDED.template;
