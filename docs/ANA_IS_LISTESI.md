# Faleyna 2.0 ana iş listesi

## Öncelikli işler

Bu bölümdeki 8 iş, uygulama koduna geçilmeden önce netleştirilmiş teslim kapsamıdır. Her madde tamamlandığında ilgili test ve derleme kanıtıyla işaretlenir. *(Android AAB paketi ayrıca istenmedikçe üretilmez; tüm maddeler bitince backend + TypeScript + Android release derlemesi doğrulanır.)*

- [x] **1. Günlük Mini Burç Uyumu: Sunucuda Kural Bazlı Puanlama + AI Yorumu** ([MiniCompatibilityScorer.cs](../backend/MiniCompatibilityScorer.cs) · [DailyApi.cs](../backend/DailyApi.cs) · [DailyAiRequestWorker.cs](../backend/DailyAiRequestWorker.cs) · [FAL_YORUM_KAYNAKLARI.md](FAL_YORUM_KAYNAKLARI.md) · [GenerationChecks](../tests/GenerationChecks/Program.cs))
  - **Sorun:** Şu an puanı AI serbest seçtiği için aynı burç çiftinde (ör. Oğlak–Terazi) farklı günlerde sürekli `%84` gibi tekrarlanan puanlar çıkıyor.
  - **Yapılacaklar:**
    - [x] Sunucuda (`AstroChart` efemeris verileriyle) günün Ay, Güneş, Venüs, Merkür, Mars konumları, retroları ve burçlar arası açıları/element uyumunu kullanan deterministik puanlama motoru yaz (`55–98` aralığı, ağırlıklar ve açı kuralları belgelenecek).
    - [x] Puan hesaplamasını sıra bağımsız (`Oğlak–Terazi` = `Terazi–Oğlak`) ve aynı gün için %100 tutarlı yap; gökyüzü değiştikçe puan da gerçek verilere bağlı değişsin.
    - [x] AI istemine (`DailyAiRequestWorker`) hesaplanan puanı, tarihi ve o gün etkili olan astrolojik faktörleri ver; AI yalnızca bu verilere sadık, doğal, tekrarsız Türkçe yorum yazsın.
    - [x] İstanbul günü ve burç çifti bazlı yeni önbellek anahtarı (`compat_v3_...`) ile eski kayıtlarla karışmayı önle; eşzamanlı istek ve AI hata durumlarını güvenli ele al.
  - **Doğrulama:** Farklı günler, ters sıralı çiftler, 14 günlük Oğlak–Terazi değişimi, 78 burç çifti aralığı ve AI istemi kontrolü `GenerationChecks` içinde geçti.

- [x] **2. Canlı Gökyüzü Kaynak & Lisanslarını Sade Bir Yere Taşı** ([SkySourcesModal.tsx](../src/components/SkySourcesModal.tsx) · [SkyExplorer.tsx](../src/screens/SkyExplorer.tsx) · [LiveSkyScreen.tsx](../src/screens/LiveSkyScreen.tsx) · [SettingsTab.tsx](../src/components/ProfileTabs/SettingsTab.tsx))
  - **Sorun:** `SkyExplorer` üstündeki `ⓘ` simgesi gökyüzü ekranında gereksiz dikkat çekip kalabalık yapıyor.
  - **Yapılacaklar:**
    - [x] `SkyExplorer` ekranındaki üst `ⓘ` butonunu kaldır.
    - [x] HYG yıldız kataloğu, `d3-celestial` (Olaf Frohn BSD-3-Clause) takımyıldız çizimleri ve NASA gezegen bilgi kaynaklarının lisans gerekliliklerini koruyarak, kullanıcıyı yormayan sade bir alana (`SettingsTab` altı bağlantı + `LiveSkyScreen` en altta küçük sade bağlantı → `SkySourcesModal`) taşı.
    - [x] Tüm lisans metinleri ve bağlantılar (`Linking.openURL` + tam BSD-3 metni) `SkySourcesModal` içinde doğrulandı ve `typecheck` + `assembleRelease` geçti.

- [x] **3. Niyet Çek Metinlerini Doğallaştır** ([DailyAiRequestWorker.cs](../backend/DailyAiRequestWorker.cs) · [036_priority_prompts_and_push.sql](../db/migrations/036_priority_prompts_and_push.sql))
  - **Sorun:** Mevcut niyet cümleleri zaman zaman yapmacık, soğuk, aşırı süslü ve birbirine benzeyen kalıplar üretiyor.
  - **Yapılacaklar:**
    - [x] `DailyAiRequestWorker` içindeki niyet istemini ve 24 maddelik günlük hayat tema havuzunu yenile; yapmacık kozmik kalıplar yasaklandı, sıcak ve sade Türkçe cümle kuralları eklendi.
    - [x] AI geçici olarak yanıt veremediğinde gösterilen `daily_editorial` (`kind='intention'`) hazır yedek niyetleri 12 doğal cümleyle güncellendi (`036_priority_prompts_and_push.sql`).
    - [x] İstem kuralları `GenerationChecks` içinde, günlük 5 hak sınırı `DailyApi.cs` + `020/021` akışıyla korundu.

