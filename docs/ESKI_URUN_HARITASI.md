# Eski ürünün işlev haritası

Kaynak yolları yerel faleyna/ dizinine göredir. Mobil buton ve form olayları [etkileşim envanterinde](EKRAN_ETKILESIMLERI.md), görsel ve katalog verileri [içerik envanterinde](ICERIK_ENVANTERI.md) bulunur.

## Ekran → işlev → veri

| Ekranlar (App.tsx:130–152) | API ailesi ve işlem | İlgili veri |
|---|---|---|
| AuthGate, Init | Başlangıç yönlendirmesi; Init me/refresh ile oturumu denetler | Users, RefreshTokens ve cihazdaki oturum |
| Login, Register | auth/login, google, register; politika onayı ve ilk 25 Ametist | Users, UserBalances, RefreshTokens, UserLoginHistories |
| ForgotPassword, VerifyResetCode, ResetPassword | auth/request-reset, verify-reset, reset-password; kod ve yeni parola | PasswordResetCodes, Users |
| Home | Burç seç, niyet al, günlük kart aç ve paylaş; burç Türkiye günü/burç ile önbellekte, niyet her çağrıda seçilir | DailyHoroscopeCaches, DailyIntentions, UserDailyCards, UserAdRewardLogs |
| ChooseFortuneType, Advisors, Commentator | Aktif türleri ve yorumcuları al; seçili yorumcu, fiyat ve hedef ekranla devam et | FortuneTypes, FortuneCommentators |
| CoffeeUpload | Kamera/galeri, dört yuva ve en az üç fotoğraf; UTC gününde ilk kahve ücretsiz | FortuneRequests, FortuneCommentators, UserBalances, UserBalanceHistories |
| TarotCardSelection | Kart listesinden üç seçim, elle/rastgele seçim ve niyet; servis seçim adlarını kullanır | TarotCards, FortuneRequests ve bakiye hareketi |
| StarMap, SolarReturn, Transit | Doğum bilgisi; güneş dönüşünde yıl, transitte tarih aralığı; yorumcu talimatı ve model çağrısı | FortuneRequests, FortuneCommentators ve bakiye hareketi |
| Dream, Compatibility | Rüya metni veya iki kişinin doğum bilgileriyle yorum iste | FortuneRequests, FortuneCommentators ve bakiye hareketi |
| FortuneHistory, HistoryDetail | Hazır/bekleyen geçmiş, detay, beğeni ve okundu; sunucu saati ve okunmamış sayı | FortuneRequests, FortuneTypes, FortuneCommentators |
| Balance, PurchaseHistory | Bakiye, mağaza işlemi onayı, ödüllü reklam, bonus ve satın alma geçmişi | UserBalances, UserBalanceHistories, UserAdRewardLogs, UserPurchaseLogs |
| Profile | Profil oku/güncelle, destek, bildirim izni, çıkış, hesap kapatma | Users, UserDevices, RefreshTokens |

## API sözleşme dizini

Kaynak dizinleri: faleynaBackend/FaleynaBackend.API/Controllers ve faleynaBackend/FaleynaBackend.Application/Services. Her satırdaki imza, bağlanan DTO veya skaler parametreyi gösterir. Kimlik bağlamı ve yanıt ayrıntıları belirtilen controller aksiyonundadır. Tablo sütunu, servis gövdesindeki doğrudan EF erişimlerini listeler; ilişkiler ve yardımcı metotlar ek tablolara dokunabilir.

