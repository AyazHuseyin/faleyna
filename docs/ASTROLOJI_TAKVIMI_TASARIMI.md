# Kişisel Astroloji Takvimi

## Ekran akışı

- Canlı Gökyüzü ekranından “Kişisel Astroloji Takvimi”ne erişilir.
- İlk ekranda haftalık 100 Ametist, yedi günlük kişisel yorum ve geçmiş bilgisi gösterilir.
- Profildeki doğum tarihi, saati ve ili önceden doldurulur. Eksikler kullanıcıdan istenir ve satın alma öncesi doğrulanır.
- Kullanıcı 100 Ametist karşılığında haftayı başlatır. Etkin hafta İstanbul takvim gününe göre başlar ve başlangıç günü dahil yedi gün sürer.
- Şeftali başlık ve mor vurgu kullanılır. Yedi gün yatay seçilir. Bugün belirgindir, geçmiş günler okunabilir ve gelecek günler tarihleri gelince açılır.
- Seçilen günün etkileri, süre bilgisi ve kişisel AI yorumu okunur. Yorum hazırlanıyor, başarısız ve yeniden dene durumları görünür.
- Geçmiş ekranında satın alınmış haftalar ve hazırlanmış günlük yorumlar listelenir. Yeni hafta satın alma kullanıcı tarafından başlatılır.

## Veri ve işlem tasarımı

- Haftalık dönem, sahibi, başlangıç ve bitiş günleri, işlem anahtarı, durum ve hesaplama için gereken doğum bilgileri sunucuda saklanır.
- Günlük yorumlar ilgili haftaya ve güne bağlı tutulur. Transit hesaplama girdisi/sonucu, yorum durumu, metin ve üretim zamanları kaydedilir.
- Kullanıcıya ait kayıtlar yalnız ilgili hesapla erişilir ve hesap silme sürecine bağlanır.
- 100 Ametist tahsilatı ve dönem açılması tek veritabanı işleminde yapılır. İşlem anahtarı tekrar denemelerde ikinci kez tahsilatı önler.
- Aynı gün yorum üretimi eşzamanlı isteklerde tek iş olarak yürütülür. Başarısız üretim tekrar denenir, tekrar ücret alınmaz.
- Kişinin kaydedilmiş yorumu aynı gün tekrar kullanılır. Haftalar arası geçmiş saklanır.
- Bildirim, otomatik yenileme ve para ile mağaza aboneliği ilk akışın parçası değildir.

## Doğrulama

- Yetersiz bakiye, eşzamanlı satın alma, yeniden deneme, başarısız üretim, İstanbul gün değişimi ve hesap silme senaryoları ayrı doğrulanmalı.
- Mevcut transit hesaplamasının gün örnekleme sıklığı ve transit başlangıç/bitiş süresini hesaplama hassasiyeti incelenmeli.
- Fiziksel cihazda form, klavye, takvim, geçmiş ve erişim akışı denenmeli.
