import React, {useEffect, useState} from 'react';
import {Pressable, Switch, Text, TextInput, View} from 'react-native';
import {apiRequest, saveSession} from './api';
import {Action} from './Daily';
import {palette, ui} from './theme';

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
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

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
  }, [session?.accessToken]);

  async function submitAuth() {
    setError('');
    setStatus('');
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
            : e.message,
      );
    }
  }

  async function logout() {
    setError('');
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
              placeholder="Doğrulama kodu"
              value={code}
              onChangeText={setCode}
              style={ui.input}
            />
          )}
          <Action
            title={
              mode === 'register'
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
          <Text accessibilityRole="header" style={ui.heading}>Profilin</Text>
          {profile && (
            <>
              <Text style={ui.body}>{profile.email}</Text>
              <Text style={ui.muted}>
                Kullanılabilir: {profile.wallet.available} Ametist · Rezervde: {profile.wallet.held} Ametist
              </Text>
            </>
          )}
          <TextInput
            accessibilityLabel="Görünen ad"
            placeholder="Görünen ad"
            value={displayName}
            onChangeText={setDisplayName}
            style={ui.input}
          />
          <Action title="Kaydet" onPress={saveProfile} />
          <Action title="Çıkış yap" onPress={logout} />
          {!confirmDelete ? (
            <Action title="Hesabı sil" onPress={() => setConfirmDelete(true)} />
          ) : (
            <View style={{gap: 8}}>
              <Text style={ui.error}>Bu işlem profilini ve kişisel yorumlarını siler.</Text>
              <Action title="Hesabımı kalıcı olarak sil" onPress={deleteAccount} />
              <Action title="Vazgeç" onPress={() => setConfirmDelete(false)} />
            </View>
          )}
        </View>
      )}

      <View style={ui.card}>
        <Text accessibilityRole="header" style={ui.heading}>Destek · destek@faleyna.com</Text>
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

      {!!error && <Text style={ui.error}>{error}</Text>}
      {!!status && <Text style={ui.success}>{status}</Text>}
    </View>
  );
}