| Uç | Controller ve satır | İmza | Servis ve satır | Doğrudan EF erişimi |
|---|---|---|---|---|
| GET /api/adpolicy | AdPolicyController.cs:24 | `public async Task<ActionResult<AdPolicyResponseDto>> GetAdPolicy()` | AdPolicyService.cs:19 | — |
| POST /api/adpolicy/log | AdPolicyController.cs:51 | `public async Task<ActionResult> LogAdPolicyUpdate([FromBody] AdPolicyLogRequestDto request)` | AdPolicyService.cs:46 | — |
| POST /api/adpolicy/status | AdPolicyController.cs:76 | `public async Task<ActionResult> ReportAdPolicyStatus([FromBody] AdPolicyStatusRequestDto request)` | AdPolicyService.cs:70 | — |
| POST /api/auth/register | AuthController.cs:21 | `public async Task<IActionResult> Register([FromBody] RegisterRequest request)` | AuthService.cs:60 | Users, UserBalances |
| POST /api/auth/reactivate-account | AuthController.cs:28 | `public async Task<IActionResult> ReactivateAccount([FromBody] ReactivateAccountRequest request)` | AuthService.cs:116 | Users |
| POST /api/auth/login | AuthController.cs:36 | `public async Task<IActionResult> Login([FromBody] LoginRequest request)` | AuthService.cs:135 | Users, UserLoginHistories, RefreshTokens |
| GET /api/auth/me | AuthController.cs:59 | `public IActionResult Me()` | Controller içinde | — |
| POST /api/auth/refresh | AuthController.cs:76 | `public async Task<IActionResult> RefreshToken([FromBody] RefreshTokenRequest request)` | AuthService.cs:293 | RefreshTokens, Users |
| POST /api/auth/logout | AuthController.cs:90 | `public async Task<IActionResult> Logout([FromBody] LogoutRequest request)` | AuthService.cs:356 | RefreshTokens |
| POST /api/auth/google | AuthController.cs:103 | `public async Task<IActionResult> GoogleLogin([FromBody] GoogleLoginRequest request)` | Controller içinde | — |
| POST /api/auth/request-reset | AuthController.cs:144 | `public async Task<IActionResult> RequestReset([FromBody] ResetRequestDto request)` | AuthService.cs:576 | Users, PasswordResetCodes |
| POST /api/auth/verify-reset | AuthController.cs:150 | `public async Task<IActionResult> VerifyResetCode([FromBody] VerifyResetCodeDto dto)` | AuthService.cs:643 | PasswordResetCodes |
| POST /api/auth/reset-password | AuthController.cs:156 | `public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordDto dto)` | AuthService.cs:661 | PasswordResetCodes, Users, RefreshTokens |
| POST /api/device/register-push-token | DeviceController.cs:25 | `public async Task<IActionResult> RegisterPushToken([FromBody] RegisterPushTokenRequest request, CancellationToken ct)` | DeviceService.cs:48 | UserDevices |
| GET /api/fortunecommentators/get-advisors-by-type | FortuneCommentatorsController.cs:17 | `public async Task<IActionResult> GetByType([FromQuery] string type)` | FortuneCommentatorService.cs:16 | FortuneCommentators, FortuneRequests |
| GET /api/fortune/get-all-fortune-type | FortuneController.cs:23 | `public async Task<IActionResult> GetAll()` | FortuneService.cs:70 | FortuneTypes |
| POST /api/fortune/coffee-upload | FortuneController.cs:29 | `public async Task<IActionResult> UploadCoffeeFortune([FromForm] CoffeeUploadRequest request)` | FortuneService.cs:91 | Users, FortuneCommentators, FortuneRequests, UserBalanceHistories |
| GET /api/fortune/history | FortuneController.cs:55 | `public async Task<IActionResult> GetHistory( [FromQuery] int page = 1, [FromQuery] int size = 10, [FromQuery] List<string>? types = null )` | FortuneService.cs:198 | FortuneRequests |
| GET /api/fortune/history-pending | FortuneController.cs:72 | `public async Task<IActionResult> GetPendingHistory( [FromQuery] int page = 1, [FromQuery] int size = 10, [FromQuery] List<string>? types = null )` | FortuneService.cs:277 | FortuneRequests |
| GET /api/fortune/detail/{id} | FortuneController.cs:96 | `public async Task<IActionResult> GetFortuneDetail(Guid id)` | FortuneService.cs:341 | FortuneRequests |
| POST /api/fortune/feedback | FortuneController.cs:111 | `public async Task<IActionResult> SubmitFeedback([FromBody] FeedbackRequestDto dto)` | FortuneService.cs:391 | FortuneRequests |
| GET /api/fortune/daily/horoscope/{sign} | FortuneController.cs:127 | `public async Task<IActionResult> GetDailyHoroscopeComment(string sign)` | FortuneService.cs:470 | DailyHoroscopeCaches |
| GET /api/fortune/tarot/cards | FortuneController.cs:145 | `public async Task<ActionResult<ServiceResponse<List<TarotCardDto>>>> GetAllTarotCards()` | FortuneService.cs:526 | TarotCards |
| POST /api/fortune/create-tarot | FortuneController.cs:152 | `public async Task<IActionResult> CreateTarotFortune([FromBody] TarotFortuneRequestDto request)` | FortuneService.cs:551 | Users, FortuneCommentators, UserBalances, TarotCards, FortuneRequests, UserBalanceHistories |
| POST /api/fortune/star-map | FortuneController.cs:175 | `public async Task<IActionResult> CreateStarMapComment([FromBody] StarMapRequestDto request)` | FortuneService.cs:667 | Users, FortuneCommentators, UserBalances, FortuneRequests, UserBalanceHistories |
| POST /api/fortune/solar-return | FortuneController.cs:198 | `public async Task<IActionResult> CreateSolarReturnComment([FromBody] SolarReturnRequestDto request)` | FortuneService.cs:770 | Users, FortuneCommentators, UserBalances, FortuneRequests, UserBalanceHistories |
| POST /api/fortune/transit | FortuneController.cs:220 | `public async Task<IActionResult> CreateTransitComment([FromBody] TransitRequestDto request)` | FortuneService.cs:874 | Users, FortuneCommentators, UserBalances, FortuneRequests, UserBalanceHistories |
| POST /api/fortune/dream | FortuneController.cs:242 | `public async Task<IActionResult> CreateDreamComment([FromBody] DreamRequestDto request)` | FortuneService.cs:993 | Users, FortuneCommentators, UserBalances, FortuneRequests, UserBalanceHistories |
| POST /api/fortune/ask_uyumu | FortuneController.cs:258 | `public async Task<IActionResult> AskUyumu([FromBody] CompatibilityRequestDto request)` | FortuneService.cs:1087 | Users, FortuneCommentators, UserBalances, FortuneRequests, UserBalanceHistories |
| GET /api/fortune/daily-intention | FortuneController.cs:273 | `public olacaksa kaldır public async Task<ActionResult<ServiceResponse<DailyIntentionDto>>> GetDailyIntention()` | FortuneService.cs:1221 | DailyIntentions |
| GET /api/fortune/daily-card | FortuneController.cs:291 | `public olacaksa kaldır public async Task<ActionResult<ServiceResponse<DailyCardDto>>> GetDailyCard()` | FortuneService.cs:1259, GeminiService.cs:473 | Users, UserDailyCards, UserAdRewardLogs |
| GET /api/fortune/daily-card/status | FortuneController.cs:309 | `public olacaksa kaldır public async Task<ActionResult<ServiceResponse<DailyCardStatusDto>>> GetDailyCardStatus()` | FortuneService.cs:1406 | UserDailyCards |
| GET /api/fortune/unread-count | FortuneController.cs:327 | `public olacaksa kaldır public async Task<ActionResult<ServiceResponse<UnreadCountDto>>> GetUnreadCount()` | FortuneService.cs:1435 | FortuneRequests |
| POST /api/purchase/confirm | PurchaseController.cs:20 | `public async Task<IActionResult> ConfirmPurchase([FromBody] ConfirmPurchaseRequest request)` | PurchaseService.cs:52 | UserPurchaseLogs, Users, UserBalanceHistories |
| GET /api/purchase/history | PurchaseController.cs:33 | `public async Task<IActionResult> GetPurchaseHistory([FromQuery] int skip = 0, [FromQuery] int take = 10)` | PurchaseService.cs:160 | UserPurchaseLogs |
| POST /api/reward/watch | RewardController.cs:21 | `public async Task<IActionResult> WatchAdAsync()` | RewardService.cs:43 | Users, UserAdRewardLogs, UserBalanceHistories |
| GET /api/reward/status | RewardController.cs:36 | `public async Task<IActionResult> GetRewardStatus()` | RewardService.cs:128 | UserAdRewardLogs |
| POST /api/reward/add-fifty | RewardController.cs:47 | `public async Task<IActionResult> AddFiftyAmethyst()` | RewardService.cs:152 | Users, UserBalanceHistories |
| POST /api/reward/watch-daily-card | RewardController.cs:62 | `public async Task<IActionResult> WatchAdForDailyCard()` | RewardService.cs:213 | UserAdRewardLogs |
| GET /api/user/get-my-balance | UserController.cs:30 | `public async Task<IActionResult> GetMyBalance()` | UserService.cs:27 | Users |
| GET /api/user/get-profile | UserController.cs:49 | `public async Task<IActionResult> GetUserProfile()` | UserService.cs:92 | Users |
| POST /api/user/update-profile | UserController.cs:67 | `public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest request)` | UserService.cs:122 | Users |
| DELETE /api/user/delete-account | UserController.cs:83 | `public async Task<IActionResult> DeleteAccount()` | UserService.cs:180 | Users |

