# PostgreSQL şemasını kurma ve doğrulama

Teknik önizleme `preview` şemasında çalışır. Yeni veri modeli `app` şemasındadır. Eski sunucudan veri aktarımı gerekmez. Yerel geliştirme DB’si için PGHOST, PGPORT, PGDATABASE, PGUSER ve PGPASSWORD ayarlandıktan sonra PowerShell 7 ile `./db/migrate.ps1 -Psql <psql-yolu>` çalıştırılır. Üretim hesabı ve uygulama rolü ayrı operasyon işidir.

| Sürüm | Tablolar ve kullanım |
|---|---|
| 001 | E-posta tekilliği, dış kimlik, özetlenmiş oturum belirteci, cihaz ve sürümlü politika onayı. Hesap silinince ilişkili oturum, cihaz ve onaylar silinir. |
| 002 | Yedi mevcut tür, 78 kartın yeni içerik kodları, üç seçim pozisyonu, varlık hakları, günlük metin, yorumcu ve teklif edilebilir türler. Türler başlangıçta kapalıdır. Onaylı fiyat, profil ve hak kanıtı ayrı ürün verisidir. Kart adları yeni kimliklerdir. |
| 003 | İstek ve tekil tekrar anahtarı, durum geçişi, sıralı kart seçimi, sonuç, okunma/beğeni, saat dilimine duyarlı zaman ve sahiplik filtreli imleçli geçmiş. API sahibin kimliğini oturumdan sağlayacaktır. |
| 004 | Cüzdan, kullanılabilir ve rezerve bakiye, hareket, fiyat teklifi, rezerv, kota, mağaza işlemi, reklam ve iade. Uygulama hareketi ve bakiye değişimini aynı transaction içinde post_entry ile yazar. Mağaza doğrulaması ve kota politikası sonraki servis işidir. |
| 005 | İş, kilit süresi, tekrar deneme zamanı, bildirim olayı, sürümlü talimat/model ve günlük toplu maliyet. Ses ve sosyal ürünler henüz seçilmedi. Seçim olursa ilgili şema yeni migration olarak eklenecek. |

Her migration kilit altında tek transaction olarak çalışır. Başarıyla uygulanan dosyanın sürümü ve SHA-256 özeti kaydedilir. Uygulanmış dosyaya düzenleme yerine yeni numaralı dosya eklenir. Başarısız migration önceki şemayı korur. Başarıyla yayımlanmış sürümün geri alınması uyumlu önceki uygulama ve gerektiğinde ayrı veri geri yükleme planı gerektirir.

**Yerel kabul testi:** `./tests/preview-postgres.ps1 -SchemaTests` geçici PostgreSQL 16 kurar. İlk sürüme kayıt ekler, başarısız migration sonrası eski veriyi/şemayı kontrol eder, son sürüme yükseltir ve tekrar uygular. 2.500 sentetik yorumla kullanıcı ve sayfa sınırı, 10 bağlantıdan 100 işlemle tekil kredi ve rezerv toplamları sınanır. Üretim sunucusu, gerçek hesap ve gerçek ödeme kullanılmaz.
