# Faleyna 2.0

Geliştirme ve mağazaya hazırlık durumu için [ana iş listesi](docs/ANA_IS_LISTESI.md).

Faleyna 2.0’ın Android, iOS, .NET API ve PostgreSQL kaynakları bu depoda geliştirilir. İlk çalışan örnekte iki mobil uygulama da API üzerinden günün niyetini okur.

| Klasör | Kullanım amacı |
|---|---|
| [android/](android/) | Google Play’deki Faleyna uygulamasının yeni Android sürümü |
| [ios/](ios/) | Faleyna’nın ilk iOS uygulaması |
| [mobile/](mobile/) | Android ve iOS tarafından paylaşılan React Native ekranları |
| [backend/](backend/) | Mobil uygulamaların ortak .NET API’si ve iş kuralları |
| [db/](db/) | PostgreSQL şeması ve önizleme için örnek veri |
| [infra/](infra/) | Docker, ortam yapılandırmaları, yayın, izleme ve yedekleme |
| [web/](web/) | faleyna.com tanıtım, gizlilik, destek ve hesap silme sayfaları |

## Yerel referanslar

Önceki GitHub sürümüne `legacy-before-2.0-20261204` etiketiyle erişilir. Yerel çalışma alanında eski Android ve backend kaynakları kardeş `faleyna/` klasöründe, ürün vizyonu ve karar kayıtları `Faleyna_2.0_Gelistirme_Paketi/docs/` altında bulunur.

İlk teknik deneme için [kurulum ve test adımları](docs/ILK_TEKNIK_DENEME.md).
