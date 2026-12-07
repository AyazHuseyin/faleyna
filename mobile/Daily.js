import React, {useEffect, useState} from 'react';
import {ActivityIndicator, AppState, Pressable, Share, Text, View} from 'react-native';
import {apiRequest} from './api';
import {noteIntentionRead} from './dailyAd';
import {apiBase} from './environment';
import {palette, ui} from './theme';

export const signs = [
  {id: 'koc', name: 'Koç'},
  {id: 'boga', name: 'Boğa'},
  {id: 'ikizler', name: 'İkizler'},
  {id: 'yengec', name: 'Yengeç'},
  {id: 'aslan', name: 'Aslan'},
  {id: 'basak', name: 'Başak'},
  {id: 'terazi', name: 'Terazi'},
  {id: 'akrep', name: 'Akrep'},
  {id: 'yay', name: 'Yay'},
  {id: 'oglak', name: 'Oğlak'},
  {id: 'kova', name: 'Kova'},
  {id: 'balik', name: 'Balık'},
];

const cache = new Map();

export const SIGN_SYMBOLS = {
  koc: '♈', boga: '♉', ikizler: '♊', yengec: '♋', aslan: '♌', basak: '♍',
  terazi: '♎', akrep: '♏', yay: '♐', oglak: '♑', kova: '♒', balik: '♓',
};

function cardSuitGlyph(code = '') {
  if (code.includes('kupa')) return '🏆';
  if (code.includes('kilic')) return '⚔';
  if (code.includes('tilsim')) return '🪙';
  if (code.includes('degnek')) return '🪄';
  if (code.includes('gunes')) return '☀';
  if (code.includes('ay')) return '☽';
  if (code.includes('yildiz')) return '★';
  return '✦';
}

export function TarotCardFrame({code, positionLabel}) {
  return (
    <View
      style={{
        borderRadius: 16,
        borderWidth: 2,
        borderColor: palette.highlight,
        backgroundColor: '#2f1c35',
        padding: 14,
        gap: 4,
      }}>
      {!!positionLabel && <Text style={{fontSize: 12, fontWeight: '600', color: '#e6c57a'}}>{positionLabel}</Text>}
      <Text style={{fontSize: 22, color: '#f7d98a'}}>{cardSuitGlyph(code)}</Text>
      <Text style={{fontSize: 18, fontWeight: '700', color: '#fffdf9'}}>{formatCardTitle(code)}</Text>
    </View>
  );
}

export function formatCardTitle(code) {
  if (!code) return '';
  const idx = code.indexOf('-');
  if (idx < 0) return code;
  const num = code.slice(0, idx);
  const rest = code.slice(idx + 1);
  const part = rest.includes('-') ? rest.slice(rest.lastIndexOf('-') + 1) : rest;
  const label = part
    .split('_')
    .filter(Boolean)
    .map(w => w[0].toUpperCase() + w.slice(1))
    .join(' ');
  return `${num} · ${label}`;
}

export function Action({title, onPress, variant = 'soft', disabled = false, testID}) {
  const bg =
    disabled
      ? '#e2dce0'
      : variant === 'primary'
        ? palette.primary
        : variant === 'danger'
          ? palette.error
          : palette.softButton;
  const fg = disabled ? palette.muted : variant === 'soft' ? palette.softButtonText : palette.primaryText;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{disabled}}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 48,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 14,
        backgroundColor: bg,
        marginVertical: 3,
        justifyContent: 'center',
      }}>
      <Text style={{fontSize: 17, fontWeight: '600', color: fg}}>{title}</Text>
    </Pressable>
  );
}

