# Faleyna 2.0 · AI devir belgesi

**5 Aralık 2026, İstanbul.** Resmî iş listesi 76 maddeden oluşuyor. **32 madde işaretli, 44 madde açık.** Son sekiz maddelik çalışma sürerken ürün sahibi geliştirmeyi durdurup bu devri istedi. O çalışmadaki ilerleme aşağıda kayıtlı; sekiz yeni tik atılmadı.

## İlk oturumda nereden başla?

1. Aktif depo `faleyna-2.0`. `git status --short --branch`, `git remote -v` ve `git log -5 --oneline` ile mevcut durumu kontrol et. Bu devirden önceki son GitHub kod sürümü **af7cbdb**. Devir belgelerini ekleyen commit daha sonra gelir.
2. [Ana iş listesi](ANA_IS_LISTESI.md) teslim ve sayım kaynağıdır. [İlk sürüm kapsamı](ILK_SURUM_KAPSAMI.md) ürün sahibinin kararlarıdır. Bir kararı tekrar sormadan önce bu iki belgeyi oku.
3. Aynı bilgisayardaysan üst klasördeki özel devir notuna bak. Başka makinedeysen özel devir paketindeki yerel çalışma kopyasını kullan. Yalnız GitHub erişimin varsa aşağıda “yerel” olarak belirtilen dosyaları yeniden yazmadan önce paketi iste.
4. Kullanıcı yeniden geliştirmeye devam dediğinde önce Android kabul testinin log dosyası kilidini çöz. Tamamlanmış iOS testini yeniden başlatma.

## Ürün ve değişmeyecek kararlar

Faleyna daha önce Google Play’de yayımlanmış kişisel bir Android uygulamasıydı. Android sıfırdan yazılıyor ve eski mağaza kaydına güncelleme olarak dönmesi hedefleniyor. iOS ilk kez geliştiriliyor. Eski sistem faleyna.online kullanıyordu. Eski DB ve yedeği yok. Yeni kullanıcı, bakiye ve satın alma geçmişi tahmin edilmez. Test, geliştirme ve üretim ayrı veri alanları kullanır.

İlk sürümde kahve, tarot, doğum haritası, Solar Return, transit, yazılı rüya ve aşk uyumu var. Günlük burç, günün kartı ve günün niyeti de kapsamda. Yeni desteler, sosyal deneyimler, ses ve sohbet sonraki dalgada. Eski kod davranış referansıdır. Görsel tasarım sıfırdan yapılır. Gemini arka uçta çalışır. Ürün metni kullanıcıya yorumun otomatik niteliğini açıklar; yapay zekâ pazarlamanın ana vaadi değildir.

- İlk sürüm 18+. Misafir kataloğu gezebilir. Sonuç en erken beş dakikada açılır. Hesapta en son on tamamlanmış ve hazır yorum tutulur.
- Gün Europe/Istanbul gece yarısında değişir. Günün niyeti gün içinde sabittir. Başarısız ücretsiz kahvede hak iade edilir. Ücret değişirse yeniden onay gerekir.
- **Son reklam kararı** eski kuralı korumaktır. İlk niyet açılışı ücretsizdir. İzleyen açılışlar ile burçta hazır geçiş reklamı ve sıklık sınırları uygulanır. Reklam yüklenmezse içerik açılır. Günün kartı ve ödüllü reklamın kuralları ayrı takip edilir. Test reklam kimlikleriyle çalışıldı; canlı AdMob hesabı henüz doğrulanmadı.
- Ekonomi çalışmasındaki varsayımlar mağaza fiyatı değildir. Ametist, fiyat ve logo değişikliği onaysız yapılmaz.
- İletişim adresi **destek@faleyna.com** olarak kalır. Ürün sahibi kişisel isim veya şirket unvanı eklenmesini istemedi. Hukuki kimlik ya da adres uydurma. Bu durum ve henüz doğrulanmamış e-posta teslimatı nedeniyle gizlilik/yayın onayını verilmiş sayma.

## Kaynak haritası

