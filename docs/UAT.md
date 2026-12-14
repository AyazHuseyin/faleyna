# Sunucu kabul kaydı · 5 Aralık 2026

Kişisel SSH anahtarıyla erişilen Ubuntu 24.04 sunucuda 5,8 GiB RAM ve ilk kontrolde 60 GiB boş disk görüldü. Mevcut Nginx ana sitenin 80 ve 443 portlarını kullanıyor. Ubuntu paketlerinden Docker ve Compose v2 kuruldu.

| Ortam | Compose proje adı | API'nin yerel portu | Veritabanı ve erişim |
| --- | --- | --- | --- |
| Geliştirme | faleyna_dev | 15079 | Kendi volume'u ve parolaları |
| Kabul | faleyna_uat | 15080 | Kendi volume'u, sunucuda çalışan ortam |
| Üretim | faleyna_prod | 15081 | Yayın kararında temiz volume ile başlatılır |

Her ortamın üç hizmet parolası sunucuda üretilir. Dizinler 0700, parola dosyaları 0600 izinlidir. Uygulama PostgreSQL yöneticisi olarak bağlanmaz. API yalnız okuma tablolarına ve kullanıcı işlemleri için belirli fonksiyonlara, bakım worker'ı yalnız bakım fonksiyonuna erişir. PostgreSQL'in dış port eşlemesi yoktur. .NET süreçleri container içinde ayrıcalıksız kullanıcıyla çalışır. API yalnız loopback'e bağlanır. Container logları hizmet başına 5 MB × 3 dosya ile sınırlıdır.

## Dağıtım ve geri dönüş

Kaynak revizyonundaki backend, infra ve db/migrations klasörleri aynı sürüm dizinine açılır. RELEASE kaynak revizyonu, FALEYNA_ENV ortam adıdır. Sunucuda bash infra/deploy.sh imajı etiketler, migration kilidi ve SHA-256 doğrulamasıyla şemayı ilerletir. Son adım /health/ready ile PostgreSQL'i ve beklenen şemayı denetler. /health/live süreç sağlığını denetler. UAT projesi kendi ortam dosyasını kullanır. Yayında yeni veri alanı açılması eski test ortamının silinmesini gerektirmez.

Şema değişiklikleri önce eklemeli yapılır. Önceki istemcinin zorunlu alanları, v1 yanıt tipleri ve ilgili HTTP kodları korunur. Uyuşmayan değişiklik yeni ana sözleşme sürümü gerektirir. İmaj geri dönüşü şemayı küçültmez. Veri silme, volume kaldırma veya şemayı eskiye zorla döndürme tatbikatın parçası değildir.

| Gerçek UAT tatbikatı | Sonuç |
| --- | --- |
| 2a93c45 worker dururken süre aşımına uğramış iş bırakma ve worker'ı başlatma | 2 saniyede tekrar kuyruğa alındı |
| PostgreSQL'i kontrollü durdurma ve geri başlatma | Süreç canlı kaldı, readiness 503 verdi, 7 saniyede tekrar hazır oldu |
| 2a93c45 → d6c3964 → 2a93c45 API imajı | 6 saniye, eski v1 katalog yanıtı başarılı, test kaydı korundu |
| Yeniden deneme üst sınırı | Beşinci denemeden sonra süresi dolan iş sonlandırıldı, kapalı rezerv ve ücretsiz hakkın iadesi yerel PostgreSQL testinde doğrulandı |

Tatbikat yalnız faleyna_uat projesini kullanır. Başarılı veya yarıda kalan çalıştırma DB/API/worker'ı tekrar başlatır. Temizlik yalnız o çalıştırmanın benzersiz sentetik hesabını kapsar. [Tekrar çalıştırma betiği](../infra/uat-drill.sh)

d2da6fb imajı ve sekizinci migration ile tatbikat tekrarlandı. Süresi dolan iş 3 saniyede, DB 8 saniyede geri geldi. Önceki imaja geçiş ve geri dönüş toplam 6 saniye sürdü. Son kontrolde API ve worker d2da6fb imajından çalışıyordu. Sunucuda OpenAPI v1 belgesi okundu. DEV, UAT ve PROD için bağımsız parola dosyalarının izinleri 0600 doğrulandı. Yalnız UAT servisleri başlatıldı.

`0958900` sürümü UAT ortamına kuruldu ve PostgreSQL şeması 14. migration'a yükseltildi. `faleyna_uat-db-1`, `faleyna_uat-api-1` ve `faleyna_uat-worker-1` servislerinin çalıştığı, PostgreSQL'in yalnız `internal: true` özel ağda kaldığı (dış port eşlemesi yok) ve API'nin yalnız `127.0.0.1:15080` üzerinde dinlediği doğrulandı.

## Adres ve yayın sınırı

Ürün sahibinin seçtiği tek API adresi api.faleyna.com. Alan adının bu sunucuyu çözmesi ve kendisini kapsayan sertifika dış HTTPS kabulünün önkoşullarıdır. Ana sitenin sertifikası faleyna.com ve www.faleyna.com için düzenlenmiştir. Alan adı betiği mevcut ana siteyi değiştirmeden ayrı Nginx sunucu bloğu kurar. [Alan adı kurulumu](../infra/api-domain.sh)

7 Aralık 2026'da `api.faleyna.com` A kaydı tanımlandıktan sonra `api-domain.sh` ile Let's Encrypt TLS sertifikası ve Nginx reverse proxy kurulumu tamamlandı. Dış ağdan `https://api.faleyna.com/health/ready`, `https://api.faleyna.com/openapi/v1.json` ve `https://api.faleyna.com/api/v1/wallet/packs` uçlarından HTTP 200 yanıtı; `/hubs/readings/negotiate` üzerinden WebSocket müzakeresi ve `101 Switching Protocols` yükseltmesi doğrulandı.
### Android üretim yayını

Play Console’da yeni sürümün üretim dağıtımı tamamlanıp tüm hedef kullanıcılara açıldığında, API ortamındaki `APP_LATEST_VERSION_ANDROID` değerini yayımlanan paketin `versionCode` değerine yükselt ve API yapılandırmasını yeniden uygula. Android için her yayımlanan sürüm zorunludur. İnceleme, test kanalı ve kademeli dağıtım sırasında eşiği mevcut genel sürümde tut.

`https://api.faleyna.com/api/v1/app/version?platform=android` yanıtında `minVersionCode` ve `latestVersionCode` değerlerinin ikisinin de yayımlanan kodla eşleştiğini doğrula.
