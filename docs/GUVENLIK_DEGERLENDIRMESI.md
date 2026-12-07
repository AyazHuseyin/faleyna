# Güvenlik ve bağımlılık değerlendirmesi · 7 Aralık 2026

Bu kayıt `07.05` kapsamındaki yerel kod, bağımlılık, gizli bilgi, yükleme ve maliyet suistimali kontrollerini özetler. Canlı ödeme, canlı push, canlı Gemini ve üretim sunucu taramaları tamamlanana kadar `07.05` açık kalır.

| Alan | Kontrol sonucu | Açık kalan |
| --- | --- | --- |
| NuGet (`backend/Faleyna.Api.csproj`) | `dotnet list package --vulnerable --include-transitive`: bilinen açık yok (0 kayıt). | Yayın öncesi periyodik tekrar tarama. |
| npm (`package.json`) | `npm audit --omit=dev`: 22 kayıt (6 düşük, 16 orta, 0 yüksek/kritik). İncelenen `fast-xml-parser` ve `glob` paketleri yalnızca `@react-native-community/cli-*`, `@react-native/codegen`, `dev-middleware` ve `babel-jest` geliştirme/derleme araçları altındadır; üretim mobil paketinde çalışma zamanı kullanıcı girdisi almaz. | React Native sürüm yükseltme penceresinde toplu güncelleme. |
| Gizli bilgi (secret) taraması | Depoda özel anahtar, Gemini API anahtarı veya canlı token bulunmadı. | Sunucu `.env` ve mağaza imzalama dosyalarının ayrı kalıcı kontrolü. |
| API & kimlik güvenliği | PBKDF2-SHA256 (120.000 tur) parola özeti, SHA-256 oturum/yenileme belirteci, yenileme belirteci tekrar kullanımında oturum ailesi iptali, RS256 OIDC JWT doğrulama, `32 KB` genel istek gövdesi sınırı (`confirm-coffee` için `7 MB`), tekil istek anahtarı (`requestKey`) ve cüzdan başına `30` aktif teklif sınırı (`429`). | Canlı e-posta teslimatı (`07.04`), canlı Google/Apple istemci kimlikleri (`01.03`), canlı hız sınırlama ve sunucu ters vekil sertleştirme testi. |
| Yükleme ve medya | `CoffeePhoto.ForProvider` bazal JPEG doğrulaması, 2 MB sınırı, EXIF/GPS/APP/COM segmentlerini temizleme; `app.transient_photo` işlem sonunda veya 1 saatte silinir. | Fiziksel cihaz kamera/galeri izinleriyle son uçtan uca kabul. |
| Log gizliliği | `tests/preview-postgres.ps1` `api.log` taraması sentetik e-posta, parola, rüya metni ve DB parolası sızmadığını doğruladı. | Üretim log döndürme ve merkezi izleme (`08.05`). |