## Veri modeli ve web sayfaları

- Users → User (AppDbContext.cs:14).
- UserLoginHistories → UserLoginHistory (AppDbContext.cs:15).
- RefreshTokens → RefreshToken (AppDbContext.cs:16).
- PasswordResetCodes → PasswordResetCode (AppDbContext.cs:17).
- UserBalances → UserBalance (AppDbContext.cs:18).
- UserBalanceHistories → UserBalanceHistory (AppDbContext.cs:19).
- FortuneTypes → FortuneType (AppDbContext.cs:20).
- FortuneCommentators → FortuneCommentator (AppDbContext.cs:21).
- FortuneRequests → FortuneRequest (AppDbContext.cs:22).
- UserPurchaseLogs → UserPurchaseLog (AppDbContext.cs:23).
- UserAdRewardLogs → UserAdRewardLog (AppDbContext.cs:24).
- DailyHoroscopeCaches → DailyHoroscopeCache (AppDbContext.cs:25).
- TarotCards → TarotCard (AppDbContext.cs:26).
- DailyIntentions → DailyIntention (AppDbContext.cs:27).
- UserDailyCards → UserDailyCard (AppDbContext.cs:28).
- UserDevices → UserDevice (AppDbContext.cs:31).

**website/index.html**

- Satır 19 · Faleyna → /
- Satır 58 · Gizlilik → /gizlilik
- Satır 59 · Hesap silme → /hesap-silme

