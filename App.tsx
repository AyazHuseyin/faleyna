// App.tsx
import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  BackHandler,
  Image,
  ImageBackground,
  Linking,
  LogBox,
  NativeModules,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  createNavigationContainerRef,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Purchases, { LOG_LEVEL } from 'react-native-purchases';

import type { RootStackParamList } from './src/types/navigation';
import {
  API_BASE,
  REVENUECAT_ANDROID_KEY,
  REVENUECAT_IOS_KEY,
  STORE_URL_ANDROID,
  STORE_URL_IOS,
} from './src/configs/env';

import AuthGate from './src/screens/AuthGate';
import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import VerifyResetCodeScreen from './src/screens/VerifyResetCodeScreen';
import ResetPasswordScreen from './src/screens/ResetPasswordScreen';
import HomeScreen from './src/screens/HomeScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import InitScreen from './src/screens/InitScreen';
import ChooseFortuneTypeScreen from './src/screens/ChooseFortuneTypeScreen';
import StarMap from './src/screens/StarMapScreen';
import SolarReturn from './src/screens/SolarReturnScreen';
import TarotCardSelection from './src/screens/TarotCardSelectionScreen';
import Transit from './src/screens/TransitScreen';
import HistoryDetailScreen from './src/screens/HistoryDetailScreen';
import AdvisorsScreen from './src/screens/AdvisorsScreen';
import FortuneHistoryScreen from './src/screens/FortuneHistoryScreen';
import PurchaseHistoryScreen from './src/screens/PurchaseHistoryScreen';
import CoffeeUploadScreen from './src/screens/CoffeeUploadScreen';
import CommentatorScreen from './src/screens/CommentatorScreen';
import DreamScreen from './src/screens/DreamScreen';
import BalanceScreen from './src/screens/BalanceScreen';
import CompatibilityScreen from './src/screens/CompatibilityScreen';
import NumerologyScreen from './src/screens/NumerologyScreen';
import LiveSkyScreen from './src/screens/LiveSkyScreen';
import AstrologyCalendarScreen from './src/screens/AstrologyCalendarScreen';
import RisingCalcScreen from './src/screens/RisingCalcScreen';
import DreamDictionaryScreen from './src/screens/DreamDictionaryScreen';
import PendulumScreen from './src/screens/PendulumScreen';
import MiniCompatibilityScreen from './src/screens/MiniCompatibilityScreen';
import ConfessionScreen from './src/screens/ConfessionScreen';

import { startSignalR, stopSignalR } from './src/realTime/startSignalR';
import eventBus from './src/utils/eventBus';
import {
  attachOnTokenRefresh,
  ensurePushRegistrationOnResume,
} from './src/services/pushService';
import { initAds } from './src/configs/ads';
import { getToken } from './src/utils/storage';

LogBox.ignoreLogs([
  'Non-serializable values were found in the navigation state',
  'VirtualizedLists should never be nested',
]);

// Global default font
;(Text as any).defaultProps = {
  ...(Text as any).defaultProps,
  style: [{ fontFamily: 'Inter_18pt-SemiBold', color: '#111' }],
};
;(TextInput as any).defaultProps = {
  ...(TextInput as any).defaultProps,
  style: [{ fontFamily: 'Inter_18pt-SemiBold', color: '#111' }],
  placeholderTextColor: '#464646ff',
  selectionColor: '#5f3d9f',
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();
const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: 'transparent' },
};

type VersionPolicy = {
  minVersionCode?: number;
  latestVersionCode?: number;
  storeUrl?: string;
  message?: string;
};

function parseReadingDeepLink(url?: string | null): string | null {
  if (!url) return null;
  const match = /^faleyna:\/\/reading\/([0-9a-f-]+)/i.exec(url);
  return match ? match[1] : null;
}

