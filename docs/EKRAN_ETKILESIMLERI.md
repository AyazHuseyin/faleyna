# Ekran ve bileşen etkileşimleri

Yerel eski kaynak için satır dizini. Son sütunda JSX olayına bağlı işleyiciden aynı dosyada izlenebilen servis ve gezinme çağrıları bulunur. Ortak bileşenlerde callback üst ekran tarafından sağlanır; salt görünüm, seçim, klavye ve iptal eylemleri API gerektirmeyebilir. API imzaları ve tablolar için [işlev haritası](ESKI_URUN_HARITASI.md).

## src/components/Card.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 22 | onPress | onPress | — |

## src/components/CustomConfirmModal.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 37 | onPress | onCancel | — |
| 40 | onPress | onConfirm | — |

## src/components/Footer.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 82 | onPress | navigation.navigate | navigation.navigate(Home) |
| 89 | onPress | navigation.navigate | navigation.navigate(ChooseFortuneType) |
| 96 | onPress | navigation.navigate | navigation.navigate(Advisors) |
| 103 | onPress | navigation.navigate | navigation.navigate(FortuneHistory) |

## src/components/FortuneCard.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 20 | onPress | onPress | — |

## src/components/Header.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 148 | onPress | navigation.navigate | navigation.navigate(Balance) |
| 165 | onPress | navigation.navigate | navigation.navigate(Profile) |
| 181 | onRequestClose | Yerel işlem | — |
| 190 | onPress | handleGoUpdate | — |

## src/components/PasswordInput.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 31 | onChangeText | onChangeText | — |
| 38 | onPress | setSecure | — |

## src/components/ProfileTabs/HelpTab.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 74 | onPress | toggleAccordion | — |

## src/components/ProfileTabs/ProfileInfoTab.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 226 | onPress | onPickDatePress | — |
| 231 | onPress | onPickTimePress | — |
| 237 | onValueChange | setGender | — |
| 247 | onValueChange | setRelationship | — |
| 262 | onValueChange | setJobStatus | — |
| 272 | onPress | handleSave | updateProfile |
| 279 | onClose | setAlertVisible | — |
| 284 | onRequestClose | setOpenDate | — |
| 295 | onDateChange | setTmpDate | — |
| 300 | onPress | setOpenDate | — |
| 305 | onPress | InteractionManager.runAfterInteractions, setTmpDate, toYMD, toHM, setBirthDate, setOpenDate | — |
| 324 | onRequestClose | setOpenTime | — |
| 335 | onDateChange | setTmpTime | — |
| 340 | onPress | setOpenTime | — |
| 345 | onPress | InteractionManager.runAfterInteractions, setTmpTime, toYMD, toHM, setBirthDate, setOpenTime | — |

## src/components/ProfileTabs/SettingsTab.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 209 | onPress | onPressNotifications | registerDeviceToken |
| 225 | onPress | handleLogout | — |
| 229 | onPress | handleDeleteAccount | — |
| 243 | onClose | setAlertVisible | — |
| 254 | onConfirm | handleConfirm | logout, navigation.dispatch, deleteAccount, removeToken, removeRefreshToken |
| 255 | onCancel | setConfirmVisible | — |

## src/components/SelectPicker.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 25 | onValueChange | onValueChange | — |

## src/components/ShareImageGenerator.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 211 | onRequestClose | setVisible | — |
| 263 | onPress | handleDownloadImage | — |
| 266 | onPress | setVisible | — |
| 277 | onLayout | onLayoutCaptureArea | — |

## src/components/SharePopup.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 132 | onRequestClose | onClose | — |
| 139 | onPress | handleDownload | — |
| 146 | onPress | handleCopyText | — |
| 153 | onPress | onClose | — |
| 169 | onPress | openSystemShare | — |
| 183 | onPress | setAlertVisible | — |
| 201 | onSuccess | setAlertMessage, setAlertVisible | — |
| 202 | onError | setAlertMessage, setAlertVisible | — |

## src/components/SweetAlert.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 29 | onRequestClose | onClose | — |
| 40 | onPress | onClose | — |

## src/components/TabCard.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 51 | onPress | Yerel işlem | — |
| 134 | onPress | detailOnPress | — |

## src/screens/AdvisorsScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 154 | onMomentumScrollEnd | handleScroll | — |
| 176 | onPress | openAdvisorModal | — |
| 189 | onPress | goToPage | — |
| 201 | onPress | goToPage | — |
| 215 | onPress | goToPage | — |
| 230 | onRequestClose | closeAdvisorModal | — |
| 252 | onPress | closeAdvisorModal | — |
| 255 | onPress | goSendFortune | navigation.navigate |