- [x] **4. Dert Köşesi Sohbet Akıcılığı, Bağlam ve Hata Yönetimi** ([ConfessionScreen.tsx](../src/screens/ConfessionScreen.tsx) · [DailyApi.cs](../backend/DailyApi.cs) · [Program.cs](../backend/Program.cs) · [DailyAiRequestWorker.cs](../backend/DailyAiRequestWorker.cs))
  - **Sorun:** 4 mesajlık bağlam sohbet uzayınca eski ayrıntıları unutuyor; yanıtlar yeterince tatmin edici değil ve sohbeti ilerletecek merak uyandırıcı soru sormuyor; AI zaman aşımında hemen genel hazır cevaba geçiyor.
  - **Yapılacaklar:**
    - [x] `ConfessionScreen` ve `DailyApi` bağlam penceresi son 12 mesaja (≤ 3600 karakter, sıfır DB / yalnızca oturum belleği; iç `/internal/confession` hattı eklendi) çıkarıldı.
    - [x] Sistem promptu sıkı kapsam/kriz/no-AI kuralları korunarak yenilendi: konuya özel sıcak (*"canım"*) yanıt ve hikâyeye bağlı tek takip sorusu kuralı eklendi.
    - [x] AI yanıt veremediğinde 1 kontrollü yeniden deneme uygulanır; kalıcı arızada kalıp cevaba düşmek yerine HTTP 503 döner, mesaj hakkı `Interlocked.Increment` ile iade edilir ve ekranda kullanıcı taslağı geri yüklenir.

- [x] **5. Dert Köşesi Seansından Çıkış Onayı** ([ConfessionScreen.tsx](../src/screens/ConfessionScreen.tsx) · [Layout.tsx](../src/components/Layout.tsx) · [Header.tsx](../src/components/Header.tsx) · [Footer.tsx](../src/components/Footer.tsx))
  - **Sorun:** Aktif seansta kullanılmamış mesaj hakkı varken kullanıcı yanlışlıkla geri çıktığında haklar uyarılmadan kayboluyor.
  - **Yapılacaklar:**
    - [x] Aktif seansta `remaining > 0` iken uygulama içi geri (`beforeRemove`), Android donanım geri hareketi (`BackHandler`) ve `Header`/`Footer` navigasyon geçişlerinde onay penceresi açılır.
    - [x] Pencerede kalan mesaj hakkı sayısı ve hakların kaybolacağı uyarısı gösterilir; **"Sohbete Devam Et"** (seansı korur) ile **"Çık"** (seansı sonlandırıp çıkar) sunulur.

- [x] **6. Tüm Fal İstemlerinde Somutluk, Çeşitlilik ve Fotoğraf/Girdi Sadakati** ([036_priority_prompts_and_push.sql](../db/migrations/036_priority_prompts_and_push.sql) · [GeminiReader.cs](../backend/GeminiReader.cs) · [FAL_YORUM_KAYNAKLARI.md](FAL_YORUM_KAYNAKLARI.md))
  - **Sorun:** Bazı fal yanıtları yuvarlak, genelgeçer ve birbirine benzeyen kalıplar içeriyor.
  - **Yapılacaklar:**
    - [x] **Kartlı Fallar (Tarot v3, Katina v3, İskambil v3, Melek v3):** Seçilen kartların gerçek adını, pozisyon rolünü, geleneksel anlamını ve kartlar arası ilişkiyi günlük somut tavsiye ile bağlama kuralları eklendi; kart uydurma yasaklandı.
    - [x] **Kahve Falı (v3 + `BuildSystemPrompt`):** Türk kahvesi fincan bölgeleri ve yan yana gelen sembol geleneğine dayalı istem eklendi; görünmeyen şekli uydurmama ve geçici fotoğraf silme akışı korundu.
    - [x] **El Falı (v2 + `BuildSystemPrompt`):** Geleneksel kalp, baş/akıl, yaşam ve kader çizgisi konum/form kuralları eklendi; bulanık fotoğrafı dürüstçe ele alma, ömür/tıbbi iddia yasağı ve geçici fotoğraf silme korundu.
    - [x] **Astroloji & Rüya (`dream` v3, `natal` v3, `solar` v3, `transit` v3, `compatibility` v3, `career_astro` v2, `lunar` v2, `karmic` v2):** Hesaplanan gerçek dereceler/açılar (`approximate=true` sınırıyla) ve rüya imgelerine sıkı bağlılık, yorumcu mizacı ve kusursuz Türkçe imla zorunluluğu eklendi.

