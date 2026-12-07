import React, {useEffect, useState} from 'react';
import {Linking, NativeModules, Pressable, Switch, Text, TextInput, View} from 'react-native';
import {apiRequest, saveSession} from './api';
import {Action} from './Daily';
import {isAppleSignInSupported, requestAppleIdToken, requestGoogleIdToken} from './socialAuth';
import {palette, ui} from './theme';

const LEGAL_URLS = [
  ['Gizlilik Politikası', 'https://faleyna.com/privacy.html'],
  ['Kullanım Koşulları', 'https://faleyna.com/terms.html'],
  ['Hesap ve Veri Silme', 'https://faleyna.com/account-deletion.html'],
  ['Destek Sayfası', 'https://faleyna.com/support.html'],
];

export default function AuthScreen({session, onSessionChange}) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [code, setCode] = useState('');
  const [age18, setAge18] = useState(false);
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [profile, setProfile] = useState(null);
  const [notifStatus, setNotifStatus] = useState('unknown');
  const [deviceInfo, setDeviceInfo] = useState(null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingOAuth, setPendingOAuth] = useState(null);

  async function syncDeviceState(activeSession = session) {
    const devMod = NativeModules.FaleynaDevice;
    if (!devMod) return;
    try {
      const [info, nStatus] = await Promise.all([
        devMod.getDeviceInfo?.(),
        devMod.getNotificationStatus?.(),
      ]);
      if (info) setDeviceInfo(info);
      if (nStatus) setNotifStatus(nStatus);
      if (activeSession?.accessToken && info?.deviceId) {
        await apiRequest('/devices', {
          method: 'POST',
          body: {deviceId: info.deviceId, platform: info.platform, pushToken: info.pushToken || null},
          session: activeSession,
          onSessionChange,
        });
      }
    } catch {}
  }

  async function refreshProfile(active = session) {
    if (!active) {
      setProfile(null);
      return;
    }
    try {
      const data = await apiRequest('/profile', {session: active, onSessionChange});
      setProfile(data);
      setDisplayName(data.displayName || '');
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    refreshProfile(session);
    syncDeviceState(session);
  }, [session?.accessToken]);

  async function submitAuth() {
    setError('');
    setStatus('');
    setBusy(true);
    try {
      if (mode === 'register') {
        const policies = [];
        if (age18) policies.push('age_18');
        if (terms) policies.push('terms');
        if (privacy) policies.push('privacy');
        await apiRequest('/auth/register', {
          method: 'POST',
          body: {email, password, displayName, policies},
        });
        setStatus('Hesap oluşturuldu. E-postana gelen doğrulama kodunu gir.');
        setMode('verify');
      } else if (mode === 'verify') {
        await apiRequest('/auth/verify-email', {method: 'POST', body: {email, code}});
        setStatus('E-posta doğrulandı. Şimdi giriş yapabilirsin.');
        setMode('login');
      } else if (mode === 'forgot') {
        await apiRequest('/auth/forgot-password', {method: 'POST', body: {email}});
        setStatus('Kod e-posta adresine gönderildi. Yeni parolanı belirle.');
        setMode('reset');
      } else if (mode === 'reset') {
        await apiRequest('/auth/reset-password', {method: 'POST', body: {email, code, newPassword: password}});
        setStatus('Parolan güncellendi. Yeni parolanla giriş yap.');
        setMode('login');
      } else {
        const next = await apiRequest('/auth/login', {method: 'POST', body: {email, password}});
        await saveSession(next);
        onSessionChange(next);
        setStatus('Giriş yapıldı.');
      }
    } catch (e) {
      setError(
        e.code === 'policy_required'
          ? '18 yaş ve kullanım/gizlilik onayları gerekli.'
          : e.code === 'email_not_verified'
            ? 'Önce e-posta adresini doğrulamalısın.'
            : e.code === 'email_exists'
              ? 'Bu e-posta adresi zaten kayıtlı.'
              : e.code === 'invalid_or_expired_code'
                ? 'Doğrulama kodu geçersiz veya süresi dolmuş.'
                : e.message,
      );
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    if (!email.trim()) {
      setError('Önce e-posta adresini gir.');
      return;
    }
    setError('');
    setStatus('');
    try {
      await apiRequest('/auth/resend-verification', {method: 'POST', body: {email}});
      setStatus('Eğer hesap varsa yeni doğrulama kodu e-postana gönderildi.');
    } catch (e) {
      setError(e.message);
    }
  }

  async function finishOAuth(payload, policies = []) {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const next = await apiRequest('/auth/oauth', {
        method: 'POST',
        body: {
          provider: payload.provider,
          idToken: payload.idToken,
          displayName: payload.displayName,
          policies,
        },
      });
      setPendingOAuth(null);
      await saveSession(next);
      onSessionChange(next);
      setStatus('Giriş yapıldı.');
    } catch (e) {
      if (e.code === 'policy_required') {
        setPendingOAuth(payload);
        setStatus('İlk kez sosyal giriş yapıyorsun. Devam etmek için 18+ ve politika onaylarını işaretle.');
      } else {
        setError(e.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function startOAuth(provider) {
    setError('');
    setStatus('');
    const result = provider === 'apple' ? await requestAppleIdToken() : await requestGoogleIdToken();
    if (!result.ok) {
      if (result.reason === 'not_configured') {
        setError(
          provider === 'google'
            ? 'Google istemci kimliği henüz yapılandırılmadı (mobile/environment.js).'
            : 'Apple ile giriş kimliği henüz yapılandırılmadı.',
        );
      } else if (result.reason !== 'cancelled') {
        setError(result.message || 'Sosyal giriş başarısız oldu.');
      }
      return;
    }
    await finishOAuth(result, []);
  }

  async function toggleNotificationPermission() {
    const devMod = NativeModules.FaleynaDevice;
    if (!devMod?.requestNotificationPermission) {
      setStatus('Bu cihazda bildirim modülü yok.');
      return;
    }
    const nextStatus = await devMod.requestNotificationPermission();
    setNotifStatus(nextStatus);
    if (nextStatus === 'granted') {
      await syncDeviceState(session);
      setStatus('Hazır yorum bildirimleri açıldı.');
    } else {
      setError('Bildirim izni reddedildi. Cihaz ayarlarından açabilirsin.');
    }
  }

  async function toggleConsent(codeName, granted) {
    setError('');
    try {
      await apiRequest('/profile/consents', {
        method: 'POST',
        body: {code: codeName, version: 1, granted},
        session,
        onSessionChange,
      });
      await refreshProfile(session);
      setStatus('İzin tercihi güncellendi.');
    } catch (e) {
      setError(e.message);
    }
  }

  async function logout() {
    setError('');
    try {
      if (deviceInfo?.deviceId && session?.accessToken) {
        await apiRequest(`/devices/${deviceInfo.deviceId}`, {method: 'DELETE', session, onSessionChange});
      }
    } catch {}
    try {
      await apiRequest('/auth/logout', {method: 'POST', session, onSessionChange});
    } catch {}
    await saveSession(null);
    onSessionChange(null);
    setProfile(null);
    setStatus('Çıkış yapıldı.');
  }

  async function saveProfile() {
    setError('');
    setStatus('');
    try {
      await apiRequest('/profile', {method: 'PATCH', body: {displayName}, session, onSessionChange});
      await refreshProfile();
      setStatus('Profil güncellendi.');
    } catch (e) {
      setError(e.message);
    }
  }

  async function deleteAccount() {
    setError('');
    try {
      await apiRequest('/profile', {method: 'DELETE', session, onSessionChange});
      await saveSession(null);
      onSessionChange(null);
      setProfile(null);
      setConfirmDelete(false);
      setStatus('Hesabın ve kişisel kayıtların silindi.');
    } catch (e) {
      setError(e.message);
    }
  }

  async function sendSupport() {
    if (!subject.trim() || !message.trim()) {
      setError('Konu ve mesaj alanları gerekli.');
      return;
    }
    setError('');
    setStatus('');
    try {
      const res = await apiRequest('/support', {method: 'POST', body: {subject, message}, session, onSessionChange});
      setSubject('');
      setMessage('');
      setStatus(`Destek talebin alındı. Takip numaran: ${res.ticketId}`);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <View style={{gap: 12}}>
      {!session ? (
        <View style={ui.card}>
          <Text accessibilityRole="header" style={ui.heading}>
            {mode === 'register'
              ? 'Hesap oluştur'
              : mode === 'verify'
                ? 'Hesabı doğrula'
                : mode === 'forgot'
                  ? 'Parola sıfırlama'
                  : mode === 'reset'
                    ? 'Yeni parola'
                    : 'Tekrar hoş geldin'}
          </Text>
          <Text style={ui.muted}>İlk sürüm 18 yaş ve üzeri içindir. Misafir olarak kataloğu ve günlük niyeti gezebilirsin.</Text>
          <TextInput
            accessibilityLabel="E-posta"
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="E-posta"
            value={email}
            onChangeText={setEmail}
            style={ui.input}
          />
          {(mode === 'login' || mode === 'register' || mode === 'reset') && (
            <TextInput
              accessibilityLabel="Parola"
              placeholder={mode === 'reset' ? 'Yeni parola (en az 8 karakter)' : 'Parola'}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              style={ui.input}
            />
          )}
          {mode === 'register' && (
            <>
              <TextInput
                accessibilityLabel="Görünen ad"
                placeholder="Görünen ad (isteğe bağlı)"
                value={displayName}
                onChangeText={setDisplayName}
                style={ui.input}
              />
              <View style={ui.row}>
                <Switch accessibilityLabel="18 yaş ve üzerindeyim" value={age18} onValueChange={setAge18} />
                <Text style={ui.body}>18 yaş ve üzerindeyim</Text>
              </View>
              <View style={ui.row}>
                <Switch accessibilityLabel="Kullanım koşullarını okudum" value={terms} onValueChange={setTerms} />
                <Text style={ui.body}>Kullanım koşullarını okudum</Text>
              </View>
              <View style={ui.row}>
                <Switch accessibilityLabel="Gizlilik metnini okudum" value={privacy} onValueChange={setPrivacy} />
                <Text style={ui.body}>Gizlilik metnini okudum</Text>
              </View>
            </>
          )}
          {(mode === 'verify' || mode === 'reset') && (
            <TextInput
              accessibilityLabel="Doğrulama kodu"
              placeholder="6 haneli doğrulama kodu"
              keyboardType="number-pad"
              value={code}
              onChangeText={setCode}
              style={ui.input}
            />
          )}
          <Action
            variant="primary"
            disabled={busy}
            title={
              busy
                ? 'İşleniyor...'
                : mode === 'register'
                  ? 'Kayıt ol'
                  : mode === 'verify'
                    ? 'Doğrula'
                    : mode === 'forgot'
                      ? 'Kod gönder'
                      : mode === 'reset'
                        ? 'Parolayı güncelle'
                        : 'Giriş yap'
            }
            onPress={submitAuth}
          />
          {mode === 'verify' && <Action title="Kodu tekrar gönder" onPress={resendCode} />}
          {pendingOAuth && (
            <View style={ui.softCard}>
              <Text style={ui.body}>İlk sosyal giriş onayı ({pendingOAuth.provider})</Text>
              <View style={ui.row}>
                <Switch accessibilityLabel="18 yaş ve üzerindeyim" value={age18} onValueChange={setAge18} />
                <Text style={ui.body}>18 yaş ve üzerindeyim</Text>
              </View>
              <View style={ui.row}>
                <Switch accessibilityLabel="Kullanım koşullarını okudum" value={terms} onValueChange={setTerms} />
                <Text style={ui.body}>Kullanım koşullarını okudum</Text>
              </View>
              <View style={ui.row}>
                <Switch accessibilityLabel="Gizlilik metnini okudum" value={privacy} onValueChange={setPrivacy} />
                <Text style={ui.body}>Gizlilik metnini okudum</Text>
              </View>
              <Action
                variant="primary"
                title="Onayla ve girişi tamamla"
                onPress={() => {
                  const p = [];
                  if (age18) p.push('age_18');
                  if (terms) p.push('terms');
                  if (privacy) p.push('privacy');
                  finishOAuth(pendingOAuth, p);
                }}
              />
              <Action title="İptal" onPress={() => setPendingOAuth(null)} />
            </View>
          )}
          <View style={ui.softCard}>
            <Action title="Google ile devam et" disabled={busy} onPress={() => startOAuth('google')} />
            {isAppleSignInSupported() && <Action title="Apple ile devam et" disabled={busy} onPress={() => startOAuth('apple')} />}
          </View>
          <View style={ui.row}>
            <Pressable onPress={() => setMode(mode === 'login' ? 'register' : 'login')}>
              <Text style={{color: palette.primary, fontWeight: '600', paddingVertical: 8}}>
                {mode === 'login' ? 'Hesap oluştur' : 'Girişe dön'}
              </Text>
            </Pressable>
            <Pressable onPress={() => setMode('forgot')}>
              <Text style={{color: palette.muted, paddingVertical: 8}}>Parolamı unuttum</Text>
            </Pressable>
            <Pressable onPress={() => setMode('verify')}>
              <Text style={{color: palette.muted, paddingVertical: 8}}>Kodu doğrula</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={ui.card}>
          <Text accessibilityRole="header" style={ui.heading}>
            Profilin
          </Text>
          {profile && (
            <>
              <Text style={ui.body}>{profile.email}</Text>
              <Text style={ui.muted}>
                Kullanılabilir: {profile.wallet.available} Ametist · Rezervde: {profile.wallet.held} Ametist
              </Text>
              <Text style={ui.muted}>Aktif onaylar: {(profile.consents || []).join(', ') || 'Yok'}</Text>
            </>
          )}
          <TextInput
            accessibilityLabel="Görünen ad"
            placeholder="Görünen ad"
            value={displayName}
            onChangeText={setDisplayName}
            style={ui.input}
          />
          <Action variant="primary" title="Profili kaydet" onPress={saveProfile} />
          <View style={ui.softCard}>
            <Text style={ui.body}>Bildirim izni: {notifStatus === 'granted' ? 'Açık' : 'Kapalı'}</Text>
            <Action title={notifStatus === 'granted' ? 'Bildirim iznini yenile' : 'Bildirimleri aç'} onPress={toggleNotificationPermission} />
            {profile?.consents && (
              <Action
                title={profile.consents.includes('privacy') ? 'Gizlilik onayını gözden geçir (aktif)' : 'Gizlilik onayını yeniden ver'}
                onPress={() => toggleConsent('privacy', !profile.consents.includes('privacy'))}
              />
            )}
          </View>
          <Action title="Çıkış yap" onPress={logout} />
          {!confirmDelete ? (
            <Action title="Hesabı sil" onPress={() => setConfirmDelete(true)} />
          ) : (
            <View style={{gap: 8}}>
              <Text style={ui.error}>Bu işlem profilini, cihaz kayıtlarını ve kişisel yorumlarını siler.</Text>
              <Action variant="danger" title="Hesabımı kalıcı olarak sil" onPress={deleteAccount} />
              <Action title="Vazgeç" onPress={() => setConfirmDelete(false)} />
            </View>
          )}
        </View>
      )}

      <View style={ui.card}>
        <Text accessibilityRole="header" style={ui.heading}>
          Destek · destek@faleyna.com
        </Text>
        <TextInput accessibilityLabel="Konu" placeholder="Konu" value={subject} onChangeText={setSubject} style={ui.input} />
        <TextInput
          accessibilityLabel="Mesaj"
          placeholder="Mesajın"
          multiline
          value={message}
          onChangeText={setMessage}
          style={[ui.input, ui.textArea]}
        />
        <Action title="Talep gönder" onPress={sendSupport} />
      </View>

      <View style={ui.card}>
        <Text accessibilityRole="header" style={ui.heading}>
          Yasal belgeler ve bilgilendirme
        </Text>
        <View style={ui.row}>
          {LEGAL_URLS.map(([label, url]) => (
            <Pressable key={url} accessibilityRole="link" onPress={() => Linking.openURL(url).catch(() => {})}>
              <Text style={{color: palette.primary, fontWeight: '600', paddingVertical: 6, marginRight: 10}}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {!!error && <Text style={ui.error}>{error}</Text>}
      {!!status && <Text style={ui.success}>{status}</Text>}
    </View>
  );
}
