# Ametist ekonomisi · 5 Aralık 2026

Aylık 100, 1.000 ve 10.000 yorum için model USD cinsindendir. İlk sütunlardaki gelirler iade sonrası müşteri harcamasıdır. Ametist nakit gelirini hesaplamak için kullanılan paket tutarı bir senaryo girdisidir. Mağazadaki fiyatlara veya kullanıcı haklarına değişiklik yapılmadı.

| İşlem | Brüt | Dolaylı vergi | Mağaza payı | Reklam geliri | Metin | Görsel | Ses | Net katkı | Stres senaryosu |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 4,41 | 0,74 | 0,55 | 0,07 | 0,026 | 0,003 | 0 | −8,96 | −11,27 |
| 1.000 | 44,10 | 7,35 | 5,51 | 0,70 | 0,257 | 0,029 | 0 | 19,53 | −3,54 |
| 10.000 | 441,00 | 73,50 | 55,13 | 7,00 | 2,570 | 0,285 | 0 | 304,40 | 73,77 |

Her hacimde aylık sunucu gideri 12 USD, harici depolama 5 GB × 0,025 USD olarak varsayıldı. Ücretli yorum oranı %15, kullanım 10 Ametist, paket eşdeğeri 100 Ametist için 3 USD, iade oranı %2. Hediye, ücretsiz günlük hak ve reklamla kazanılan Ametist için mağaza geliri yazılmadı. Reklam varsayımı işlem başına 0,5 fırsat, %70 doluluk ve 2 USD eCPM. Ses ertelendiği için tüketim sıfır. Modelde ses dakikası ve maliyeti ayrıca değiştirilebilir.

Yorum başına 650 metin giriş, 480 çıkış tokenı ve işlemlerin %30'unda 950 ek görsel tokenı varsayıldı. Metin tahmininde düşünme tokenları çıkışa dahildir. Ücretli standart Gemini 2.5 Flash-Lite referans tarifesi milyon giriş/çıkış tokenı başına 0,10/0,40 USD. Gerçek model kimliği, kullanım ve hata tekrarları ölçüldüğünde tahmin girdileri güncellenir. [Google fiyatlandırması](https://ai.google.dev/gemini-api/docs/pricing)

Mağaza payı ana senaryoda vergi hariç tutarın %15'i, stres senaryosunda %30'u. İndirimli programlara katılım doğrulanmış değil. %20 dolaylı vergi yalnız duyarlılık varsayımıdır. Gerçek ülke, mağaza mutabakatı ve işletmenin vergilendirilmesi belirlenmeden net kâr çıkarılamaz. Stres senaryosunda ücretli kullanım %5, doluluk %30 olur. 1.000 işlemde bu değişiklik katkıyı 19,53 USD'den −3,54 USD'ye indirir. [Apple](https://developer.apple.com/app-store/small-business-program/) · [Google Play](https://support.google.com/googleplay/android-developer/answer/112622)

Hesabı yeniden üretmek için proje kökünde `node docs/ekonomi.mjs` çalıştırılır. [Formüller ve girdiler](ekonomi.mjs)