| Konu | Nereden devam edilir |
| --- | --- |
| İlk vizyon, 30 bölümlük asıl talep ve geliştirme paketi | Yerel özel devir paketindeki kaynak belgeler. Özellikle ana planın 00 ve 21–25 bölümleri. Başlangıçtaki salt okunur keşif evresi tamamlandı. |
| Eski ürün ve içerik | [İşlev haritası](ESKI_URUN_HARITASI.md), [ekran etkileşimleri](EKRAN_ETKILESIMLERI.md), [içerik ve lisans envanteri](ICERIK_ENVANTERI.md). Eski GitHub sürümü için `legacy-before-2.0-20261204` etiketi. |
| Ürün deneyimleri ve tasarım | [Deneyim kataloğu](DENEYIM_KATALOGU.md), [pazar araştırması](PAZAR.md), [gezinme prototipi](ux/akislari-dene.html), [41 ekran ve üç varyant](ux/ekranlar.html). Bunlar mağaza paketi değildir. |
| Kod | Ayrı Android ve iOS hedefleri, ortak React Native ekranları `mobile/`, .NET API ve worker `backend/`, PostgreSQL `db/`, Docker `infra/`, site `web/`. |
| Sözleşme ve operasyon | [OpenAPI](../backend/contracts/v1.json), [DB sürümleri](../db/README.md), [sunucu kabul kaydı](UAT.md), [Ametist modeli](AMETIST_EKONOMISI.md). |

## GitHub, sunucu ve yerel çalışma farklı sürümlerde

