import AsyncStorage from '@react-native-async-storage/async-storage';
import mobileAds, {AdEventType, AdsConsent, InterstitialAd, TestIds} from 'react-native-google-mobile-ads';
import {simulateNoFill} from './environment';

let ad;
let loaded = false;
let started = false;
let sessionCount = 0;
let intentionRead = false;
let busy = false;
let resume;
const key = 'faleyna.home.interstitial.v1';

export async function preloadDailyAd() {
  if (started || simulateNoFill) return;
  started = true;
  try {
    const consent = await AdsConsent.gatherConsent();
    if (!consent.canRequestAds) return;
    await mobileAds().initialize();
    ad = InterstitialAd.createForAdRequest(TestIds.INTERSTITIAL, {requestNonPersonalizedAdsOnly:true});
    ad.addAdEventListener(AdEventType.LOADED, () => {loaded=true;});
    ad.addAdEventListener(AdEventType.CLOSED, () => { resume?.(); ad.load(); });
    ad.addAdEventListener(AdEventType.ERROR, () => { loaded=false; resume?.(); });
    ad.load();
  } catch { /* Content remains available on no fill or consent failure. */ }
}

export function noteIntentionRead() { intentionRead=true; }

export async function beforeDailyOpen(kind) {
  if (kind==='intention' && !intentionRead) return;
  if (!ad || !loaded || busy || sessionCount>=3) return;
  busy=true;
  try {
    const now=Date.now();
    const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul'}).format(now);
    const previous=JSON.parse(await AsyncStorage.getItem(key) || '{}');
    const count=previous.day===day ? previous.count : 0;
    if (count>=6 || now-(previous.last || 0)<120000) return;
    await AsyncStorage.setItem(key,JSON.stringify({day,count:count+1,last:now}));
    loaded=false;
    sessionCount++;
    await new Promise(resolve => {
      resume=resolve;
      ad.show().catch(resolve);
    });
  } catch { /* A storage failure must not bypass the cap or block reading. */ }
  finally {resume=undefined; busy=false;}
}