## src/screens/AuthGate.tsx

Başlangıç/yönlendirme davranışı için işlev haritasına bakın.

## src/screens/BalanceScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 412 | onPress | navigation.navigate | navigation.navigate(PurchaseHistory) |
| 423 | onPress | handlePurchasePress | — |
| 436 | onPress | showRewardedAd | watchAdReward |
| 454 | onCancel | setModalVisible | — |
| 455 | onConfirm | confirmPurchase | confirmPurchaseApi, getMyBalance |
| 457 | onClose | handleAlertClose | — |

## src/screens/ChooseFortuneTypeScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 90 | onPress | handleSelect | navigation.navigate |
| 111 | onClose | setAlertVisible | — |

## src/screens/CoffeeUploadScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 277 | onPress | pickFromLibrary | — |
| 284 | onPress | pickFromCamera | — |
| 295 | onPress | handleSubmit | uploadCoffeeFortune |
| 305 | onClose | setAlertVisible | — |

## src/screens/CommentatorScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 72 | onPress | (navigation as unknown as { | — |

## src/screens/CompatibilityScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 126 | onPress | onBackgroundPress | — |
| 134 | onPress | Yerel işlem | — |
| 396 | onPress | setModalVisible | — |
| 403 | onRequestClose | setModalVisible | — |
| 408 | onLayout | setPageW, Math.max, Math.round | — |
| 415 | onPress | goToPage | — |
| 418 | onPress | goToPage | — |
| 426 | onPress | goPrev | — |
| 429 | onPress | goNext | — |
| 441 | onMomentumScrollEnd | onMomentumEnd | — |
| 454 | onPress | openDatePicker | — |
| 464 | onPress | openTimePicker | — |
| 468 | onPress | setATimeUnknown | — |
| 477 | onValueChange | setACity, setADistrict | — |
| 483 | onValueChange | setADistrict | — |
| 498 | onPress | openDatePicker | — |
| 508 | onPress | openTimePicker | — |
| 512 | onPress | setBTimeUnknown | — |
| 521 | onValueChange | setBCity, setBDistrict | — |
| 527 | onValueChange | setBDistrict | — |
| 537 | onPress | goToPage | — |
| 538 | onPress | goToPage | — |
| 543 | onPress | handleCalculatePress | fortuneService.sendLoveCompatibility |
| 546 | onPress | setModalVisible | — |
| 555 | onRequestClose | setDateOpen | — |
| 559 | onDateChange | setTempDate | — |
| 561 | onPress | setDateOpen | — |
| 564 | onPress | confirmDate | — |
| 573 | onRequestClose | setTimeOpen | — |
| 577 | onDateChange | setTempTime | — |
| 579 | onPress | setTimeOpen | — |
| 582 | onPress | confirmTime | — |
| 593 | onClose | setShareVisible | — |
| 598 | onClose | setAlertVisible | — |

## src/screens/DreamScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 116 | onChangeText | setDreamText | — |
| 122 | onPress | handleSubmit | fortuneService.sendDreamFortune |
| 130 | onClose | setAlertVisible | — |

## src/screens/ForgotPasswordScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 97 | onChangeText | maskEmail | — |
| 104 | onPress | handleSendCode | requestPasswordReset, navigation.navigate(VerifyResetCode) |
| 109 | onPress | handleNavigateLogin | navigation.navigate(Login) |
| 118 | onClose | setAlertVisible | — |

## src/screens/FortuneHistoryScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 295 | onPress | openDetail | navigation.navigate(HistoryDetail), fortuneService.getFortuneHistory |
| 348 | onPress | onEnableNotifications | registerDeviceToken |
| 351 | onPress | setNotifDismissed | — |
| 381 | onPress | setSelectedType, reloadCompleted, reloadPending | fortuneService.getFortuneHistory |
| 403 | onPress | setActiveTab | — |
| 409 | onPress | setActiveTab | — |
| 435 | onEndReached | fetchMoreCompleted | fortuneService.getFortuneHistory |
| 436 | onEndReachedThreshold | Yerel işlem | — |
| 448 | onEndReached | fetchMorePending | — |
| 449 | onEndReachedThreshold | Yerel işlem | — |

## src/screens/HistoryDetailScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 246 | onPress | submitFeedback | submitFortuneFeedback |
| 249 | onPress | submitFeedback | submitFortuneFeedback |
| 252 | onPress | setShowShare | — |
| 272 | onClose | setShowShare | — |

