import AsyncStorage from '@react-native-async-storage/async-storage';
import mobileAds, {
  AdEventType,
  AdsConsent,
  InterstitialAd,
  RewardedAd,
  RewardedAdEventType,
  TestIds,
} from 'react-native-google-mobile-ads';
import {providers, simulateNoFill} from './environment';

let ad;
let loaded = false;
let rewarded;
let rewardedLoaded = false;
let started = false;
let sessionCount = 0;
let intentionRead = false;
let busy = false;
let resume;
const key = 'faleyna.home.interstitial.v1';

function resolveUnit(configuredId, fallbackId) {
  return !__DEV__ && configuredId ? configuredId : fallbackId;
}

export async function preloadDailyAd() {
  if (started || simulateNoFill) return;
  started = true;
  try {
    const consent = await AdsConsent.gatherConsent();
    if (!consent.canRequestAds) return;
    await mobileAds().initialize();
    ad = InterstitialAd.createForAdRequest(resolveUnit(providers.admobInterstitialUnitId, TestIds.INTERSTITIAL), {
      requestNonPersonalizedAdsOnly: true,
    });
    ad.addAdEventListener(AdEventType.LOADED, () => {
      loaded = true;
    });
    ad.addAdEventListener(AdEventType.CLOSED, () => {
      resume?.();
      ad.load();
    });
    ad.addAdEventListener(AdEventType.ERROR, () => {
      loaded = false;
      resume?.();
    });
    ad.load();

    rewarded = RewardedAd.createForAdRequest(resolveUnit(providers.admobRewardedUnitId, TestIds.REWARDED), {
      requestNonPersonalizedAdsOnly: true,
    });
    rewarded.addAdEventListener(RewardedAdEventType.LOADED, () => {
      rewardedLoaded = true;
    });
    rewarded.addAdEventListener(AdEventType.ERROR, () => {
      rewardedLoaded = false;
    });
    rewarded.load();
  } catch {
    /* Content remains available on no fill or consent failure. */
  }
}

export function noteIntentionRead() {
  intentionRead = true;
}

export async function beforeDailyOpen(kind) {
  if (kind === 'intention' && !intentionRead) return;
  if (!ad || !loaded || busy || sessionCount >= 3) return;
  busy = true;
  try {
    const now = Date.now();
    const day = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Istanbul'}).format(now);
    const previous = JSON.parse((await AsyncStorage.getItem(key)) || '{}');
    const count = previous.day === day ? previous.count : 0;
    if (count >= 6 || now - (previous.last || 0) < 120000) return;
    await AsyncStorage.setItem(key, JSON.stringify({day, count: count + 1, last: now}));
    loaded = false;
    sessionCount++;
    await new Promise(resolve => {
      resume = resolve;
      ad.show().catch(resolve);
    });
  } catch {
    /* A storage failure must not bypass the cap or block reading. */
  } finally {
    resume = undefined;
    busy = false;
  }
}

export async function showRewardedAmethystAd() {
  if (simulateNoFill || !rewarded || !rewardedLoaded) {
    rewarded?.load();
    return {earned: false, reason: 'no_fill'};
  }
  return new Promise(resolve => {
    let earned = false;
    let settled = false;
    const finish = reason => {
      if (settled) return;
      settled = true;
      unsubReward?.();
      unsubClosed?.();
      unsubErr?.();
      rewardedLoaded = false;
      rewarded.load();
      resolve({earned, reason});
    };
    const unsubReward = rewarded.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
      earned = true;
    });
    const unsubClosed = rewarded.addAdEventListener(AdEventType.CLOSED, () => {
      finish(earned ? 'ok' : 'closed_early');
    });
    const unsubErr = rewarded.addAdEventListener(AdEventType.ERROR, () => {
      finish('error');
    });
    rewarded.show().catch(() => finish('error'));
  });
}
