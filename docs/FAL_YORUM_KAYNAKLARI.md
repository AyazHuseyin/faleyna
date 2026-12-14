# Faleyna 2.0 — Hesaplama Kuralları, Kaynak Çerçeveleri ve Yorum İlkeleri

Bu belge; `docs/ANA_IS_LISTESI.md` kapsamındaki astroloji, numeroloji ve geleneksel fal türlerinin sunucu hesaplama kurallarını, kaynak çerçevelerini ve yorum ilkelerini kayıt altına alır.

## 1. Günlük Mini Burç Uyumu (`MiniCompatibilityScorer.cs`)

- **Efemeris:** `AstroChart.CalculateLiveSky` (CosineKitty *Astronomy Engine*) kullanılarak seçili **İstanbul gününün öğle anı (`09:00 UTC`)** üzerinden Ay fazı/açısı, Güneş, Ay, Merkür, Venüs, Mars, Jüpiter, Satürn, Uranüs ve Neptün yerleşimleri ile Merkür/Venüs retroları deterministik biçimde hesaplanır.
- **Sıra Bağımsızlığı ve Tekrar Edilebilirlik:** Burç çifti alfabetik kanonik sıraya (`CanonicalA <= CanonicalB`) indirgenir. Aynı İstanbul günü içinde aynı çift hangi sırada sorulursa sorulsun (`Oğlak–Terazi` == `Terazi–Oğlak`) birebir aynı puan (`55–98`) ve etken listesi üretilir.
- **Puanlama Bileşenleri:**
  1. **Temel Sinastri Burç Açısı (`69.0 – 83.0`):**
     - Aynı element / Üçgen (`120°`, 4 burç): `83.0`
     - Uyumlu element / Altmışlık (`60°`, 2 burç): `80.0`
     - Aynı burç / Kavuşum (`0°`, 0 burç): `78.0`
     - Karşıt burç (`180°`, 6 burç): `76.0`
     - Yarı altmışlık / Beşlik (`30°`/`150°`, 1 veya 5 burç): `71.5`
     - Kare (`90°`, 3 burç — ör. `Oğlak–Terazi`): `69.0`
  2. **Günlük Hızlı Gezegen Transitleri (`Orb <= 14.0°`):** Ay (`×1.45`), Venüs (`×1.25`), Güneş (`×0.95`), Merkür (`×0.90`), Mars (`×0.80`) konumlarının iki burcun ekliptik orta noktasına yaptığı kavuşum, üçgen, altmışlık, kare ve karşıtlık açıları yakınlığa (`1 - orb / 14`) göre puana eklenir veya eksiltilir.
  3. **Yönetici Gezegenlerin Anlık Açısı (`Orb <= 9.0°`):** İki burcun geleneksel yöneticilerinin (`Koç/Akrep: Mars`, `Boğa/Terazi: Venüs`, `İkizler/Başak: Merkür`, `Yengeç: Ay`, `Aslan: Güneş`, `Yay/Balık: Jüpiter`, `Oğlak/Kova: Satürn`) gün içindeki açısı puanı etkiler.
  4. **Ay Fazı Dalga Etkisi ve Retrolar:** Ay faz açısı (`0–360°`) günlük hassas salınım sağlar; Merkür retrosu (`-1.8`) ve Venüs retrosu (`-2.2`) aktifken dikkat etkeni olarak düşülür.
- **AI Görevi:** Sunucuda hesaplanan `%puan` ve aktif gökyüzü etkenleri `DailyAiRequestWorker` istemine verilir. AI yeni puan uydurmaz; yalnızca bu verilere dayanarak günlük yorumu yazar (`compat_v3_{a}_{b}` anahtarıyla İstanbul gününe önbelleklenir).

## 2. Sunucu Taraflı Pisagor Numerolojisi (`NumerologyCalculator.cs`)

- **Harf–Sayı Tablosu (Türkçe Harfler Dahil):**
  - `1`: A, J, S, Ş
  - `2`: B, K, T
  - `3`: C, Ç, L, U, Ü
  - `4`: D, M, V
  - `5`: E, N, W
  - `6`: F, O, Ö, X
  - `7`: G, Ğ, P, Y
  - `8`: H, Q, Z
  - `9`: I, İ, R
- **Türkçe Sesli Harfler (`Ruh Güdüsü` için):** A, E, I, İ, O, Ö, U, Ü (`tr-TR` kültüründe `ı -> I`, `i -> İ`). Diğer harfler **Kişilik** sayısını oluşturur.
- **Ana Sayı (Master Number) Koruması:** İndirgeme sırasında `11`, `22` ve `33` değerleri korunur.
- **Hesaplanan 5 Çekirdek Sayı:**
  1. **Yaşam Yolu:** `İndirge(İndirge(Yıl) + İndirge(Ay) + İndirge(Gün))`
  2. **Kader / İfade:** Her ad/soyad kelimesindeki tüm harfler toplanıp kelimeler arası indirgenir ve toplanır.
  3. **Ruh Güdüsü (İçsel Arzu):** Kelimelerdeki Türkçe sesli harfler üzerinden hesaplanır.
  4. **Kişilik (Dış İzlenim):** Kelimelerdeki sessiz harfler üzerinden hesaplanır.
  5. **Kişisel Yıl:** `İndirge(İndirge(Doğum Ayı) + İndirge(Doğum Günü) + İndirge(İstanbul Yılı))`
- **Bilimsel/Sembolik Çerçeve:** Hesaplar sunucuda deterministik yapılır ve geleneksel Pisagor numerolojisi sembolizmiyle farkındalık amaçlı yorumlanır; kesin kehanet veya bilimsel teşhis iddiası kurulmaz.

## 3. Geleneksel Fal Çerçeveleri ve Kaynak Referansları

- **Türk Kahvesi Falı:** Türk kahvesi fincan sembolü ve bölge konumlama geleneği esas alınır ([Türk Kahvesi Kültürü PDF](https://teda.ktb.gov.tr/Eklenti/6594%2Cturkishcoffeeculturepdf.pdf), [Tasseografi Sembol İndeksi](https://tasseography.org/symbol-index.html)). Ağız/kenar yakın gündem, gövde gelişen süreç, dip/taban temel duygular, tabak ise hane/çevre akışıdır; yalnızca fotoğrafta seçilebilen şekiller ve yan yana gelen sembol ilişkileri yorumlanır.
- **El Falı:** Geleneksel el falı temel çizgi anatomisi esas alınır ([Palmistry Kitap Kaynağı](https://tile.loc.gov/storage-services/public/gdcmassbookdig/palmistry00swee/palmistry00swee.pdf), [Temel El Çizgileri](https://psychicvancouverbc.ca/blog/psychic/palmistry-basics-the-major-lines-of-the-hand/)). Kalp çizgisi (parmak altı), baş/akıl çizgisi (orta yatay), yaşam çizgisi (başparmak kavisi) ve seçilebiliyorsa kader çizgisi konum ve görünümüne göre yorumlanır; bilimsel olarak yaşam çizgisi uzunluğuyla ömür süresi arasında bağ olmadığından yaşam süresi/sağlık tanısı iddiası kesinlikle yasaktır.
- **Kart Açılımları (Tarot, Katina, İskambil, Melek):** Her seçilen kart adıyla, pozisyon göreviyle ve diğer seçilen kartlarla etkileşimiyle ele alınır; seçilmeyen kart uydurulmaz.
- **Görsel Gizliliği:** Kahve ve el falı fotoğrafları EXIF temizliğinden geçirilerek geçici işlem için bellekte tutulur, yorum tamamlandığında veya başarısız iş temizliğinde otomatik silinir.
