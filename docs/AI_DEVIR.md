# Faleyna 2.0 · AI devir belgesi

**7 Aralık 2026, İstanbul.** Resmî iş listesi 76 maddeden oluşuyor. **35 madde işaretli, 41 madde açık.** Son oturumlarda `04.05`, `04.06` ve `04.09` kapatıldı; ayrıca sonraki maddelerin yerel kod, veritabanı, API sözleşmesi, ortak mobil ekranlar, web taslakları ve güvenlik ön incelemesi hazırlandı. Dış hesap/anahtar/onay ve iOS kabul koşulları nedeniyle kalan 41 madde henüz `[x]` yapılmadı.

## İlk oturumda nereden başla?

1. Aktif depo `faleyna-2.0`. `git status --short --branch`, `git remote -v` ve `git log -5 --oneline` ile mevcut durumu kontrol et. Bu devirden önceki son GitHub kod sürümü **af7cbdb**. Devir belgelerini ekleyen commit daha sonra gelir.
2. [Ana iş listesi](ANA_IS_LISTESI.md) teslim ve sayım kaynağıdır. [İlk sürüm kapsamı](ILK_SURUM_KAPSAMI.md) ürün sahibinin kararlarıdır. Bir kararı tekrar sormadan önce bu iki belgeyi oku.
3. Aynı bilgisayardaysan üst klasördeki özel devir notuna bak. Başka makinedeysen özel devir paketindeki yerel çalışma kopyasını kullan. Yalnız GitHub erişimin varsa aşağıda “yerel” olarak belirtilen dosyaları yeniden yazmadan önce paketi iste.
4. Sıradaki öncelikler: kimlik doğrulama (`04.02`), tasarım sistemi ve kullanıcı doğrulaması (`02.03`, `02.04`, `02.06`), `05.*` onaylı ürün akışları, canlı Gemini kalite/maliyet ölçümü (`04.08`), `api.faleyna.com` DNS/HTTPS (`08.02`) ve harici yedekleme (`08.04`). Tamamlanmamış iOS testini (`af7cbdb`) gereksiz yere yeniden başlatma.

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
| Bu bilgisayar | `af7cbdb` sonrası astroloji ve Gemini kodu, `010`–`014` migration’ları, `1.3.0` OpenAPI sözleşmesi (`backend/contracts/v1.json`), kimlik/profil/günlük kart/geçmiş/cüzdan/kahve yükleme/harita/RevenueCat webhook/SignalR Hub (`backend/AuthApi.cs`, `BillingHub.cs`, `ProductApi.cs`, `DailyApi.cs`, `AstroChart.cs`, `Program.cs`), `infra/deploy.sh` (`012`–`014` yetkileri) ve şifreli yedek/geri yükleme betiği (`infra/backup-restore.sh`), ortak mobil ürün ekranları + görsel harita çarkı + alt sekmeler + yerli kahve fotoğraf seçici (`android/.../FaleynaMediaModule.kt`, `ios/faleyna/FaleynaMedia.m`, `mobile/*.js`), statik `web/*.html` taslakları ve [Güvenlik değerlendirmesi](GUVENLIK_DEGERLENDIRMESI.md) hazırlandı. |

Sonraki geliştirme oturumunda farkları `git diff af7cbdb -- backend infra tests mobile android ios` ve `git ls-files --others --exclude-standard` ile incele. Önemli yeni/güncel dosyalar: `db/migrations/010_generation.sql`–`014_billing_outbox.sql`, `backend/AuthApi.cs`, `backend/BillingHub.cs`, `backend/AstroChart.cs`, `backend/CoffeePhoto.cs`, `backend/DailyApi.cs`, `backend/GeminiReader.cs`, `backend/GenerationWorker.cs`, `backend/ProductApi.cs`, `backend/contracts/v1.json`, `infra/backup-restore.sh`, `android/app/src/main/java/com/faleyna/FaleynaMediaModule.kt`, `ios/faleyna/FaleynaMedia.m`, `mobile/*.js`, `web/*.html`, `tests/GenerationChecks/`, `docs/ASTROLOJI_VE_YORUM.md`, `docs/VERI_VE_SAGLAYICILAR.md` ve `docs/GUVENLIK_DEGERLENDIRMESI.md`.

## Son testlerin gerçek sonucu

