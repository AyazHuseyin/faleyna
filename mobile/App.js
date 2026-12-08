import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {AppState, BackHandler, Linking, Modal, NativeModules, Platform, Pressable, SafeAreaView, ScrollView, Text, View} from 'react-native';
import {apiRequest, loadSession, subscribeReadingUpdates} from './api';
import AuthScreen from './AuthScreen';
import Catalog from './Catalog';
import {Action, Daily, DailyCard, signs} from './Daily';
import {beforeDailyOpen, preloadDailyAd} from './dailyAd';
import {apiBase} from './environment';
import HistoryWallet from './HistoryWallet';
import {ui} from './theme';

const ONBOARDING_KEY = 'faleyna.onboarded.v1';

function parseReadingDeepLink(url) {
  if (!url) return null;
  const match = /^faleyna:\/\/reading\/([0-9a-f-]+)/i.exec(url);
  return match ? match[1] : null;
}

function openStoreUrl(url) {
  const target = url || 'https://faleyna.com';
  if (Platform.OS === 'android') {
    const match = /[?&]id=([^&]+)/.exec(target);
    if (match) {
      Linking.openURL(`market://details?id=${match[1]}`).catch(() => {
        Linking.openURL(target).catch(() => {});
      });
      return;
    }
  }
  Linking.openURL(target).catch(() => {});
}