function openStoreUrl(url?: string) {
  const target = url || (Platform.OS === 'ios' ? STORE_URL_IOS : STORE_URL_ANDROID);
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

function App() {
  const [forcedUpdate, setForcedUpdate] = useState<VersionPolicy | null>(null);

  const checkAppVersion = useCallback(async () => {
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    let localCode = platform === 'android' ? 70 : 1;
    try {
      const info = await NativeModules.FaleynaDevice?.getDeviceInfo?.();
      if (typeof info?.appVersionCode === 'number' && info.appVersionCode > 0) {
        localCode = info.appVersionCode;
      }
    } catch {}

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(`${API_BASE}/app/version?platform=${platform}`, {
        headers: { 'Cache-Control': 'no-store' },
        signal: controller.signal,
      });
      if (!res.ok) return;
      const policy: VersionPolicy = await res.json();
      if (typeof policy?.minVersionCode === 'number' && localCode < policy.minVersionCode) {
        setForcedUpdate(policy);
      } else {
        setForcedUpdate(null);
      }
    } catch {
      // Ağ geçici olarak erişilemezse uygulamayı kilitleme
    } finally {
      clearTimeout(timer);
    }
  }, []);

  // RevenueCat init
  useEffect(() => {
    try {
      Purchases.setLogHandler(() => {});
      Purchases.setLogLevel(LOG_LEVEL.ERROR);
      const rcKey = Platform.OS === 'ios' ? REVENUECAT_IOS_KEY : REVENUECAT_ANDROID_KEY;
      if (rcKey) {
        Purchases.configure({ apiKey: rcKey });
      }
    } catch {}
  }, []);

  // AdMob init (consent-aware)
  useEffect(() => {
    initAds().catch(() => {});
  }, []);

  // Sürüm kontrolü
  useEffect(() => {
    checkAppVersion();
  }, [checkAppVersion]);

  // Zorunlu güncelleme varken Android geri tuşunu kilitle
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (forcedUpdate) return true;
      return false;
    });
    return () => sub.remove();
  }, [forcedUpdate]);

  // SignalR init
  useEffect(() => {
    startSignalR();
    return () => {
      stopSignalR();
    };
  }, []);

  // Push listener
  useEffect(() => {
    const unsub = attachOnTokenRefresh();
    return () => unsub();
  }, []);

  // Deep link handler (faleyna://reading/<uuid>)
  useEffect(() => {
    const navigateToReading = async (readingId: string | null) => {
      if (!readingId) return;
      const token = await getToken();
      if (!token) return;
      setTimeout(() => {
        if (navigationRef.isReady()) {
          navigationRef.navigate('HistoryDetail', { fortuneId: readingId });
        }
      }, 450);
    };

    const handleUrl = async (url: string | null | undefined) => {
      if (url?.startsWith('faleyna://reading/calendar')) {
        if (!(await getToken())) return;
        setTimeout(() => { if (navigationRef.isReady()) navigationRef.navigate('AstrologyCalendar'); }, 450);
        return;
      }
      if (url?.startsWith('faleyna://reading/sky')) {
        if (!(await getToken())) return;
        setTimeout(() => { if (navigationRef.isReady()) navigationRef.navigate('LiveSky'); }, 450);
        return;
      }
      if (url?.startsWith('faleyna://reading/home')) {
        if (!(await getToken())) return;
        setTimeout(() => { if (navigationRef.isReady()) navigationRef.navigate('Home'); }, 450);
        return;
      }
      await navigateToReading(parseReadingDeepLink(url));
    };

    Linking.getInitialURL()
      .then((url) => handleUrl(url))
      .catch(() => {});

    const urlSub = Linking.addEventListener('url', (event) => {
      void handleUrl(event?.url);
    });
    return () => urlSub.remove();
  }, []);

  // App foreground → sürüm kontrolü + unread refresh + push registration + SignalR
  useEffect(() => {
    const onChange = async (state: AppStateStatus) => {
      if (state === 'active') {
        checkAppVersion();
        eventBus.emit('unreadRefresh', undefined);
        await ensurePushRegistrationOnResume();
        startSignalR();
      }
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [checkAppVersion]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar backgroundColor="#000" barStyle="light-content" />
        {forcedUpdate ? (
          <ImageBackground
            source={require('./src/assets/images/login-background.webp')}
            style={styles.updateBackdrop}
            resizeMode="cover"
          >
            <View style={styles.updateCard}>
              <Image
                source={require('./src/assets/images/logo.webp')}
                style={styles.updateLogo}
                resizeMode="contain"
              />
              <Text style={styles.updateTitle}>Güncelleme Gerekli</Text>
              <Text style={styles.updateBody}>
                {forcedUpdate.message ||
                  'Faleyna’nın yeni sürümü hazır. Devam etmek için lütfen uygulamayı mağazadan güncelleyin.'}
              </Text>
              <Pressable
                onPress={() => openStoreUrl(forcedUpdate.storeUrl)}
                style={({ pressed }) => [styles.updateBtn, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.updateBtnText}>Mağazadan Güncelle</Text>
              </Pressable>
              <Pressable
                onPress={checkAppVersion}
                style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.retryBtnText}>Tekrar Kontrol Et</Text>
              </Pressable>
            </View>
          </ImageBackground>
        ) : (
          <View style={styles.container}>
            <NavigationContainer ref={navigationRef} theme={navTheme}>
              <Stack.Navigator
                initialRouteName="AuthGate"
                screenOptions={{ headerShown: false, animation: 'fade', orientation: 'portrait' }}
              >
                <Stack.Screen name="AuthGate" component={AuthGate} />
                <Stack.Screen name="Login" component={LoginScreen} />
                <Stack.Screen name="Register" component={RegisterScreen} />
                <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
                <Stack.Screen name="VerifyResetCode" component={VerifyResetCodeScreen} />
                <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
                <Stack.Screen name="Home" component={HomeScreen} />
                <Stack.Screen name="Profile" component={ProfileScreen} />
                <Stack.Screen name="Balance" component={BalanceScreen} />
                <Stack.Screen name="Init" component={InitScreen} />
                <Stack.Screen name="ChooseFortuneType" component={ChooseFortuneTypeScreen} />
                <Stack.Screen name="StarMap" component={StarMap} />
                <Stack.Screen name="SolarReturn" component={SolarReturn} />
                <Stack.Screen name="TarotCardSelection" component={TarotCardSelection} />
                <Stack.Screen name="Transit" component={Transit} />
                <Stack.Screen name="HistoryDetail" component={HistoryDetailScreen} />
                <Stack.Screen name="Advisors" component={AdvisorsScreen} />
                <Stack.Screen name="FortuneHistory" component={FortuneHistoryScreen} />
                <Stack.Screen name="PurchaseHistory" component={PurchaseHistoryScreen} />
                <Stack.Screen name="CoffeeUpload" component={CoffeeUploadScreen} />
                <Stack.Screen name="Commentator" component={CommentatorScreen} />
                <Stack.Screen name="Dream" component={DreamScreen} />
                <Stack.Screen name="Compatibility" component={CompatibilityScreen} />
                <Stack.Screen name="PalmUpload" component={CoffeeUploadScreen} />
                <Stack.Screen name="KatinaSelection" component={TarotCardSelection} />
                <Stack.Screen name="IskambilSelection" component={TarotCardSelection} />
                <Stack.Screen name="AngelSelection" component={TarotCardSelection} />
                <Stack.Screen name="Numerology" component={NumerologyScreen} />
                <Stack.Screen name="CareerAstro" component={StarMap} />
                <Stack.Screen name="LunarAstro" component={StarMap} />
                <Stack.Screen name="KarmicAstro" component={StarMap} />
                <Stack.Screen name="LiveSky" component={LiveSkyScreen} />
                <Stack.Screen name="AstrologyCalendar" component={AstrologyCalendarScreen} />
                <Stack.Screen name="RisingCalc" component={RisingCalcScreen} />
                <Stack.Screen name="DreamDictionary" component={DreamDictionaryScreen} />
                <Stack.Screen name="Pendulum" component={PendulumScreen} />
                <Stack.Screen name="MiniCompatibility" component={MiniCompatibilityScreen} />
                <Stack.Screen name="Confession" component={ConfessionScreen} />
              </Stack.Navigator>
            </NavigationContainer>
          </View>
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  updateBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  updateCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E6DDF6',
    elevation: 8,
  },
  updateLogo: {
    width: 110,
    height: 110,
    marginBottom: 12,
  },
  updateTitle: {
    fontSize: 22,
    fontFamily: 'DynaPuff-SemiBold',
    color: '#5f3d9f',
    marginBottom: 10,
    textAlign: 'center',
  },
  updateBody: {
    fontSize: 15,
    color: '#351a75',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 20,
  },
  updateBtn: {
    width: '100%',
    backgroundColor: '#e7a96a',
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  updateBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  retryBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  retryBtnText: {
    color: '#5f3d9f',
    fontSize: 14,
    textDecorationLine: 'underline',
  },
});

export default App;
