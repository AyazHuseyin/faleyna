// src/screens/LoginScreen.tsx
import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  ImageBackground,
  TouchableOpacity,
  View,
  Image,
  Text,
  TextInput,
  StatusBar,
  Modal,
  Linking,
  Platform,
} from 'react-native';
import DeviceInfo from 'react-native-device-info';
import { CommonActions } from '@react-navigation/native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import Purchases from 'react-native-purchases';
import PasswordInput from '../components/PasswordInput';
import Loader from '../components/Loader';
import {
  EmailNotVerifiedError,
  getCurrentUser,
  login,
  loginWithApple,
  loginWithGoogle,
  resendVerification,
  syncPushAfterLogin,
  verifyEmail,
} from '../services/authService';
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from '../configs/env';
import { startSignalR } from '../realTime/startSignalR';
import { saveToken, saveRefreshToken } from '../utils/storage';
import SweetAlert from '../components/SweetAlert';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types/navigation';

// NEW: responsive helpers
import PhoneCanvas from '../components/PhoneCanvas';
import { AUTH_TOP_OFFSET } from '../utils/responsive';

// GOOGLE & APPLE
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { appleAuth } from '@invertase/react-native-apple-authentication';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

/**
 * DİKKAT: Buraya Firebase Project Settings → OAuth 2.0 Client IDs altındaki
 * "Web client (auto created by Google Service)" (client_type: 3) kimliğini yazıyoruz.
 */
const WEB_CLIENT_ID = GOOGLE_WEB_CLIENT_ID;

const isValidEmail = (value: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim().toLowerCase());

const MIN_PASS_LEN = 8;