| Yer | Kanıtlanan durum |
| --- | --- |
| Kişisel GitHub | [af7cbdb](https://github.com/AyazHuseyin/faleyna/commit/af7cbdb) günlük niyet/burç, katalog ve yorumcu akışlarını, test reklam altyapısını, 009 migration’ını ve ekonomi modelini içeriyor. |
| Kabul sunucusu | Son doğrulanan uygulama imajı **d2da6fb**, şema **008**. Docker içindeki API, PostgreSQL ve bakım worker’ı çalışıyordu. API loopback üzerinden 15080’de, DB özel ağda. Sonraki GitHub commit’i otomatik dağıtılmadı. |
| Bu bilgisayar | Commit edilmemiş astroloji ve Gemini kodu, 010 ve 011 migration’ları, V1.1 sözleşmesi, güvenlik ve veri değerlendirmesi var. Bunlar yeni GitHub klonunda veya sunucuda bulunmaz. |

Sonraki geliştirme oturumunda yerel farkı `git diff af7cbdb -- backend infra tests` ve `git ls-files --others --exclude-standard` ile incele. Önemli yeni dosyalar `backend/AstroChart.cs`, `CoffeePhoto.cs`, `GeminiReader.cs`, `GenerationWorker.cs`, `db/migrations/010_generation.sql`, `011_quote_limits.sql`, `infra/generation.yml`, `tests/GenerationChecks/`, `docs/ASTROLOJI_VE_YORUM.md` ve `docs/VERI_VE_SAGLAYICILAR.md`. Yerel değişiklikleri silme veya 009–011 sürümlerini kabul sunucusuna uygulanmış varsayma.

## Son testlerin gerçek sonucu

| Alan | Başarılı olan | Açık kalan |
| --- | --- | --- |
| iOS | **af7cbdb için tek manuel çalıştırma başarılı.** Simülatör, yerel API ve PostgreSQL ile niyet, burç, paylaşım eylemi ve yorumcu seçimini içeren Maestro akışı geçti. [GitHub Actions sonucu](https://github.com/AyazHuseyin/faleyna/actions/runs/47500835541) | Fiziksel iPhone, gerçek push, kamera, mağaza ödemesi ve TestFlight ayrı işler. Bu turdaki tek ücretsiz çalıştırma izni kullanıldı. |
| Android | API 36 x86_64 debug APK derlendi. İlk tur emülatör testi uygulamayı açtı. | İlk çalıştırmada erişilebilirlik ağacında “Günün niyeti” bulunamadı. Test tüm pencereleri ve UTF-8 dosyayı okuyacak şekilde yerelde güncellendi. İkinci denemede geçici API’nin açık tuttuğu api.log okunamadığı için emülatör adımına ulaşılamadı. Android ürün kabulü açık. |
| API / DB | Günlük niyet ve 12 burç için aynı gün tekrarı, desteklenmeyen dil, oturum, sahiplik, teklif, iptal ve çift onay HTTP testleri geçti. | En son log gizliliği kontrolü dosya kilidine takıldı. Gün değişimi sınır testi, yeni migration’ların temiz kurulum/yükseltme ve son hâliyle tam regresyonu tekrar doğrulanmalı. |
| Astroloji ve Gemini | Yerel `GenerationChecks` Release çalıştırması geçti. Dört USNO referansı, tarihsel saat dilimi, belirsiz/atlanmış saat, kart sırası, sağlayıcı sözleşmesi ve veri küçültme sınandı. | Sağlayıcı testi sahte HTTP yanıtı kullandı. Gerçek Gemini çağrısı yapılmadı. 100 örneklik kalite, maliyet ve gecikme ölçümü açık. |
| Ekonomi ve güvenlik | 100, 1.000 ve 10.000 işlem senaryosu çalıştırıldı. NuGet taramasında bilinen açık bildirilmedi. npm taramasında 6 düşük, 16 orta, sıfır yüksek/kritik kayıt bildirildi. | npm bulgularını erişilebilirlik ve sürüm bazında değerlendir. Günlükler, yükleme, maliyet suistimali ve geliştirme araçları dahil tam güvenlik kabulü açık. |

## Buradan sonraki iş sırası

1. Windows’ta `tests/preview-postgres.ps1` içinde log taramasını API kapandıktan sonra yap veya paylaşımlı okuma ile doğrula. Gizlilik kontrolünü kaldırma. Ardından `pwsh -NoProfile -File tests/preview-postgres.ps1 -AndroidEmulator Medium_Phone_API_36.0` çalıştır. Başarısızsa erişilebilirlik ağacı, ekran görüntüsü, Metro ve cihaz logundan nedeni belirle.
2. İstanbul gece yarısını geçen iki anı sabit veriyle test et. Günlük içerik, paylaşım, eski reklam sıklığı ve ilk niyetin ücretsiz olması için kanıtları kaydet. Sonuçları 05.02, 05.10 ve 05.12 kabul ölçütleriyle karşılaştır.
3. Yerel 010/011 şeması ve worker için temiz kurulum, yükseltme, yetkisiz erişim, hatalı sağlayıcı yanıtı ve iade yolunu sınamayı tamamla. `dotnet run -c Release --project tests/GenerationChecks/GenerationChecks.csproj` ve `pwsh -NoProfile -File tests/preview-postgres.ps1 -SchemaTests` mevcut giriş noktalarıdır. Varsayılan Docker dağıtımı canlı Gemini üretimini açmaz.
4. Sekiz işlik talebe dönülürse önce 04.05, 04.06, 04.09, 05.02, 05.10, 05.12, 07.01 ve 07.05 satırlarının kabul ölçütlerini kontrol et. Bu sıralama bir devam önerisidir. Her satırı kendi kanıtı varsa kapat. Sayıyı tutturmak için iş bölme veya tamamlanmamış maddeye tik atma.
5. Sonra [ana listedeki](ANA_IS_LISTESI.md) kimlik doğrulama, gerçek sağlayıcılar, mobil ürün akışları, dış HTTPS, yedekleme, fiziksel cihazlar ve mağaza test kanallarını ilerlet. Nihai hedef imzalı Android güncellemesi ve ilk iOS sürümünün mağazalara gönderilebilir olmasıdır.

## Operasyon sınırları

Tek API adresi **api.faleyna.com**. Son dış DNS sorgusu NXDOMAIN verdi. Kişisel sunucuyu gösteren A kaydı çözülünce ayrı Nginx bloğu, TLS ve dış sağlık kontrolü doğrulanmalı. Ana sitenin sertifikası API alt alan adını kapsamıyordu. Test/üretim ayrımı Docker projesi, volume ve parolalardadır. Üretime geçerken temiz veri alanı açılır; eski test verilerini silmek için ayrı onay gerekir.

Her gece şifreli, sunucudan ayrı yedek ve yaklaşık 30 günlük saklama hedefleniyor. **Ürün sahibi harici yedek hedefinin henüz olmadığını doğruladı.** Yedek ve geri yükleme tamamlanmış sayılamaz. Anahtar, parola, kişisel içerik, hesap bilgisi ve üretim .env dosyası GitHub’a veya AI görüşmesine konmaz.

Kişisel Play Console, mevcut paket/imza zinciri, Firebase/Google giriş, AdMob, RevenueCat, Gemini, e-posta ve Apple hesaplarının sahiplik eşleşmesi hâlâ açık. Test birim kimlikleri veya simülatör başarısı bu erişimleri doğrulamaz. Ücretli hizmet başlatma, mağaza gönderimi, üretim dağıtımı ve yıkıcı işlemler ayrıca karara bağlanır.