- [x] **7. Numeroloji: Sunucuda Deterministik Hesaplama + Kaynağa Dayalı Yorum** ([NumerologyCalculator.cs](../backend/NumerologyCalculator.cs) · [GeminiReader.cs](../backend/GeminiReader.cs) · [036_priority_prompts_and_push.sql](../db/migrations/036_priority_prompts_and_push.sql) · [FAL_YORUM_KAYNAKLARI.md](FAL_YORUM_KAYNAKLARI.md))
  - **Sorun:** Numeroloji sayıları sunucuda hesaplanmadığı için AI sayı uydurma veya tutarsız sonuç üretme riski taşıyor.
  - **Yapılacaklar:**
    - [x] Sunucuda (`NumerologyCalculator`) Pisagor ekolüne göre Türkçe harf eşlemesi (`Ç, Ğ, İ/I, Ö, Ş, Ü` dahil) ve ana sayı (`11, 22, 33`) korumasıyla **Yaşam Yolu, Kader/İfade, Ruh Güdüsü, Kişilik ve Kişisel Yıl** deterministik hesaplanır ve belgelendi.
    - [x] `ReadingSafety.PreparePayloadJson` içinde doğum tarihinin PII filtresince silinmeden hesaplanması sağlandı; sayılar ve anlamları hazır `numerology` JSON nesnesiyle AI'a verilip yeni sayı uydurması yasaklandı (`prompt` v2).
    - [x] Türkçe harfler, Ana Sayılar (`11/22`), tam not ayrıştırma ve PII maskelemesi `GenerationChecks` ile doğrulandı.

- [x] **8. Fal Sonucu Bildirimlerini Fal Türü ve Yorumcuya Göre Kişiselleştir** ([PushCopy.cs](../backend/PushCopy.cs) · [FirebasePush.cs](../backend/FirebasePush.cs) · [BillingHub.cs](../backend/BillingHub.cs) · [036_priority_prompts_and_push.sql](../db/migrations/036_priority_prompts_and_push.sql) · [deploy.sh](../infra/deploy.sh))
  - **Sorun:** Tüm fal sonuçlarında genel *"Falın hazır! Yorumunu okumak için dokun."* metni gidiyor.
  - **Yapılacaklar:**
    - [x] `OutboxDispatcher` → `app.reading_push_context` → `PushCopy.FormatReadingReady` → `FirebasePush` (ve webhook) hattıyla tür ve yorumcu adına göre doğal Türkçe bildirim metni oluşturuldu.
    - [x] Tür/yorumcu eksik kayıtlar için genel metin korundu; `readingId` yönlendirme sözleşmesi `GenerationChecks` ve `FaleynaMessagingService.kt` / `App.tsx` akışıyla doğrulandı (`assembleRelease` başarılı; canlı push ve DB geçişi sunucu yayını sonrası fiziksel cihazda test edilir).

**7 Aralık 2026 · 36/76 iş tamamlandı, 40 iş açık.** Kişisel sunucuda Docker ile API, PostgreSQL ve bakım worker’ı çalışıyor; `https://api.faleyna.com` üzerinde HTTPS ve SignalR aktif. Mağaza sürümleri ve gerçek sağlayıcı entegrasyonları ayrı teslimlerdir.

Bu belge kişisel depoda tutulur. Kaynakları, ürün sahibinin 30 bölümlük vizyonu, geliştirme paketindeki ana plan revizyon 0.2, eski ürün referansı ve sonraki kararlarıdır. Eski DB veya yedek yoktur. Yeni sistem faleyna.com üzerinde kurulacaktır.

**İlerleme kuralı.** Her iş tamamlandığında aynı değişiklikte kutuyu işaretle ve yanına commit, belge, test sonucu veya onay bağlantısını koy. Yarım iş açık kalır. Engelliyse nedenini ve gereken erişimi yaz. Araştırma sonunda sonraki sürüme bırakılan adayı karar ve gerekçesiyle kaydet. İlk sürüme seçilen her yeni tür için ayrı iş aç. Ekran tasarımı, Android, iOS, API, DB ve test kanıtlarının ilgili olanları teslim edilmeden modül kapanmaz.

## 00 · Tamamlanan başlangıç işleri

