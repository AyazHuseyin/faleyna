// src/config/ads.ts
import { Platform } from 'react-native';
import mobileAds, {
  MaxAdContentRating,
  RequestOptions,
  AdsConsentStatus,
} from 'react-native-google-mobile-ads';
import { ConsentResult, requestConsent } from '../services/consent';

// 🔹 Ad Unit ID'leri (Android & iOS Production)
const IS_IOS = Platform.OS === 'ios';

export const AdUnitIds = {
  // ✅ Aktif - Production ID'leri
  rewarded:     IS_IOS ? 'ca-app-pub-9439925710580612/2356199703' : 'ca-app-pub-9439925710580612/4787122277',
  banner:       IS_IOS ? 'ca-app-pub-9439925710580612/2965562030' : 'ca-app-pub-9439925710580612/2194965569',
  interstitial: IS_IOS ? 'ca-app-pub-9439925710580612/7744257751' : 'ca-app-pub-9439925710580612/4100726566',

  // ⚠️ Pasif
  appOpen:      '', // App Open kaldırıldı
};

// Consent-aware ads initialization
export async function initAds(cfg?: Partial<RequestOptions>): Promise<ConsentResult> {
  try {
    // 1. Önce consent al
    const consent = await requestConsent();
    
    if (!consent.canRequestAds) {
      // Consent alınamadı ama yine de init et (non-personalized olarak)
    }
    
    // 2. Request configuration'ı consent'e göre ayarla
    await mobileAds().setRequestConfiguration({
      maxAdContentRating: MaxAdContentRating.T,
      tagForChildDirectedTreatment: false,
      tagForUnderAgeOfConsent: false,
      requestNonPersonalizedAdsOnly: consent.requestNonPersonalizedAdsOnly,
      ...(cfg ?? {}),
    });
    
    // 3. AdMob'u initialize et
    await mobileAds().initialize();
    
    return consent;
  } catch (error) {
    // Hata durumunda güvenli varsayılan consent döndür
    return {
      status: AdsConsentStatus.UNKNOWN,
      canRequestAds: true,
      requestNonPersonalizedAdsOnly: true,
      consentFormShown: false,
    };
  }
}