## src/screens/HomeScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 75 | onPress | onBackgroundPress | — |
| 399 | onPress | handleFortunePress | navigation.navigate |
| 632 | onPress | onZodiacPress | fortuneService.getDailyHoroscope |
| 658 | onAdLoaded | setBannerFailed | — |
| 661 | onAdFailedToLoad | setBannerFailed | — |
| 688 | onPress | onDailyCardPress | getProfile, fortuneService.getDailyCardStatus, fortuneService.getDailyCard |
| 702 | onPress | onIntentionPress | fortuneService.getDailyIntention |
| 723 | onBackgroundPress | setHoroscopeOpen | — |
| 747 | onPress | setSharePayload, setShareVisible | — |
| 755 | onPress | setHoroscopeOpen | — |
| 765 | onBackgroundPress | setIntentionOpen | — |
| 789 | onPress | setSharePayload, setShareVisible | — |
| 797 | onPress | setIntentionOpen | — |
| 807 | onBackgroundPress | setDailyCardCtaOpen | — |
| 817 | onPress | onWatchRewardedAndFetchCard | fortuneService.getDailyCard |
| 823 | onPress | setDailyCardCtaOpen | — |
| 833 | onBackgroundPress | setDailyCardOpen | — |
| 842 | onPress | setDailyCardOpen | — |
| 873 | onPress | openShareForDailyCard | — |
| 876 | onPress | setDailyCardOpen | — |
| 887 | onClose | setShareVisible | — |

## src/screens/InitScreen.tsx

Başlangıç/yönlendirme davranışı için işlev haritasına bakın.

## src/screens/LoginScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 303 | onChangeText | setEmailAndValidate | — |
| 316 | onChangeText | setPasswordAndValidate | — |
| 322 | onPress | handleNavigateRegister | navigation.navigate(Register) |
| 325 | onPress | getTextPage | navigation.navigate(ForgotPassword) |
| 332 | onPress | handleLogin | login, saveToken, saveRefreshToken, syncPushAfterLogin, navigation.dispatch |
| 341 | onPress | handleGoogleLogin | loginWithGoogle, saveToken, saveRefreshToken, syncPushAfterLogin, navigation.dispatch |
| 356 | onClose | setAlertVisible | — |
| 361 | onRequestClose | Yerel işlem | — |
| 370 | onPress | openPolicy | — |
| 377 | onPress | setConsentChecked | — |
| 387 | onPress | setConsentVisible, setConsentChecked, setPendingGoogle | — |
| 402 | onPress | confirmConsentAndLogin | loginWithGoogle, saveToken, saveRefreshToken, syncPushAfterLogin, navigation.dispatch |

## src/screens/ProfileScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 60 | onMomentumScrollEnd | handleScroll | — |
| 84 | onPress | goToPage | — |
| 96 | onPress | goToPage | — |
| 110 | onPress | goToPage | — |

## src/screens/PurchaseHistoryScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 107 | onEndReached | fetchData | getPurchaseHistory |
| 108 | onEndReachedThreshold | Yerel işlem | — |

## src/screens/RegisterScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 149 | onChangeText | setFirstName | — |
| 156 | onChangeText | setLastName | — |
| 163 | onChangeText | maskEmail | — |
| 174 | onChangeText | setPassword | — |
| 183 | onPress | setPrivacyChecked | — |
| 191 | onPress | openPrivacy | — |
| 199 | onPress | handleRegister | register, navigation.navigate(Login) |
| 207 | onPress | handleNavigateLogin | navigation.navigate(Login) |
| 216 | onClose | setAlertVisible | — |
| 225 | onConfirm | handleReactivate | reactivateAccount, navigation.navigate(Login) |
| 226 | onCancel | setConfirmVisible | — |

## src/screens/ResetPasswordScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 96 | onChangeText | setPassword | — |
| 103 | onChangeText | setConfirm | — |
| 109 | onPress | handleResetPassword | resetPassword, navigation.navigate(Login) |
| 114 | onPress | navigation.navigate | navigation.navigate(Login) |
| 123 | onClose | setAlertVisible | — |

## src/screens/SolarReturnScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 145 | onPress | setModalVisible | — |
| 152 | onRequestClose | setModalVisible | — |
| 169 | onPress | setTempDate, setDateOpen | — |
| 177 | onPress | setTempTime, setTimeOpen | — |
| 188 | onValueChange | handleCityChange | — |
| 195 | onValueChange | handleDistrictChange | — |
| 202 | onValueChange | handleGenderChange | — |
| 213 | onValueChange | handleYearChange | — |
| 221 | onChangeText | setIntention | — |
| 228 | onPress | handleSubmit | fortuneService.sendSolarReturnFortune |
| 231 | onPress | setModalVisible | — |
| 240 | onRequestClose | setDateOpen | — |
| 250 | onDateChange | setTempDate | — |
| 255 | onPress | setDateOpen | — |
| 260 | onPress | setBirthDate, setDateOpen | — |
| 270 | onRequestClose | setTimeOpen | — |
| 280 | onDateChange | setTempTime | — |
| 285 | onPress | setTimeOpen | — |
| 290 | onPress | setBirthTime, setTimeOpen | — |
| 299 | onClose | setAlertVisible | — |