**website/gizlilik/index.html**

- Satır 14 · Faleyna → /
- Satır 49 · destek@faleyna.com → mailto:destek@faleyna.com
- Satır 53 · Hesap silme → /hesap-silme

**website/hesap-silme/index.html**

- Satır 14 · Faleyna → /
- Satır 31 · destek@faleyna.com → mailto:destek@faleyna.com
- Satır 44 · Gizlilik → /gizlilik

## Yeni ürüne aktarılan kararlar ve açık farklar

- Günün niyeti eski serviste her çağrıda yeniden seçilir (FortuneService.cs:1221). Sabit günlük sonuç bir ürün kararıdır. Günün kartı ise kullanıcı ve güne göre saklanan kişisel metindir (aynı dosya:1259).
- Mobil kahve ekranı dört yuva gösterir (CoffeeUploadScreen.tsx:139), servis üçten azını reddeder (FortuneService.cs:100). Ücretsiz ilk hakkın başarısız yorumda korunması ürün kararına bağlıdır.
- Tarot istemcisi sıralı seçim gönderir (TarotCardSelectionScreen.tsx:116); sorgu sırasını kart pozisyonu olarak kullanmamak gerekir. Yeni testte seçilen, saklanan ve yorumlanan sıra aynı olmalı (FortuneService.cs:551).
- HistoryDetailScreen.tsx:177 okundu bildirimi gönderir; fortuneService.ts:225 içindeki mark-read için FortuneController içinde eşleşen aksiyon bulunmadı. Detay sorgusu zaten okundu alanını güncelliyor (FortuneService.cs:341). Yeni sözleşmede tek işlem belirle ve iki defa açıldığında sayacın yalnız bir kez değiştiğini test et.
- Web hesap silme metni ve eski UserService.cs:180 pasifleştirmeyi tarif eder. Yeni veri silme süreci ile web açıklaması birlikte kabul edilecek.
- Kaynaklarda canlı fiyat ve katalog kayıtları yok. Kod referansı ile çalıştığı cihazda veya üretimde doğrulanmış davranış ayrı kayıtlardır.

## DTO alan dizini