| Alan | Başarılı olan | Açık kalan |
| --- | --- | --- |
| iOS | **af7cbdb için tek manuel çalıştırma başarılı.** Simülatör, yerel API ve PostgreSQL ile niyet, burç, paylaşım eylemi ve yorumcu seçimini içeren Maestro akışı geçti. [GitHub Actions sonucu](https://github.com/AyazHuseyin/faleyna/actions/runs/47500835541) | `FaleynaMedia.m` ve yeni `mobile/` ürün ekranları eklendi; yeni macOS simülatör çalıştırması (`ios-preview.yml`) henüz başlatılmadı. Fiziksel iPhone, gerçek push, mağaza ödemesi ve TestFlight açık. |
| Android | Yeni `FaleynaMediaModule.kt` / `FaleynaMediaPackage.kt` içeren `x86_64` debug APK (`gradlew.bat :app:assembleDebug`) ve Metro Android JS paketi (`react-native bundle`) hatasız derlendi. Önceki APK üzerinde `Medium_Phone_API_36.0` kabul akışı geçip `.artifacts/android-product.png` üretmişti. | Yeni derlenen APK üzerinde `-AndroidEmulator` UI koşusu API 36 emülatör soğuk başlatma/uyku takılması nedeniyle tamamlanmadan durduruldu; yeniden koşu, kahve fotoğraf seçiminin cihazda denenmesi, onaylı `02.03`–`02.06` tasarımı, Google/Apple yerli SDK ve fiziksel cihaz (`09.03`) açık. |
| API / DB | `tests/preview-postgres.ps1 -SchemaTests` (`001`–`014` temiz kurulum/yükseltme, geri alma, 100 eşzamanlı `pgbench` işlemi, İstanbul gece yarısı gün değişimi) ve `preview-postgres.ps1` tam HTTP + çift kurulum/boş katalog/DB kesintisi/`api.log` gizlilik testi (`012`–`014` dahil: kimlik/oturum/hesap silme, `daily/card`, 7 yorum türü, kahve multipart, okundu/beğen/sil/cüzdan/reklam ödülü, `wallet/packs`, RevenueCat satın alma/iade webhook idempotency, SignalR `/hubs/readings` WebSocket ile canlı `reading_ready` outbox teslimi, `429` teklif sınırı) geçti. | Canlı Google/Apple OIDC `ClientId` doğrulaması (`04.02` tam kapanışı için), gerçek e-posta teslimi (`07.04`), canlı Gemini/AdMob/RevenueCat konsol doğrulaması ve `infra/backup-restore.sh` için harici yedek hedefi (`08.04`) açık. |
| Astroloji ve Gemini | Yerel `GenerationChecks` Release çalıştırması geçti (`04.05`, `04.06` kapatıldı): dört USNO referansı, Solar Return, Transit, ikinci kişi izniyle Aşk Uyumu, tarihsel saat dilimi/DST, JPEG EXIF/COM soyma, PBKDF2, RS256 OIDC JWT ve sağlayıcı sözleşmesi sınandı. | Sağlayıcı testi sahte HTTP yanıtı kullandı. Gerçek Gemini çağrısı ve 100 örneklik kalite/maliyet/gecikme ölçümü (`04.08`) açık. |
| Ekonomi ve güvenlik | `node docs/ekonomi.mjs` ile ekonomi tablosu doğrulandı (`04.09` kapatıldı). `GUVENLIK_DEGERLENDIRMESI.md` hazırlandı: NuGet transitive taramasında `0` zafiyet, prod `npm audit --omit=dev` çıktısında `0` high/critical (`22` low/moderate) ve repo sır taramasında bulgu yok. `web/*.html` statik taslakları eklendi. | `01.03` hesap sahipliği, `07.03` hukuki kimlik ve gerçek `destek@faleyna.com` e-posta teslimi olmadan gizlilik/yayın onayı verilmiş sayılmaz; `07.05` tam yükleme/maliyet/erişilebilirlik/fiziksel cihaz kabulü açık. |

## Buradan sonraki iş sırası

1. `04.02` yerel DB (`012_auth_profile.sql`), API (`backend/AuthApi.cs`) ve mobil ekran (`mobile/AuthScreen.js`) hazırlandı ve yerel HTTP/RSA testlerinden geçti; `01.03` / `07.04` kapsamındaki canlı Google/Apple OIDC istemci kimlikleri ve gerçek e-posta teslimi bağlanınca uçtan uca doğrula.
2. `02.03`, `02.04`, `02.06` tasarım sistemi/görsel/prototip onayını tamamla; ortak `mobile/` ürün ekranlarını (`05.*`), yerel kahve fotoğraf seçicisini ve iOS kabulünü onaylı tasarımla eşleştir (yeni iOS derlemesini yalnızca önemli değişikliklerde ve izin kapsamında grupla).
3. `01.03` kişisel hesap sahiplik eşleşmesini tamamla; sonrasında `04.08` 100 örneklik canlı Gemini ölçümünü, `07.01`–`07.05` yasal/uyum ve tam güvenlik kabulünü kapat.
4. `api.faleyna.com` dış DNS kaydı çözülünce `08.02` Nginx/TLS/SignalR kabulünü ve `08.04` harici şifreli yedek + geri yükleme tatbikatını tamamla.
5. Mağaza test kanalları (`09.*`) öncesinde yerel `af7cbdb` sonrası değişiklikleri gözden geçirip kişisel `AyazHuseyin/faleyna` deposuna commit/push kararını ürün sahibiyle netleştir.

## Operasyon sınırları

Tek API adresi **api.faleyna.com**. Son dış DNS sorgusu NXDOMAIN verdi. Kişisel sunucuyu gösteren A kaydı çözülünce ayrı Nginx bloğu, TLS ve dış sağlık kontrolü doğrulanmalı. Ana sitenin sertifikası API alt alan adını kapsamıyordu. Test/üretim ayrımı Docker projesi, volume ve parolalardadır. Üretime geçerken temiz veri alanı açılır; eski test verilerini silmek için ayrı onay gerekir.

Her gece şifreli, sunucudan ayrı yedek ve yaklaşık 30 günlük saklama hedefleniyor. **Ürün sahibi harici yedek hedefinin henüz olmadığını doğruladı.** Yedek ve geri yükleme tamamlanmış sayılamaz. Anahtar, parola, kişisel içerik, hesap bilgisi ve üretim .env dosyası GitHub’a veya AI görüşmesine konmaz.

Kişisel Play Console, mevcut paket/imza zinciri, Firebase/Google giriş, AdMob, RevenueCat, Gemini, e-posta ve Apple hesaplarının sahiplik eşleşmesi hâlâ açık. Test birim kimlikleri veya simülatör başarısı bu erişimleri doğrulamaz. Ücretli hizmet başlatma, mağaza gönderimi, üretim dağıtımı ve yıkıcı işlemler ayrıca karara bağlanır.