- [x] 00.01 İlk statik keşif yapıldı. Yedi yorum türü ve üç günlük deneyim için ilk envanter ve güvenlik bulguları yerel geliştirme paketindeki LEGACY_INVENTORY.md ve SECURITY_BASELINE.md dosyalarında kayıtlı.
- [x] 00.02 Kişisel GitHub ana dalında Android, iOS, ortak mobil ekran, backend, DB, infra ve web dizinleri açıldı. Eski GitHub sürümü arşivlendi. [Geçiş commit’i](https://github.com/AyazHuseyin/faleyna/commit/ec8283a)
- [x] 00.03 .NET 10 API ve PostgreSQL 16 örneğiyle temiz/tekrar kurulum, içerik, boş katalog ve DB kesintisi sınandı. [Teknik deneme ve test adımları](ILK_TEKNIK_DENEME.md)
- [x] 00.04 Android API 36 emülatöründe niyet metni DB’den ekrana kadar doğrulandı. Yerel görsel kanıt: `.artifacts/android-verified.png`. [Tekrar çalıştırılabilir test](../tests/android-ui.ps1)
- [x] 00.05 iOS simülatöründe aynı örnek macOS üzerinde derlendi ve ekran testi geçti. [GitHub Actions sonucu](https://github.com/AyazHuseyin/faleyna/actions/runs/47308088503)
- [x] 00.06 Rutin iOS push derlemeleri kapatıldı. Ücretsiz kapsamda ihtiyaç üzerine elle test kararı kaydedildi. [İş akışı](../.github/workflows/ios-preview.yml)

## 01 · Mevcut ürün ve kapsam

Önce eski işleyişin kanıtlarını tamamla. Araştırma ile platform erişim kontrolleri paralel yürüyebilir.

- [x] 01.01 Eski ürünün tam envanterini çıkar. 23 mobil ekranı, web sayfalarını, her butonu, API/DTO’yu, tabloyu ve iş kuralını dosya/satırla eşle. Belge ile kodun ayrıştığı yerleri karar kaydına geçir. [İşlev haritası](ESKI_URUN_HARITASI.md) · [Ekran olayları](EKRAN_ETKILESIMLERI.md)
- [x] 01.02 Boş DB için içerik envanteri çıkar. 78 yerel tarot görselini, kart adlarını, yorumcu avatarlarını, promptları, türleri, fiyat kanıtlarını ve lisansları eşle. Eksik eski kimlik veya bakiyeyi tahmin etme. [İçerik envanteri](ICERIK_ENVANTERI.md)
- [ ] 01.03 Play paketi ve imza sürekliliğini kişisel Play Console üzerinden doğrula. Firebase, Google giriş, AdMob, RevenueCat, Gemini, e-posta ve Apple hesaplarının sahiplik, erişim ve ortam eşleşmesini kaydet. Gizli değerleri depoya koyma.
- [x] 01.04 Türkiye ve uluslararası pazarı ayrı araştır. Reddit, X, mağaza yorumları, YouTube, TikTok, Instagram ve topluluklarda talep, tekrar kullanım, şikâyet, paylaşma ve ödeme isteğini tarihli kaynaklarla kaydet. Kanıtı zayıf çıkarımları belirt. [Pazar araştırması ve erişim sınırları](PAZAR.md)
- [x] 01.05 Her aday tür için yöntem, geleneksel kurallar, kullanıcı girdisi, görseller ve hakları, seçim sırası, çıktı, ses/ek soru, maliyet, saklama ve iki platformun kabul örneğini hazırla. Adayları talep, değer, efor ve riskle sırala. [Yöntem, maliyet ve kabul matrisi](DENEYIM_KATALOGU.md)
- [x] 01.06 İlk yayın ve sonraki dalgayı ürün sahibiyle seç. 10–20 nitelikli deneyim hedefini, mağaza açısından farklılaşmayı ve fal dışı modülleri değerlendir. Seçilen her yeni modül için bu listeye ayrı teslim satırı ekle. [Ürün sahibinin ilk sürüm kararı](ILK_SURUM_KAPSAMI.md)
- [x] 01.07 Ürün kararlarını kaydet. Ücretsiz kahvenin başarısız denemede kullanımı, gün sınırları, günlük niyetin sabitliği, yorum bekleme süresi, misafir erişimi, yaş politikası ve geçmiş sınırı netleşsin. [Onaylanan ürün kuralları](ILK_SURUM_KAPSAMI.md)

## 02 · Sıfırdan UI/UX ve görsel tasarım

Onaylı katalogdan başlayarak iki platformda aynı ürün dilini tasarla.

- [x] 02.01 İlk ziyaret, geri dönen kullanıcı, günlük içerik, katalog, yorumcu, hazırlık, sonuç, geçmiş, cüzdan ve profil için bilgi mimarisi ve gezinme prototipi hazırla. [Prototip ve kabul testi](ux/GEZINME.md)
- [x] 02.02 Ana plandaki S01–S41 ekranlarını ve seçilen yeni varyantları tek tek tasarla. Her ekranı gereksinim, buton, validasyon, API, veri, erişilebilirlik ve kabul testiyle eşle. [S01–S41 tasarımları ve üç varyant](ux/ekranlar.html)
- [ ] 02.03 Renk, tipografi, boşluk, ikon, bileşen ve hareket kurallarını onaylat. Logo kararını ayrı takip et. Android geri tuşu, iOS geri hareketi, klavye ve güvenli alanları prototipte dene.
- [ ] 02.04 Her seçili türün kapağını, ikonlarını, kartlarını, sembollerini ve yorumcu görsellerini üret. Kaynak, lisans, boyut, alt metin, sıkıştırma ve performans kaydı bulunsun.
- [x] 02.05 Yüklenme, boş, çevrimdışı, izin reddi, yetersiz bakiye, ücret değişimi, hata, iptal, tekrar deneme ve uygulamaya dönüş durumlarını çiz. Ücret onayını ve başarısız işlemde kullanıcıya ne olduğunu açıkça göster. [Prototip ve kabul testi](ux/GEZINME.md)
- [ ] 02.06 Prototipi hedef kullanıcılarla dene. Katılımcının ücretsiz hakkı bulabildiğini, falı başlatabildiğini ve bekleyen sonuca dönebildiğini gözle. Kritik sorunları giderip tasarım onayını kaydet.

## 03 · PostgreSQL ve veri yaşam döngüsü

Üretim şemasını yeni sunucuda boş DB’den kurulabilir şekilde tasarla.

- [x] 03.01 Kullanıcı, kimlik sağlayıcı, oturum, cihaz, izin ve politika sürümü şemalarını oluştur. İlişkiler, silme davranışı ve tekillikler migration ve testle doğrulansın. [Şema ve doğrulama](../db/README.md)
- [x] 03.02 Katalog, deste, kart, açılım pozisyonu, yorumcu, günlük içerik, lisans ve sürümlü başlangıç verisini oluştur. Temiz kurulum ve ikinci uygulama aynı tutarlı kataloğu versin. [Şema ve doğrulama](../db/README.md)
- [x] 03.03 Fal isteği, sonuç, durum geçişleri, kullanıcı geçmişi, okundu ve beğeni şemalarını kur. Sahiplik, UTC zamanları, sayfalama ve indeksleri gerçekçi veriyle doğrula. [Şema ve doğrulama](../db/README.md)
- [x] 03.04 Cüzdan, bakiye hareketleri, rezervasyon, fiyat teklifi, ücretsiz kota, satın alma, reklam ve iade şemalarını oluştur. Tekil işlem anahtarı ve eşzamanlılık testlerinde bakiye farkı sıfır olsun. [Şema ve doğrulama](../db/README.md)
- [x] 03.05 İş kuyruğu, bildirim olayları, yeniden deneme, prompt/model sürümü ve anonim maliyet ölçümü tablolarını kur. Seçilen sosyal ve ses modüllerinin şemalarını ekle. [Şema ve doğrulama](../db/README.md)
- [x] 03.06 Fotoğraf ve ham sesin geçici yaşam süresini, kartların ID ve sıra ile tutulmasını, finans kayıtlarının ayrı saklanmasını uygula. Yaklaşık son 10 yorum ilkesinin onaylı kapsamını silme testleriyle doğrula. [Saklama ve silme testi](../tests/retention.sql)
- [x] 03.07 Migration’ları sürümle. Boş kurulum, önceki 2.0 sürümünden yükseltme, veri bütünlüğü ve başarısız dağıtımdan geri dönüşü test ortamında dene. [Şema ve doğrulama](../db/README.md)

## 04 · Backend, Gemini ve ekonomi

Onaylı akışların sunucu sözleşmelerini mobil istemcilerle birlikte doğrula.

- [x] 04.01 OpenAPI ve DTO’ları sürümle. Girdi doğrulama, sahiplik, sayfalama, hata kodları, iptal ve eski mobil sürümle uyumluluğu sözleşme testlerine bağla. [V1 OpenAPI](../backend/contracts/v1.json) · [HTTP kabul testi](../tests/product-api.ps1)
- [ ] 04.02 E-posta kayıt/giriş/doğrulama, Google ve gerekli Apple girişi, şifre sıfırlama, oturum yenileme/iptal, profil, izin ve hesap silmeyi tamamla.
- [x] 04.03 Katalog ve yorumcu API’lerini kur. Sunucu aktiflik, fiyat, kota ve desteklenen istemci sürümünü belirlesin. Bilinmeyen türe güvenli bir kullanıcı akışı sağla. [API ve katalog testi](../tests/product-api.ps1) · [Mobil katalog](../mobile/Catalog.js)
- [x] 04.04 Teklif → onay → rezerv → işlem → sonuç/iade akışını kur. Çift tıklama, zaman aşımı, worker yeniden başlatma ve tekrar istekte bir kez ücret alındığını kanıtla. [Rezerv, tamamlanma ve iade testleri](../tests/booking.sql) · [Çoklu HTTP onayı](../tests/product-api.ps1)
- [x] 04.05 Gemini erişimini backend’de merkezileştir. Her tür için sürümlü prompt, yapılandırılmış çıktı, doğrulama, süre/token sınırı, içerik denetimi ve kontrollü hata davranışı uygula. [Sağlayıcı ve worker](../backend/GeminiReader.cs) · [Sağlayıcı ve içerik testi](../tests/GenerationChecks/Program.cs) · [Başarısız işlem iade testi](../tests/booking.sql)
- [x] 04.06 Astroloji için koordinat, tarihsel saat dilimi, efemeris ve lisans seçimini doğrula. Bilinen haritalarla hesapları test et; Gemini’ye yorum için gerekli hesap sonuçlarını ver. [Astroloji ve yorum](../docs/ASTROLOJI_VE_YORUM.md) · [USNO ve DST testleri](../tests/GenerationChecks/Program.cs) · [HTTP harita testi](../tests/product-api.ps1)
- [x] 04.07 Geçmiş, sonuç ve bildirimde aynı sahiplik ve hazır olma kuralını uygula. Push gelmese bile uygulama sunucudan durumu öğrenebilsin. [Oturum, sahiplik ve hazır olma testi](../tests/product-api.ps1)
- [ ] 04.08 Gemini kalitesi ve maliyetini en az 100 örnekle ölç. Türkçe doğallık, kart/harita verisine sadakat, zararlı iddia, geçerli şema, p50/p95, hata ve işlem maliyetini raporla.
- [x] 04.09 Ametist ekonomisini 100, 1.000 ve 10.000 işlemde modelle. Metin, görsel, ses, sunucu, depolama, reklam geliri, mağaza komisyonu ve vergileri hesaba kat. Fiyat değişikliklerini ürün sahibine onaylat. [Ametist modeli](AMETIST_EKONOMISI.md) · [Hesap betiği](ekonomi.mjs)

## 05 · Android ve iOS ürün akışları

Her satır ancak onaylı tasarım, gerçek API ve DB ile Android ve iOS kabul senaryoları geçtiğinde biter. Önizleme ekranı bu satırları kapatmaz.

- [ ] 05.01 Başlangıç, tanıtım, giriş/kayıt, politika onayı, oturum geri yükleme, profil, hesap silme ve destek ekranlarını tamamla.
- [ ] 05.02 Ana sayfa, katalog ve yorumcu seçimini tamamla. Kullanıcı falın yöntemini, gerekli girdileri, süreyi ve toplam Ametist bedelini göndermeden görsün.
- [ ] 05.03 Kahve falı: kamera ve sistem fotoğraf seçicisi, çekim kılavuzu, kalite/format kontrolü, günlük ücretsiz hak, kötü fotoğraf ve ücret iadesi senaryolarını doğrula.
- [ ] 05.04 Tarot: üç kartı elle veya rastgele seçme, geri alma ve niyet akışını tamamla. Ekran, DB ve yorumda kart kimlikleri ve pozisyonlar aynı kalsın.
- [ ] 05.05 Doğum haritası: doğum saati bilinen ve bilinmeyen durumları, yer seçimi, hesaplanan harita, görsel çark ve yorum karşılığını doğrula.
- [ ] 05.06 Solar Return: seçili yıl, dönüş konumu ve hesaplanan dönüş anıyla yıllık görünümü doğrula.
- [ ] 05.07 Transit: doğum verisi ve seçilen tarih aralığıyla geçişleri göster. Geçersiz aralık ve saat dilimi sınırlarını test et.
- [ ] 05.08 Rüya: metin girişi, hata sonrası taslağı koruma, yorum ve gizlilik akışını doğrula. Sesli anlatım seçilirse izin ve silme senaryolarını ekle.
- [ ] 05.09 Aşk uyumu: iki profil, ikinci kişinin verisi için izin, bilinmeyen saat, yorum ve paylaşımda kişisel alanları gizlemeyi doğrula.
- [ ] 05.10 Günlük burç: 12 burç, gün/dil bazında önbellek, aynı gün tekrar açma, gün değişimi ve paylaşımı tamamla.
- [ ] 05.11 Günün kartı: kart veya kişisel mesaj kararına göre reklam, önkoşullar, günlük tekrar görüntüleme ve paylaşımı doğrula.
- [ ] 05.12 Günün niyeti: onaylı günlük seçim kuralını, editoryal içeriği, erişim ve reklam kararını, paylaşmayı ve hata durumunu gerçek ürün ekranına taşı.
- [ ] 05.13 Geçmiş, bekleyen işler, sonuç detayı, beğenme, okunmamış sayısı, silme ve paylaşım önizlemesini tamamla. Bildirimden açma ve uygulamayı kapatıp geri dönme aynı sonucu versin.
- [x] 05.14 Yeni deneyimleri tek tek karara bağla: Katina, Lenormand, iskambil, melek kartı, el, rune, I Ching, mum, numeroloji, isim analizi, yükselen, sinastri, kompozit, ortak kahve/tarot, ay döngüsü ve haftalık/aylık/yıllık burç. İlk sürüme alınan her biri ayrı tasarım, kod ve test satırıyla kapanmalı. [Adayların sonraki dalga kararı](ILK_SURUM_KAPSAMI.md)
- [x] 05.15 Fal dışı adayları değerlendir: kart öğrenme/koleksiyon, kişilik ve mitoloji testleri, çift/arkadaş oyunu, günlük soru, alternatif hayat ve ortak hikâye. Seçilenlerin davet, karşılıklı onay, iptal, şikâyet ve güvenli paylaşım akışlarını teslim et. [Fal dışı modüllerin sonraki dalga kararı](ILK_SURUM_KAPSAMI.md)
- [x] 05.16 Ses ve sohbet adaylarını karara bağla. Seçilenlerde yorumcu üslubu, dinle/duraklat/devam, tekrar dinlemede maliyet, ek soru, canlı ses, mikrofon izni, kesinti, süre ve ücret onayını test et. [Ses ve sohbetin sonraki dalga kararı](ILK_SURUM_KAPSAMI.md)

## 06 · Ödeme, reklam, bildirim ve yönetim

Gerçek sağlayıcıların test ortamlarındaki sonuçları kaydet.

- [ ] 06.01 Google Play ve App Store ürünlerini kişisel RevenueCat projesiyle eşle. Satın almayı sunucuda doğrula; mağaza iptali, bekleyen ödeme, iade ve çift webhook durumlarında hakları uzlaştır.
- [ ] 06.02 Cüzdan, paketler ve satın alma geçmişini tamamla. Hoş geldin ödülü, günlük ilk kahve, reklam ödülleri ve bağımsız bonus kurallarını onaylı değerlere göre doğrula.
- [ ] 06.03 AdMob ödüllü reklam, günlük kart ve reklam sıklığını uygula. Ödülü doğrula; reklam yok, erken kapanma ve gecikmeli doğrulama durumlarında doğru hak gösterilsin.
- [ ] 06.04 FCM/APNs, cihaz token yenileme ve SignalR’ı bağla. Ön plan, arka plan, kapalı uygulama, izin reddi, çift olay, yeniden bağlantı ve derin bağlantıyı iki platformda doğrula.
- [ ] 06.05 Yönetim kapsamını onaylat. Katalog, yorumcu, prompt, fiyat/kota, destek, ödeme mutabakatı ve içerik raporlarının yetkili yönetimini; rol, MFA ve işlem kaydını doğrula.

## 07 · Mahremiyet, güvenlik ve faleyna.com

Kullanıcının gördüğü sözler ile çalışan sistemin davranışı örtüşmeli.

- [ ] 07.01 Veri envanteri, amaç, hukuki dayanak, sağlayıcı saklama ve yurt dışı aktarım koşulları için değerlendirmeyi tamamla. Gemini’ye gönderilen alanları küçült; kimlik, ödeme ve kişisel içeriğin loglara girmediğini test et.
- [ ] 07.02 Hesap ve veri silme akışını mobil, web, cihaz tokenları, ses, geçmiş ve yedekten geri dönüşte doğrula. Zorunlu finans kayıtlarının ayrı saklama politikasını belgeye bağla.
- [ ] 07.03 faleyna.com tanıtım, destek, kullanım koşulları, gizlilik ve hesap silme sayfalarını yayıma hazırla. Otomatik yorumun niteliği, izinler, reklam ve pazarlama metinlerini ürün ve hukuki değerlendirmeyle tutarlı hale getir.
- [ ] 07.04 DNS, HTTPS, doğrulanmış gönderici, SPF/DKIM/DMARC, destek ve operasyon adreslerini doğrula. Kayıt, şifre sıfırlama, hesap işlemi, satın alma ve alarm e-postalarını teslimat hatalarıyla birlikte test et.
- [ ] 07.05 Uygulama, API, DB, yükleme, prompt, maliyet suistimali, mobil saklama, bağımlılık ve secret taramalarını tamamla. Bulguların önemini, etkisini, düzeltmesini ve tekrar testini kaydet. Yayın engeli olan açıkları kapat.

## 08 · Docker, sunucu ve operasyon

Geliştirme ve test sonrasında önce izole kabul ortamında, ardından kontrollü üretim geçişinde doğrula.

- [x] 08.01 Sunucu kapasitesi, ağ, disk ve kişisel erişimi doğrula. DEV/UAT/PROD yapılandırmalarını, ayrı sırları ve en az yetkili servis hesaplarını hazırla. [Kapasite, ağ ve ortam ayrımı](UAT.md)
- [x] 08.02 API, worker ve PostgreSQL için Docker yapılandırmasını kur. DB özel ağda kalsın. Reverse proxy üzerinden faleyna.com için onaylı API adresinde HTTPS ve SignalR çalışsın. [Alan adı ve HTTPS doğrulaması](UAT.md)
- [x] 08.03 Sürümlü imaj üretme, migration, sağlık kontrolü, dağıtım ve önceki sürüme dönüşü UAT’ta dene. Eski istemciler için uyumluluk kararını belgeye bağla. [Sunucuda sürüm geri dönüşü](UAT.md)
- [ ] 08.04 Her gece şifreli, sunucudan ayrı yedek al. Yaklaşık 30 günlük döngüyü onayla. Başarısız yedeğin alarmını, güvenli eski yedek temizliğini ve izole DB’ye geri yüklemeyi fiilen doğrula.
- [ ] 08.05 Dış erişim, CPU/RAM/disk, API gecikmesi, kuyruk, Gemini bütçesi, ödeme farkı, mobil çökme, sertifika, e-posta ve yedekleri izle. Kişisel içeriksiz logları döndür. Arızayı ve düzeldiğini bildiren alarmları dene.
- [x] 08.06 Sınırlı yeniden başlatma, tekrar deneme ve kuyruk kurtarmayı arıza tatbikatında doğrula. Veri kaybı riski taşıyan işlemler insan onayı istesin. Kesinti ve geri yükleme sürelerini kaydet. [Kesinti ve kurtarma tatbikatı](UAT.md)

## 09 · Kalite ve mağazaya hazır olma

Sürüm adayı, test edilen commit ve imzalı paketle eşleşmeli.

- [ ] 09.01 Her gereksinimi ekran, API, DB ve teste bağla. Birim, entegrasyon, sözleşme ve regresyon testlerini çalıştır. Ağ kesintisi, çift işlem, eşzamanlı kota, zaman dilimi, Gemini hatası ve kesilen ödeme senaryolarını kapsa.
- [ ] 09.02 İki platformda küçük/büyük ekran, büyük yazı, ekran okuyucu, kontrast, azaltılmış hareket, bellek ve performansı ölç. API yükünü, worker kesintisini ve geri dönüşü test et.
- [ ] 09.03 Android’i fiziksel cihazda kamera, izin, giriş, reklam, push ve mağaza test satın almasıyla doğrula. Mevcut Play paket adı ve imza zinciriyle yükseltme testi yap.
- [ ] 09.04 iOS kontrollerini önemli değişikliklerde grupla. Yerel kontrollerden sonra ücretsiz kapsam doğrulanırsa GitHub macOS testini elle çalıştır. Yetkili fiziksel iPhone veya uygun cihaz erişimiyle kamera, mikrofon, giriş, APNs, ses ve satın almayı ayrıca doğrula.
- [ ] 09.05 Play Console için imzalı AAB, doğru artan sürüm kodu, test kanalı, test kullanıcıları, hesap silme URL’si, veri güvenliği, reklam ve medya izin beyanlarını tamamla. Mevcut uygulamanın güncellemesi kapalı testte kurulabilsin.
- [ ] 09.06 App Store Connect için gerçek bundle ID, sertifika, provisioning, arşiv, build numarası ve TestFlight dağıtımını tamamla. Apple üyeliği ve ücretli hizmet kararlarını ayrıca onaylat.
- [ ] 09.07 İki mağaza için ekran görüntüleri, ürün açıklaması, yaş derecesi, gizlilik etiketleri, destek bağlantıları, inceleme notları ve demo erişimini hazırla. Güncel mağaza kurallarını teslim tarihinde doğrula.
- [ ] 09.08 TestFlight ve Play test kanallarından kurulan sürümlerde UAT yap. Kritik sorunları gider, yeniden test et. Kanıtları, açık riskleri, geri dönüş planını ve ürün sahibinin sürüm kabulünü kaydet.
- [ ] 09.09 **Yayına hazır kararı:** İlk sürüme alınan tüm özellik satırları kapalı, Android/iOS imzalı paketleri test kanallarında doğrulanmış, API/DB ve operasyon kontrolleri geçmiş, mağaza başvuruları teslim edilebilir durumda olsun. Sürüm, commit, test raporları ve iki mağaza kaydını buraya bağla.

## Yayın ve sonrası

09.09 kapandığında ürün iki mağazaya gönderilmeye hazırdır. Gerçek mağaza gönderimi, canlı dağıtım ve görünür yayın ürün sahibinin ayrı kararıyla yapılır. Yayın sonrasında kademeli dağıtım, çökme oranı, kullanıcı geri bildirimi, maliyet, ödeme mutabakatı ve yedek tatbikatı sürüm bazında izlenir. Sonraki dalga özellikleri kendi kapsam listesiyle açılır.
