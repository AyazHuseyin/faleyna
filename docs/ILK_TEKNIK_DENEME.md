# İlk teknik deneme · Günün niyeti

Bu akış sentetik, kişisel veri içermeyen iki metinle dört katmanın birlikte çalışmasını sınar. Önizleme API’si yalnız Development ortamında açıktır. Aktif niyeti her istekte rastgele seçerek eski davranışı örnekler. Üretimde günlük seçimin sabitliği, hesap gereksinimi ve reklam kararı ürün analizinde ele alınacaktır.

| Bölüm | Kaynak ve işlev |
|---|---|
| Android | `android/` içinde Gradle ve ayrı debug kimliği `com.faleyna.preview`. Emülatörden ana makineye 10.0.2.2 üzerinden ulaşır. |
| iOS | `ios/` içinde Xcode ve CocoaPods hedefi. Geçici bundle ID `com.faleyna.preview`. Simülatörde localhost üzerinden bağlanır. |
| Ortak ekran | `mobile/App.js` yüklenme, sonuç, boş durum, bağlantı hatası ve yeniden deneme davranışlarını içerir. |
| API | `backend/` içinde .NET 10 ve PostgreSQL sürücüsü. `GET /api/preview/intention` dolu içerik için 200, boş katalog için 204, DB erişim hatası için 503 döndürür. |
| DB | `db/preview/001_intentions.sql` geliştirme şeması ve örnek veriyi kurar. Tekrar çalıştırılabilir. |

## Yerel geliştirme

1. PostgreSQL'de ayrı bir geliştirme veritabanı oluştur. `psql` ile bu veritabanında `db/preview/001_intentions.sql` dosyasını çalıştır.
2. Geliştirme oturumunda `ConnectionStrings__Faleyna` değişkenini o veritabanına ayarla. `ASPNETCORE_ENVIRONMENT=Development` ve `ASPNETCORE_URLS=http://127.0.0.1:5080` ile `dotnet run --project backend` çalıştır.
3. Proje kökünde `npm ci` ve `npm start` çalıştır. Android emülatörü açıkken ikinci terminalde `npm run android` kullan. macOS'ta `pod install --project-directory=ios` sonrasında `npm run ios` kullan.
4. Windows'ta API ve DB entegrasyon testi için PostgreSQL 16 ve PowerShell 7 ile `dotnet restore backend/Faleyna.Api.csproj` ardından `./tests/preview-postgres.ps1` çalıştır. Test ayrı portlar, rastgele parola ve geçici dizin kullanır.
5. iOS derlemeleri önemli platform değişikliklerinde ve sürüm adayında toplu yapılır. Önce yerel kontroller çalıştırılır. GitHub iş akışında yalnız elle tetikleme tanımlıdır. GitHub'ın elle başlatma özelliği için iş akışının varsayılan dalda da tanımlanması gerekir. İş yalnız herkese açık depoda standart macOS yürütücüsüyle başlar. Çalıştırmadan önce ücretsiz kullanım koşulları doğrulanır. Ücret ihtimali veya belirsizlik varsa iş başlatılmaz. [GitHub Actions ücretlendirmesi](https://docs.github.com/en/actions/concepts/billing-and-usage)

Bu ilk denemede mobil araç sürümleri eski projeyle uyumlu seçildi. Mağaza sürümü, üretim alan adı ve imzalama bilgileri ayrı yayın aşamasında belirlenecek. Docker'a geçerken şema kurulumu API'den ayrı yürütülecek. PostgreSQL özel ağda, API ters vekil arkasında çalışacak. Gecelik şifreli yedek, yaklaşık 30 günlük saklama, geri yükleme denemesi, log ve alarm doğrulaması canlıya geçiş işine dahil.

Android ekran testini tekrarlamak için önce `android` altında `.\gradlew.bat :app:assembleDebug -PreactNativeArchitectures=x86_64` çalıştır. Proje kökünden `./tests/preview-postgres.ps1 -AndroidEmulator Medium_Phone_API_36.0` komutunu kullan. Yerel x86_64 AVD adı farklıysa parametreyi değiştir. Test emülatörü salt okunur modda açar, APK'yı kurar ve örnek metni erişilebilirlik ağacında arar. API için 5080, Metro için 8081, emülatör için 5594 ve 5595 portları boş olmalıdır.