## src/screens/StarMapScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 141 | onPress | setModalVisible | — |
| 148 | onRequestClose | setModalVisible | — |
| 165 | onPress | setTempDate, setDateOpen | — |
| 173 | onPress | setTempTime, setTimeOpen | — |
| 184 | onValueChange | handleCityChange | — |
| 191 | onValueChange | handleDistrictChange | — |
| 198 | onValueChange | handleGenderChange | — |
| 210 | onChangeText | setIntention | — |
| 217 | onPress | handleSubmit | fortuneService.sendStarMapFortune |
| 220 | onPress | setModalVisible | — |
| 229 | onRequestClose | setDateOpen | — |
| 239 | onDateChange | setTempDate | — |
| 244 | onPress | setDateOpen | — |
| 249 | onPress | setBirthDate, setDateOpen | — |
| 259 | onRequestClose | setTimeOpen | — |
| 269 | onDateChange | setTempTime | — |
| 274 | onPress | setTimeOpen | — |
| 279 | onPress | setBirthTime, setTimeOpen | — |
| 288 | onClose | setAlertVisible | — |

## src/screens/TarotCardSelectionScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 164 | onPress | toggleCard | — |
| 184 | onPress | randomize | — |
| 191 | onPress | setPreviewModal | — |
| 200 | onPress | setShowModal | — |
| 210 | onBackdropPress | setShowModal | — |
| 221 | onChangeText | handleChangeText | — |
| 230 | onPress | submitComment | fortuneService.sendTarotFortune |
| 240 | onBackdropPress | setPreviewModal | — |
| 260 | onPress | setPreviewModal | — |
| 268 | onClose | setAlertVisible | — |

## src/screens/TransitScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 153 | onPress | setModalVisible | — |
| 164 | onRequestClose | setModalVisible | — |
| 184 | onPress | setTmpBirthDate, setOpenBirthDate | — |
| 193 | onPress | setTmpBirthTime, setOpenBirthTime | — |
| 207 | onValueChange | setSelectedCity, value.toString, setSelectedDistrict | — |
| 217 | onValueChange | setSelectedDistrict, value.toString | — |
| 224 | onValueChange | setSelectedGender, value.toString | — |
| 236 | onChangeText | setIntention | — |
| 244 | onPress | setTmpStartDate, setOpenStartDate | — |
| 252 | onPress | setTmpEndDate, setOpenEndDate | — |
| 260 | onPress | handleSubmit | fortuneService.sendTransitFortune |
| 263 | onPress | setModalVisible | — |
| 273 | onRequestClose | setOpenBirthDate | — |
| 282 | onDateChange | setTmpBirthDate | — |
| 286 | onPress | setOpenBirthDate | — |
| 291 | onPress | setBirthDate, setOpenBirthDate | — |
| 301 | onRequestClose | setOpenBirthTime | — |
| 309 | onDateChange | setTmpBirthTime | — |
| 314 | onPress | setOpenBirthTime | — |
| 319 | onPress | setBirthTime, setOpenBirthTime | — |
| 329 | onRequestClose | setOpenStartDate | — |
| 337 | onDateChange | setTmpStartDate | — |
| 341 | onPress | setOpenStartDate | — |
| 346 | onPress | setStartDate, setEndDate, setOpenStartDate | — |
| 360 | onRequestClose | setOpenEndDate | — |
| 369 | onDateChange | setTmpEndDate | — |
| 373 | onPress | setOpenEndDate | — |
| 378 | onPress | setEndDate, setOpenEndDate | — |
| 387 | onClose | setAlertVisible | — |

## src/screens/VerifyResetCodeScreen.tsx

| Satır | Olay | İşleyici | Servis veya gezinme |
|---|---|---|---|
| 85 | onChangeText | setCode, t.replace | — |
| 93 | onPress | handleVerifyCode | vResetCode, navigation.navigate(ResetPassword) |
| 98 | onPress | navigation.navigate | navigation.navigate(ForgotPassword) |
| 101 | onPress | navigation.navigate | navigation.navigate(Login) |
| 116 | onClose | setAlertVisible | — |