export default function App() {
  const [page, setPage] = useState(null);
  const [tab, setTab] = useState('home');
  const [session, setSession] = useState(null);
  const [activeReadingId, setActiveReadingId] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showIntro, setShowIntro] = useState(false);
  const [forcedUpdate, setForcedUpdate] = useState(null);
  const opening = useRef(false);

  const checkAppVersion = useCallback(async () => {
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    let localCode = platform === 'android' ? 69 : 1;
    try {
      const info = await NativeModules.FaleynaDevice?.getDeviceInfo?.();
      if (typeof info?.appVersionCode === 'number' && info.appVersionCode > 0) {
        localCode = info.appVersionCode;
      }
    } catch {}

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(`${apiBase}/api/v1/app/version?platform=${platform}`, {
        headers: {'Cache-Control': 'no-store'},
        signal: controller.signal,
      });
      if (!res.ok) return;
      const policy = await res.json();
      if (typeof policy?.minVersionCode === 'number' && localCode < policy.minVersionCode) {
        setForcedUpdate(policy);
      } else {
        setForcedUpdate(null);
      }
    } catch {
      /* Fail open if version check is temporarily unreachable. */
    } finally {
      clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    preloadDailyAd();
    checkAppVersion();
    loadSession().then(setSession);
    AsyncStorage.getItem(ONBOARDING_KEY)
      .then(v => {
        if (!v) setShowIntro(true);
      })
      .catch(() => {});

    Linking.getInitialURL()
      .then(url => {
        const rid = parseReadingDeepLink(url);
        if (rid) {
          setActiveReadingId(rid);
          setTab('history');
        }
      })
      .catch(() => {});

    const urlSub = Linking.addEventListener('url', event => {
      const rid = parseReadingDeepLink(event?.url);
      if (rid) {
        setActiveReadingId(rid);
        setPage(null);
        setTab('history');
      }
    });
    const appStateSub = AppState.addEventListener('change', state => {
      if (state === 'active') checkAppVersion();
    });
    return () => {
      urlSub.remove();
      appStateSub.remove();
    };
  }, [checkAppVersion]);

  useEffect(() => {
    if (!session?.accessToken) {
      setUnreadCount(0);
      return;
    }
    apiRequest('/notifications', {session, onSessionChange: setSession})
      .then(res => {
        if (res && typeof res.unreadCount === 'number') setUnreadCount(res.unreadCount);
      })
      .catch(() => {});

    return subscribeReadingUpdates(session, payload => {
      setUnreadCount(n => n + 1);
      if (payload?.readingId) {
        NativeModules.FaleynaDevice?.notifyReadingReady?.(
          payload.readingId,
          'Faleyna',
          'Yorumun hazır! Açmak için dokun.',
        );
      }
    });
  }, [session?.accessToken]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (forcedUpdate) {
        return true;
      }
      if (page !== null) {
        back();
        return true;
      }
      if (tab !== 'home') {
        setTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [page, tab, forcedUpdate]);

  async function openDaily(kind) {
    if (opening.current) return;
    opening.current = true;
    try {
      await beforeDailyOpen(kind);
      setPage(kind);
    } finally {
      opening.current = false;
    }
  }

  function back() {
    setPage(current => (signs.some(sign => sign.id === current) ? 'signs' : null));
  }

  function dismissIntro() {
    setShowIntro(false);
    AsyncStorage.setItem(ONBOARDING_KEY, '1').catch(() => {});
  }

  if (forcedUpdate) {
    return (
      <SafeAreaView style={ui.safe}>
        <ScrollView contentContainerStyle={ui.page}>
          <View style={ui.brandRow}>
            <Text style={ui.brand}>Faleyna</Text>
          </View>
          <View style={ui.card}>
            <Text accessibilityRole="header" style={ui.title}>
              Güncelleme Gerekli
            </Text>
            <Text style={ui.body}>
              {forcedUpdate.message ||
                'Faleyna’nın yeni sürümü hazır. Devam etmek için lütfen uygulamayı mağazadan güncelleyin.'}
            </Text>
            <Action
              variant="primary"
              title="Mağazadan Güncelle"
              onPress={() => openStoreUrl(forcedUpdate.storeUrl)}
            />
            <Action title="Tekrar Kontrol Et" onPress={checkAppVersion} />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={ui.safe}>
      <ScrollView contentContainerStyle={ui.page}>
        <View style={ui.brandRow}>
          <Text style={ui.brand}>Faleyna</Text>
          {unreadCount > 0 && (
            <Pressable style={ui.pill} onPress={() => setTab('history')}>
              <Text style={ui.pillText}>{unreadCount} hazır yorum</Text>
            </Pressable>
          )}
        </View>
        {tab === 'home' && (
          <>
            <Text accessibilityRole="header" style={ui.title}>
              Bugün
            </Text>
            <View style={ui.card}>
              <Action title="Günün niyeti" onPress={() => openDaily('intention')} />
              <Action title="Günlük burç" onPress={() => setPage('signs')} />
              <Action title="Yorum seç" onPress={() => setPage('catalog')} />
              <Action title="Günün kartı" onPress={() => setPage('daily-card')} />
              <Action title="Geçmiş ve cüzdan" onPress={() => setPage('history')} />
              <Action title="Hesap ve destek" onPress={() => setPage('auth')} />
            </View>
            {showIntro && (
              <View style={ui.card}>
                <Text accessibilityRole="header" style={ui.heading}>
                  Faleyna’ya hoş geldin
                </Text>
                <Text style={ui.body}>
                  Kahve, tarot, doğum haritası, Solar Return, transit, yazılı rüya ve aşk uyumu deneyimlerini ücretsiz günlük içeriklerle birlikte kullanabilirsin.
                </Text>
                <Action title="Anladım (18+)" onPress={dismissIntro} />
              </View>
            )}
            <Text style={ui.muted}>Yorumlar eğlence amaçlı olarak otomatik üretilir. İlk sürüm 18+ içindir.</Text>
          </>
        )}
        {tab === 'catalog' && (
          <Catalog
            baseUrl={apiBase}
            session={session}
            onSessionChange={setSession}
            onBooked={id => {
              setActiveReadingId(id);
              setTab('history');
            }}
            onOpenWallet={() => setTab('history')}
            onOpenAuth={() => setTab('auth')}
          />
        )}
        {tab === 'history' && (
          <HistoryWallet
            session={session}
            onSessionChange={setSession}
            initialReadingId={activeReadingId}
            onUnreadChange={setUnreadCount}
          />
        )}
        {tab === 'auth' && <AuthScreen session={session} onSessionChange={setSession} />}
      </ScrollView>
      <View style={ui.tabBar}>
        {[
          ['home', 'Bugün'],
          ['catalog', 'Katalog'],
          ['history', unreadCount > 0 ? `Geçmiş (${unreadCount})` : 'Geçmiş'],
          ['auth', 'Hesap'],
        ].map(([key, label]) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{selected: tab === key}}
            onPress={() => setTab(key)}
            style={[ui.tabButton, tab === key && ui.tabActive]}>
            <Text style={[ui.tabText, tab === key && ui.tabTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Modal visible={page !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={back} onDismiss={() => {}}>
        <SafeAreaView style={ui.safe}>
          <ScrollView contentContainerStyle={ui.page}>
            <Action title="Geri" onPress={back} />
            {page === 'catalog' ? (
              <Catalog
                baseUrl={apiBase}
                session={session}
                onSessionChange={setSession}
                onBooked={id => {
                  setActiveReadingId(id);
                  setPage('history');
                }}
                onOpenWallet={() => setPage('history')}
                onOpenAuth={() => setPage('auth')}
              />
            ) : page === 'signs' ? (
              <>
                <Text accessibilityRole="header" style={ui.title}>
                  Burcunu seç
                </Text>
                {signs.map(sign => (
                  <Action key={sign.id} title={sign.name} onPress={() => openDaily(sign.id)} />
                ))}
              </>
            ) : page === 'daily-card' ? (
              <DailyCard session={session} onSessionChange={setSession} onOpenAuth={() => setPage('auth')} />
            ) : page === 'history' ? (
              <HistoryWallet
                session={session}
                onSessionChange={setSession}
                initialReadingId={activeReadingId}
                onUnreadChange={setUnreadCount}
              />
            ) : page === 'auth' ? (
              <AuthScreen session={session} onSessionChange={setSession} />
            ) : page ? (
              <Daily key={page} kind={page} />
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