Yollar eski faleynaBackend/FaleynaBackend.Application/DTOs dizinine göredir. Alanlar kaynak tipin tanımında yer alır; kayıtlar gerçek kullanıcı verisi içermez.

| Dosya | Tanım ve satır | Alanlar |
|---|---|---|
| AdPolicy/AdPolicyDto.cs | AdPolicyDto · 5 | AdsEnabled, AppOpen, Banner, Interstitial, Rewarded, Intention, Compatibility |
| AdPolicy/AdPolicyDto.cs | AppOpenPolicyDto · 16 | Enabled, CooldownMs, SessionLimit, DailyLimit, DelayAfterContentMs |
| AdPolicy/AdPolicyDto.cs | BannerPolicyDto · 25 | Enabled, ShowPlaceholder, PlaceholderColor |
| AdPolicy/AdPolicyDto.cs | InterstitialPolicyDto · 32 | Enabled, CooldownMs, SessionLimit, DailyLimit, HomeZodiac, HistoryDetail |
| AdPolicy/AdPolicyDto.cs | HomeZodiacPolicyDto · 42 | Enabled, CooldownMs, SessionLimit, DailyLimit |
| AdPolicy/AdPolicyDto.cs | HistoryDetailPolicyDto · 50 | Enabled, CooldownMs, SessionLimit, DailyLimit, DelayAfterContentMs |
| AdPolicy/AdPolicyDto.cs | RewardedPolicyDto · 59 | Enabled, CooldownMs, Balance, DailyCard |
| AdPolicy/AdPolicyDto.cs | BalancePolicyDto · 67 | Enabled, CooldownMs, DailyLimit, RewardPerAd |
| AdPolicy/AdPolicyDto.cs | DailyCardPolicyDto · 75 | Enabled, UnlockRequired |
| AdPolicy/AdPolicyDto.cs | IntentionPolicyDto · 81 | Enabled, FirstFree, CooldownMs, UseInterstitial |
| AdPolicy/AdPolicyDto.cs | CompatibilityPolicyDto · 89 | AdsEnabled |
| AdPolicy/AdPolicyDto.cs | AdPolicyResponseDto · 95 | Success, Data, Version, Message |
| AdPolicy/AdPolicyDto.cs | AdPolicyLogRequestDto · 103 | Version, Type, Timestamp, Platform |
| AdPolicy/AdPolicyDto.cs | AdPolicyStatusRequestDto · 123 | AdsEnabled, LastUpdate, Version, Errors, Timestamp, Platform |
| Ads/RewardResultDto.cs | RewardResultDto · 9 | NewBalance, RemainingQuota, Message |
| Ads/RewardStatusDto.cs | RewardStatusDto · 9 | CanWatchAd, RemainingQuota |
| Auth/GoogleLoginRequest.cs | GoogleLoginRequest · 9 | IdToken, IpAddress, DeviceInfo, AppVersion, PrivacyConsent, PrivacyPolicyVersion |
| Auth/LoginRequest.cs | LoginRequest · 3 | Email, Password, AppVersion, DeviceInfo, IpAddress |
| Auth/LoginResponse.cs | LoginResponse · 3 | AccessToken, RefreshToken, ExpireAt, FullName, UserId, PrivacyConsentGiven, PrivacyPolicyVersionAccepted, MustReconsent |
| Auth/LogoutRequest.cs | LogoutRequest · 3 | UserId, RefreshToken, RevokeAll |
| Auth/ReactivateAccountRequest.cs | ReactivateAccountRequest · 9 | Email |
| Auth/RefreshTokenRequest.cs | RefreshTokenRequest · 3 | RefreshToken, IpAddress, DeviceInfo |
| Auth/RefreshTokenResponse.cs | RefreshTokenResponse · 3 | AccessToken, RefreshToken, ExpireAt |
| Auth/RegisterRequest.cs | RegisterRequest · 3 | FirstName, LastName, Email, PhoneNumber, Password, PrivacyConsent |
| Auth/ResetPasswordDto.cs | ResetPasswordDto · 9 | Email, ResetToken, NewPassword |
| Auth/ResetRequestDto.cs | ResetRequestDto · 9 | Email |
| Auth/VerifyResetCodeDto.cs | VerifyResetCodeDto · 9 | Email, Code |
| Fortune/CoffeeUploadRequest.cs | CoffeeUploadRequest · 4 | AdvisorId, UserId, AdvisorPrice, Images |
| Fortune/CompatibilityPartnerDto.cs | CompatibilityPartnerDto · 9 | BirthDate, BirthTime, IsTimeKnown, City, District |
| Fortune/CompatibilityRequestDto.cs | CompatibilityRequestDto · 10 | PartnerA, PartnerB, AdvisorId, AdvisorPrice |
| Fortune/DailyCardDto.cs | DailyCardDto · 9 | Title, Message, Motto, Date, AlreadyOpened |
| Fortune/DailyCardStatusDto.cs | DailyCardStatusDto · 9 | AlreadyOpened, HasCard, Date |
| Fortune/DailyIntentionDto.cs | DailyIntentionDto · 9 | Id, Text |
| Fortune/DreamRequestDto.cs | DreamRequestDto · 9 | AdvisorId, AdvisorPrice, DreamText |
| Fortune/FeedbackRequestDto.cs | FeedbackRequestDto · 9 | FortuneId, IsLiked |
| Fortune/FortuneCommentatorDto.cs | FortuneCommentatorDto · 3 | Id, Name, Motto, Description, AvatarUrl, Price, PageUrl, FortuneTypeName, IsFreeToday |
| Fortune/FortuneDetailDto.cs | FortuneDetailDto · 9 | Id, FortuneType, AdvisorName, AdvisorAvatarUrl, CreatedAt, ResultText, IsLiked |
| Fortune/FortuneHistoryDto.cs | FortuneHistoryDto · 9 | Id, AdvisorName, AdvisorAvatarUrl, FortuneType, CreatedAt, ReadAt, Summary, IsUnread |
| Fortune/FortuneTypeDto.cs | FortuneTypeDto · 3 | Id, Name, Description, IconUrl, PageUrl, Price |
| Fortune/PendingFortuneDto.cs | PendingFortuneDto · 9 | Id, AdvisorName, AdvisorAvatarUrl, FortuneType, CreatedAt, ReadyAt |
| Fortune/SolarReturnRequestDto.cs | SolarReturnRequestDto · 9 | BirthDate, BirthTime, City, District, Gender, Intention, AdvisorId, AdvisorPrice, SolarYear |
| Fortune/StarMapRequestDto.cs | StarMapRequestDto · 9 | BirthDate, BirthTime, City, District, Gender, Intention, AdvisorId, AdvisorPrice |
| Fortune/TarotCardDto.cs | TarotCardDto · 9 | Id, Name, ImageUrl, Description, Order, Keywords, MeaningUpright, MeaningReversed, Category, Suit |
| Fortune/TarotFortuneRequestDto.cs | TarotFortuneRequestDto · 9 | CardIds, Comment, AdvisorId, AdvisorPrice |
| Fortune/TransitRequestDto.cs | TransitRequestDto · 9 | BirthDate, BirthTime, City, District, Gender, Intention, AdvisorId, AdvisorPrice, StartDate, EndDate |
| Fortune/UnreadCountDto.cs | UnreadCountDto · 9 | Count |
| Gemini/AiCommentParseResult.cs | AiCommentParseResult · 9 | CanComment, Comment, Reason |
| Gemini/GeminiRequest.cs | GeminiRequest · 9 | Prompt, Base64Images |
| Purchases/ConfirmPurchaseRequest.cs | ConfirmPurchaseRequest · 9 | ProductId, TransactionId, RawPayload, Price, Provider |
| Purchases/PurchaseHistoryItemDto.cs | PurchaseHistoryItemDto · 9 | ProductName, CreatedAt, Provider, Price, IsVerified |
| Purchases/PurchaseResultDto.cs | PurchaseResultDto · 9 | NewBalance, Message |
| User/ProfileDto.cs | ProfileDto · 9 | FullName, Email, BirthDate, Gender, RelationshipStatus, JobStatus, Phone |
| User/UpdateProfileRequest.cs | UpdateProfileRequest · 9 | BirthDate, Gender, RelationshipStatus, JobStatus, Phone |
| User/UserBalanceDto.cs | UserBalanceDto · 9 | Balance, AndroidVersion, IosVersion |