export default function LoginScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [loading, setLoading] = useState(false);
  const backgroundImage = require('../assets/images/login-background.webp');
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [appVersion, setAppVersion] = useState('');

  // Consent modal state (yalnızca 428 gelirse kullanılır)
  const [consentVisible, setConsentVisible] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [pendingGoogle, setPendingGoogle] = useState<{
    provider: 'google' | 'apple';
    idToken: string;
    displayName?: string | null;
    policyVersion: string;
    policyUrl: string;
    deviceInfo: string;
    ipAddress: string | null;
  } | null>(null);

  // E-posta doğrulama modalı (email_not_verified gelirse açılır)
  const [verifyVisible, setVerifyVisible] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyError, setVerifyError] = useState('');

  useEffect(() => {
    setAppVersion(DeviceInfo.getVersion());

    try {
      GoogleSignin.configure({
        webClientId: WEB_CLIENT_ID,
        iosClientId: GOOGLE_IOS_CLIENT_ID,
        offlineAccess: true, // refresh token gerekiyorsa true kalmalı
      });
      // Silent log('[GSI:init] Google Sign-In OK. clientId =', WEB_CLIENT_ID);
    } catch (e) {
      // Silent error handling('[GSI:init] Yapılandırma hatası:', e);
    }
  }, []);

  const getPublicIP = async (): Promise<string | null> => {
    try {
      const response = await fetch('https://api.ipify.org?format=json');
      const data = await response.json();
      return data.ip;
    } catch {
      return null;
    }
  };

  // ---- Alan bazlı kontrol & hata üretimi ----
  const setEmailAndValidate = (value: string) => {
    const cleaned = value.trim().toLowerCase();
    setEmail(cleaned);
    if (!cleaned) setEmailError('E-posta zorunludur.');
    else if (!isValidEmail(cleaned)) setEmailError('Geçerli bir e-posta adresi girin.');
    else setEmailError('');
  };

  const setPasswordAndValidate = (value: string) => {
    setPassword(value);
    if (!value) setPasswordError('Şifre zorunludur.');
    else if (value.length < MIN_PASS_LEN)
      setPasswordError(`Şifre en az ${MIN_PASS_LEN} karakter olmalı.`);
    else setPasswordError('');
  };

  // Submit öncesi son kontrol (istek atılmasın diye)
  const validateBeforeSubmit = () => {
    const eErr = !email ? 'E-posta zorunludur.' : !isValidEmail(email) ? 'Geçerli bir e-posta adresi girin.' : '';
    const pErr = !password
      ? 'Şifre zorunludur.'
      : password.length < MIN_PASS_LEN
      ? `Şifre en az ${MIN_PASS_LEN} karakter olmalı.`
      : '';
    setEmailError(eErr);
    setPasswordError(pErr);
    return !eErr && !pErr;
  };

  const canSubmit = useMemo(() => {
    return isValidEmail(email) && password.length >= MIN_PASS_LEN && !loading;
  }, [email, password, loading]);

  const persistAndGoHome = async (accessToken: string, refreshToken: string) => {
    await saveToken(accessToken);
    await saveRefreshToken(refreshToken);

    try {
      const user = await getCurrentUser();
      if (user?.id) {
        await Purchases.logIn(user.id).catch(() => {});
      }
      startSignalR().catch(() => {});
    } catch {}

    // ⬇️ Login sonrası push senkronu (navigasyondan ÖNCE, tek sefer)
    try {
      await syncPushAfterLogin();
    } catch {
      // sessiz geç
    }

    navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Home' }] }));
  };

  // ---- NORMAL LOGIN ----
  const handleLogin = async () => {
    if (!validateBeforeSubmit()) {
      setAlertMessage('Lütfen alanları kontrol edin.');
      setAlertVisible(true);
      return;
    }

    try {
      setLoading(true);
      const deviceInfo = `${DeviceInfo.getBrand()} - ${DeviceInfo.getModel()}`;
      const ipAddress = await getPublicIP();
      const response = await login(email, password, appVersion, deviceInfo, ipAddress);
      await persistAndGoHome(response.data.accessToken, response.data.refreshToken);
    } catch (e: any) {
      if (e instanceof EmailNotVerifiedError || e?.code === 'email_not_verified') {
        setVerifyCode('');
        setVerifyError('');
        setVerifyVisible(true);
        return;
      }
      setAlertMessage('Giriş yapılamadı. Lütfen bilgilerinizi kontrol edin.');
      setAlertVisible(true);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmVerifyAndLogin = async () => {
    const cleaned = verifyCode.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setVerifyError('E-postanıza gelen 6 haneli kodu girin.');
      return;
    }
    try {
      setVerifyError('');
      setLoading(true);
      await verifyEmail(email, cleaned);
      setVerifyVisible(false);
      const response = await login(email, password);
      await persistAndGoHome(response.data.accessToken, response.data.refreshToken);
    } catch {
      setVerifyError('Kod geçersiz veya süresi dolmuş. Lütfen kontrol edin.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerifyCode = async () => {
    try {
      setLoading(true);
      await resendVerification(email);
      setVerifyError('Yeni doğrulama kodu e-posta adresinize gönderildi.');
    } catch {
      setVerifyError('Kod gönderilemedi, lütfen biraz sonra tekrar deneyin.');
    } finally {
      setLoading(false);
    }
  };

  // ---- GOOGLE LOGIN (güncel API ile) ----
  const fetchTokenInfo = async (idToken: string) => {
    try {
      const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${idToken}`);
      return await r.json();
    } catch (e) {
      return { error: String(e) };
    }
  };

  const openPolicy = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch (e) {
      // Silent log('Policy link açılamadı:', e);
    }
  };

  const handleGoogleLogin = async () => {
    let capturedIdToken: string | undefined;
    let capturedDisplayName: string | null = null;
    try {
      setLoading(true);

      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      await GoogleSignin.signOut().catch(() => {});
      const signInRes: any = await GoogleSignin.signIn();
      capturedDisplayName = signInRes?.data?.user?.name || signInRes?.user?.name || null;
      let idToken = signInRes?.data?.idToken || signInRes?.idToken;
      if (!idToken) {
        const tokens = await GoogleSignin.getTokens();
        idToken = tokens?.idToken;
      }
      capturedIdToken = idToken;

      if (!idToken) {
        throw new Error('Google idToken alınamadı');
      }

      const deviceInfo = `${DeviceInfo.getBrand()} - ${DeviceInfo.getModel()}`;
      const ipAddress = await getPublicIP();
      const res = await loginWithGoogle({
        idToken,
        displayName: capturedDisplayName,
        deviceInfo,
        appVersion,
        ipAddress,
      });

      await persistAndGoHome(res.data.accessToken, res.data.refreshToken);
    } catch (err: any) {
      const status = err?.response?.status;
      const code = err?.response?.data?.code;
      if (status === 428 && code === 'PRIVACY_CONSENT_REQUIRED') {
        const policyUrl = err.response.data.policyUrl as string;
        const policyVersion = err.response.data.policyVersion as string;

        const deviceInfo = `${DeviceInfo.getBrand()} - ${DeviceInfo.getModel()}`;
        const ipAddress = await getPublicIP();

        setPendingGoogle({
          provider: 'google',
          idToken: capturedIdToken || '',
          displayName: capturedDisplayName,
          policyUrl,
          policyVersion,
          deviceInfo,
          ipAddress,
        });

        setConsentChecked(false);
        setConsentVisible(true);
        setLoading(false);
        return;
      }

      if (err.code === statusCodes.SIGN_IN_CANCELLED) {
        // kullanıcı iptal etti
      } else if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        setAlertMessage('Google Play Servisleri bu cihazda mevcut değil veya güncel değil.');
        setAlertVisible(true);
      } else {
        setAlertMessage('Bilinmeyen bir hata nedeniyle Google ile giriş yapılamadı.');
        setAlertVisible(true);
      }
      setLoading(false);
    }
  };

  const handleAppleLogin = async () => {
    if (Platform.OS !== 'ios' || !appleAuth.isSupported) return;
    try {
      setLoading(true);
      const appleRes = await appleAuth.performRequest({
        requestedOperation: appleAuth.Operation.LOGIN,
        requestedScopes: [appleAuth.Scope.FULL_NAME, appleAuth.Scope.EMAIL],
      });
      const idToken = appleRes.identityToken;
      if (!idToken) {
        setLoading(false);
        setAlertMessage('Apple oturum bilgisi alınamadı.');
        setAlertVisible(true);
        return;
      }
      const fullName = [appleRes.fullName?.givenName, appleRes.fullName?.familyName].filter(Boolean).join(' ').trim() || null;
      const deviceInfo = await DeviceInfo.getModel();
      const ipAddress = await getPublicIP();
      try {
        const res = await loginWithApple({
          idToken,
          displayName: fullName,
          deviceInfo,
          appVersion,
          ipAddress,
          privacyConsent: false,
        });
        await persistAndGoHome(res.data.accessToken, res.data.refreshToken);
      } catch (err: any) {
        if (err?.response?.status === 428) {
          const data = err.response?.data || {};
          setPendingGoogle({
            provider: 'apple',
            idToken,
            displayName: fullName,
            policyVersion: data.policyVersion || '1',
            policyUrl: data.policyUrl || '',
            deviceInfo,
            ipAddress,
          });
          setConsentChecked(false);
          setConsentVisible(true);
        } else {
          setAlertMessage(err?.response?.data?.message || 'Apple ile giriş başarısız oldu.');
          setAlertVisible(true);
        }
      }
    } catch (e: any) {
      if (e?.code !== appleAuth.Error.CANCELED) {
        setAlertMessage('Apple ile giriş tamamlanamadı.');
        setAlertVisible(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const confirmConsentAndLogin = async () => {
    if (!pendingGoogle || !pendingGoogle.idToken || !consentChecked) return;

    try {
      setLoading(true);
      const oauthCall = pendingGoogle.provider === 'apple' ? loginWithApple : loginWithGoogle;
      const res2 = await oauthCall({
        idToken: pendingGoogle.idToken,
        displayName: pendingGoogle.displayName,
        deviceInfo: pendingGoogle.deviceInfo,
        appVersion,
        ipAddress: pendingGoogle.ipAddress,
        privacyConsent: true,
        privacyPolicyVersion: pendingGoogle.policyVersion,
      });

      setConsentVisible(false);
      setPendingGoogle(null);
      setConsentChecked(false);

      await persistAndGoHome(res2.data.accessToken, res2.data.refreshToken);
    } catch {
      setAlertMessage('Giriş tamamlanamadı. Lütfen tekrar deneyin.');
      setAlertVisible(true);
    } finally {
      setLoading(false);
    }
  };

  // BU KISIMLARA DOKUNULMADI
  const handleNavigateRegister = () => navigation.navigate('Register');
  const getTextPage = () => navigation.navigate('ForgotPassword');

  return (
    <View style={styles.root}>
      <View style={{ height: insets.top, backgroundColor: '#000' }} />
      <StatusBar backgroundColor="#000" barStyle="light-content" />

      <ImageBackground source={backgroundImage} style={styles.backgroundImage} resizeMode="cover">
        <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
          {/* NEW: İçeriği telefon genişliğine sabitle */}
          <PhoneCanvas>
            <View style={styles.container}>
              <View style={styles.topSection}>
                <Image source={require('../assets/images/logo.webp')} style={styles.logo} />
              </View>

              {/* NEW: Tabletlerde illüstrasyon üstüne binmesin */}
              <View style={[styles.bottomSection, { marginTop: AUTH_TOP_OFFSET }]}>
                <Text style={styles.version}>Sürüm: {appVersion}</Text>

                <TextInput
                  placeholder="E-posta"
                  value={email}
                  onChangeText={setEmailAndValidate}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholderTextColor="#fff"
                  style={[styles.input, !!emailError && styles.inputError]}
                  returnKeyType="next"
                />
                {emailError ? <Text style={styles.error}>{emailError}</Text> : null}

                <PasswordInput
                  placeholder="Şifre"
                  value={password}
                  onChangeText={setPasswordAndValidate}
                  inputStyle={[styles.inputPass, !!passwordError && styles.inputError]}
                />
                {passwordError ? <Text style={styles.error}>{passwordError}</Text> : null}

                <View style={styles.linkRow}>
                  <TouchableOpacity onPress={handleNavigateRegister} disabled={loading}>
                    <Text style={styles.linkText}>Kayıt Ol</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={getTextPage} disabled={loading}>
                    <Text style={styles.linkText}>Şifremi Unuttum?</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[styles.loginButton, !canSubmit && styles.loginButtonDisabled]}
                  onPress={handleLogin}
                  activeOpacity={canSubmit ? 0.85 : 1}
                  disabled={!canSubmit}
                >
                  <Text style={styles.loginText}>Giriş Yap</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.socialCustomButton, { backgroundColor: '#e55454' }]}
                  onPress={handleGoogleLogin}
                  activeOpacity={loading ? 1 : 0.85}
                  disabled={loading}
                >
                  <Text style={styles.socialCustomText}>Google ile devam edin</Text>
                </TouchableOpacity>

                {Platform.OS === 'ios' && appleAuth.isSupported && (
                  <TouchableOpacity
                    style={[styles.socialCustomButton, { backgroundColor: '#111111' }]}
                    onPress={handleAppleLogin}
                    activeOpacity={loading ? 1 : 0.85}
                    disabled={loading}
                  >
                    <Text style={styles.socialCustomText}>Apple ile devam edin</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </PhoneCanvas>
        </SafeAreaView>

        <Loader visible={loading} />
        <SweetAlert
          visible={alertVisible}
          message={alertMessage}
          onClose={() => setAlertVisible(false)}
        />
      </ImageBackground>

      {/* ✅ Basit Consent Modal (tek dosyada) */}
      <Modal visible={consentVisible} transparent animationType="fade" onRequestClose={() => {}}>
        <View style={mstyles.overlay}>
          <View style={mstyles.card}>
            <Text style={mstyles.title}>Gizlilik Onayı</Text>
            <Text style={mstyles.desc}>
              Devam edebilmek için Gizlilik Politikasını kabul etmelisiniz.
            </Text>

            {pendingGoogle?.policyUrl ? (
              <TouchableOpacity onPress={() => openPolicy(pendingGoogle.policyUrl)}>
                <Text style={mstyles.link}>Gizlilik Politikasını Aç</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={mstyles.checkboxRow}
              onPress={() => setConsentChecked((s) => !s)}
              activeOpacity={0.8}
            >
              <View style={[mstyles.checkbox, consentChecked && mstyles.checkboxOn]} />
              <Text style={mstyles.checkboxText}>Okudum, kabul ediyorum</Text>
            </TouchableOpacity>

            <View style={mstyles.actions}>
              <TouchableOpacity
                style={[mstyles.btn, { backgroundColor: '#5f3d9f' }]}
                onPress={() => {
                  setConsentVisible(false);
                  setConsentChecked(false);
                  setPendingGoogle(null);
                }}
                activeOpacity={0.9}
              >
                <Text style={mstyles.btnText}>Vazgeç</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  mstyles.btn,
                  { backgroundColor: consentChecked ? '#e7a96a' : '#AA9B84' },
                ]}
                onPress={confirmConsentAndLogin}
                activeOpacity={0.9}
                disabled={!consentChecked}
              >
                <Text style={mstyles.btnText}>Devam Et</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ✅ E-posta Doğrulama Modalı */}
      <Modal visible={verifyVisible} transparent animationType="fade" onRequestClose={() => setVerifyVisible(false)}>
        <View style={mstyles.overlay}>
          <View style={mstyles.card}>
            <Text style={mstyles.title}>E-posta Doğrulama</Text>
            <Text style={mstyles.desc}>
              {email} adresine gönderilen 6 haneli doğrulama kodunu girin.
            </Text>

            <TextInput
              placeholder="6 haneli kod"
              placeholderTextColor="#B5A9CE"
              value={verifyCode}
              onChangeText={setVerifyCode}
              keyboardType="number-pad"
              maxLength={6}
              style={[styles.input, { marginBottom: 8 }]}
            />

            {verifyError ? <Text style={[mstyles.desc, { color: '#E6B566' }]}>{verifyError}</Text> : null}

            <TouchableOpacity onPress={handleResendVerifyCode}>
              <Text style={mstyles.link}>Kodu Tekrar Gönder</Text>
            </TouchableOpacity>

            <View style={mstyles.actions}>
              <TouchableOpacity
                style={[mstyles.btn, { backgroundColor: '#5f3d9f' }]}
                onPress={() => setVerifyVisible(false)}
                activeOpacity={0.9}
              >
                <Text style={mstyles.btnText}>Vazgeç</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[mstyles.btn, { backgroundColor: '#e7a96a' }]}
                onPress={handleConfirmVerifyAndLogin}
                activeOpacity={0.9}
              >
                <Text style={mstyles.btnText}>Doğrula ve Giriş Yap</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <View style={{ height: insets.bottom, backgroundColor: '#fff' }} />
    </View>
  );
}

// STYLES
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  safeArea: { flex: 1 },
  backgroundImage: { flex: 1, width: '100%' },
  container: { flex: 1, justifyContent: 'flex-start' },

  // Üst bölüm: illüstrasyon/logo
  topSection: {
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: 20,
  },
  // Alt bölüm: form alanı
  bottomSection: {
    paddingHorizontal: 20,
  },

  logo: { width: '60%', height: undefined, aspectRatio: 1, resizeMode: 'contain' },
  version: { fontSize: 12, color: '#fff', textAlign: 'center', marginTop: 5 },

  input: {
    backgroundColor: '#5f3d9f',
    borderColor: '#5E4A76',
    borderWidth: 1,
    borderRadius: 20,
    height: 40,
    width: '100%',
    paddingHorizontal: 16,
    color: '#fff',
    marginBottom: 10,
  },
  inputPass: {
    backgroundColor: '#5f3d9f',
    borderColor: '#5E4A76',
    borderWidth: 1,
    borderRadius: 20,
    height: 40,
    width: '100%',
    paddingHorizontal: 16,
    color: '#fff',
    marginBottom: 10,
  },
  inputError: {
    borderColor: '#E6B566',
    shadowColor: '#E6B566',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  loginButton: {
    height: 45,
    width: '100%',
    borderRadius: 20,
    backgroundColor: '#e7a96a',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  loginButtonDisabled: {
    backgroundColor: '#AA9B84',
  },
  loginText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  error: { color: '#fff', fontSize: 13, alignSelf: 'center', fontWeight: 'bold', marginBottom: 6 },
  linkRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: 10, marginTop: 10 },
  linkText: { color: '#fff', textDecorationLine: 'underline', fontSize: 14, marginHorizontal: 10 },
  socialCustomButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    height: 45,
    marginBottom: 12,
    width: '100%',
    paddingHorizontal: 20,
  },
  socialCustomText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
});

// ✅ Sadece modal için küçük stiller (ayrı tuttum)
const mstyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    borderRadius: 16,
    backgroundColor: '#2B2140',
    padding: 18,
  },
  title: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 6 },
  desc: { color: '#E9E3F4', fontSize: 14, marginBottom: 10 },
  link: { color: '#E6B566', textDecorationLine: 'underline', fontSize: 14, marginBottom: 10 },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, marginBottom: 14 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#9E86C8',
    marginRight: 10,
    backgroundColor: 'transparent',
  },
  checkboxOn: { backgroundColor: '#9E86C8' },
  checkboxText: { color: '#fff', fontSize: 14 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  btn: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 10 },
  btnText: { color: '#fff', fontWeight: 'bold' },
});