export function Daily({kind}) {
  const [attempt, refresh] = useState(0);
  const [item, setItem] = useState(null);
  const [error, setError] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', status => {
      if (status === 'active') refresh(n => n + 1);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let rollover;
    const timeout = setTimeout(() => controller.abort(), 10000);
    setError(false);
    setItem(null);
    setShareFailed(false);
    async function read() {
      try {
        let data = cache.get(kind);
        if (!data || Date.parse(data.expiresAt) <= Date.now()) {
          const response = await fetch(`${apiBase}/api/v1/daily/${kind}?locale=tr`, {signal: controller.signal});
          if (!response.ok) throw Error();
          data = await response.json();
          if (!data.body || !Number.isFinite(Date.parse(data.expiresAt))) throw Error();
          cache.set(kind, data);
        }
        if (!active) return;
        setItem(data);
        if (kind === 'intention') noteIntentionRead();
        rollover = setTimeout(() => refresh(n => n + 1), Math.max(1000, Date.parse(data.expiresAt) - Date.now() + 100));
      } catch {
        if (active) setError(true);
      } finally {
        clearTimeout(timeout);
      }
    }
    read();
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timeout);
      clearTimeout(rollover);
    };
  }, [kind, attempt]);

  const glyph = kind === 'intention' ? '✦ ' : `${SIGN_SYMBOLS[kind] || ''} `;
  const title = kind === 'intention' ? 'Günün niyeti' : `${signs.find(s => s.id === kind)?.name} · Günlük burç`;

  return (
    <View style={{gap: 12}}>
      <Text accessibilityRole="header" style={{fontSize: 28, color: '#38213c', fontWeight: '600'}}>
        {title}
      </Text>
      <Text style={ui.badge}>{glyph}{kind === 'intention' ? 'Günlük editör seçimi' : 'Astrolojik günlük yorum'}</Text>
      {item ? (
        <>
          <Text style={ui.muted}>{item.day}</Text>
          <Text testID="daily-body" style={{fontSize: 21, lineHeight: 31, color: '#38213c'}}>
            {item.body}
          </Text>
          <Action
            title="Paylaş"
            onPress={async () => {
              try {
                await Share.share({message: `${title}\n${item.body}`});
              } catch {
                setShareFailed(true);
              }
            }}
          />
          {shareFailed && <Text style={ui.error}>Paylaşım penceresi açılamadı.</Text>}
        </>
      ) : error ? (
        <>
          <Text style={ui.error}>İçerik alınamadı.</Text>
          <Action title="Tekrar dene" onPress={() => refresh(n => n + 1)} />
        </>
      ) : (
        <ActivityIndicator accessibilityLabel="Yükleniyor" />
      )}
    </View>
  );
}

export function DailyCard({session, onSessionChange, onOpenAuth}) {
  const [draw, setDraw] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function openCard() {
    if (!session) {
      setError('Günün kartını açmak için Hesap ekranından giriş yapmalısın.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest('/daily/card', {method: 'POST', body: {}, session, onSessionChange});
      setDraw(res);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={ui.card}>
      <Text accessibilityRole="header" style={ui.heading}>
        Günün kartı
      </Text>
      {draw ? (
        <>
          <Text style={ui.muted}>
            {draw.day} · {draw.alreadyDrawn ? 'Bugünkü kartın (yeni hak tüketilmedi)' : 'Bugünkü yeni çekimin'}
          </Text>
          <TarotCardFrame code={draw.card} positionLabel="Günün kartı" />
          <Action
            title="Paylaş"
            onPress={() => Share.share({message: `Günün kartı (${draw.day}) · ${formatCardTitle(draw.card)}`})}
          />
        </>
      ) : (
        <>
          <Text style={ui.body}>Kartın kapalı. Aynı gün tekrar açmak ikinci hak tüketmez.</Text>
          <Action variant="primary" title={busy ? 'Açılıyor...' : 'Kartı aç'} disabled={busy} onPress={openCard} />
          {!session && onOpenAuth && <Action title="Hesap ekranına git" onPress={onOpenAuth} />}
        </>
      )}
      {!!error && <Text style={ui.error}>{error}</Text>}
    </View>
  );
}
