import React, {useEffect, useState} from 'react';
import {Share, Text, View} from 'react-native';
import {apiRequest, newUuid, subscribeReadingUpdates} from './api';
import {buyStorePack, fetchStoreOffers, isBillingConfigured, restoreStorePurchases} from './billing';
import {Action, formatCardTitle, TarotCardFrame} from './Daily';
import {showRewardedAmethystAd} from './dailyAd';
import {ChartWheel} from './ReadingForms';
import {ui} from './theme';

const REASON_TR = {
  hold: 'Rezervasyon',
  capture: 'Tamamlanan yorum',
  release: 'İptal / başarısız iade',
  ad_reward: 'Reklam ödülü',
  'purchase:google_play': 'Google Play satın alma',
  'purchase:app_store': 'App Store satın alma',
  'refund:google_play': 'Google Play iadesi',
  'refund:app_store': 'App Store iadesi',
};

function remainingLabel(readyAt) {
  const diff = Math.max(0, Math.floor((Date.parse(readyAt) - Date.now()) / 1000));
  if (diff <= 0) return 'Hazırlanıyor';
  const mins = Math.floor(diff / 60);
  const secs = diff % 60;
  return `${mins} dk ${secs} sn sonra açılır`;
}

export default function HistoryWallet({session, onSessionChange, initialReadingId, onUnreadChange}) {
  const [pending, setPending] = useState([]);
  const [history, setHistory] = useState([]);
  const [wallet, setWallet] = useState(null);
  const [packs, setPacks] = useState([]);
  const [storeOffers, setStoreOffers] = useState({});
  const [accountId, setAccountId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [adBusy, setAdBusy] = useState(false);
  const [billingBusy, setBillingBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function loadAll() {
    if (!session) return;
    setError('');
    try {
      const [p, h, w, pk, notif, prof] = await Promise.all([
        apiRequest('/readings/pending', {session, onSessionChange}),
        apiRequest('/history?limit=10', {session, onSessionChange}),
        apiRequest('/wallet', {session, onSessionChange}),
        apiRequest('/wallet/packs'),
        apiRequest('/notifications', {session, onSessionChange}).catch(() => null),
        apiRequest('/profile', {session, onSessionChange}).catch(() => null),
      ]);
      setPending(p || []);
      setHistory(h || []);
      setWallet(w);
      setPacks(pk || []);
      if (prof?.accountId) setAccountId(prof.accountId);
      if (notif && typeof notif.unreadCount === 'number') {
        onUnreadChange?.(notif.unreadCount);
      }
      if (Array.isArray(pk) && pk.length > 0 && isBillingConfigured()) {
        const offersMap = await fetchStoreOffers(pk.map(x => x.productId), prof?.accountId);
        setStoreOffers(offersMap);
      }
    } catch (e) {
      setError(e.message);
    }
  }

  async function openReading(id) {
    setError('');
    try {
      const r = await apiRequest(`/readings/${id}`, {session, onSessionChange});
      setDetail(r);
      if (r.state === 'complete' && !r.readAt) {
        await apiRequest(`/readings/${id}/read`, {method: 'POST', session, onSessionChange});
        await loadAll();
      }
    } catch (e) {
      setError(e.message);
    }
  }

  async function cancelPending(id) {
    setError('');
    try {
      await apiRequest(`/readings/${id}/cancel`, {method: 'POST', body: {}, session, onSessionChange});
      await loadAll();
      setStatus('İstek iptal edildi ve varsa Ametist/ücretsiz hak iade edildi.');
    } catch (e) {
      setError(e.message);
    }
  }

  async function toggleLike(r) {
    try {
      const next = !r.liked;
      await apiRequest(`/readings/${r.id}/like`, {method: 'POST', body: {liked: next}, session, onSessionChange});
      setDetail({...r, liked: next});
    } catch (e) {
      setError(e.message);
    }
  }

  async function deleteReading(id) {
    try {
      await apiRequest(`/readings/${id}`, {method: 'DELETE', session, onSessionChange});
      setDetail(null);
      await loadAll();
      setStatus('Yorum kaydı silindi.');
    } catch (e) {
      setError(e.message);
    }
  }

  async function handleBuyPack(pk) {
    if (billingBusy) return;
    setBillingBusy(true);
    setError('');
    setStatus('');
    try {
      const res = await buyStorePack(pk.productId, accountId, storeOffers[pk.productId]);
      if (res.ok) {
        await loadAll();
        setStatus(`${pk.title} satın alımı mağazadan alındı; bakiye mutabakatı tamamlanınca cüzdanına yansır.`);
      } else if (res.reason === 'not_configured') {
        setError('RevenueCat mağaza anahtarı henüz girilmedi (mobile/environment.js).');
      } else if (res.reason === 'product_missing') {
        setError(`${pk.productId} ürünü mağaza konsolunda henüz tanımlı değil.`);
      } else if (res.reason !== 'cancelled') {
        setError(res.message || 'Satın alma tamamlanamadı.');
      }
    } finally {
      setBillingBusy(false);
    }
  }

  async function handleRestorePurchases() {
    if (billingBusy) return;
    setBillingBusy(true);
    setError('');
    setStatus('');
    try {
      const res = await restoreStorePurchases(accountId);
      if (res.ok) {
        await loadAll();
        setStatus('Satın alımlar mağaza ile eşleştirildi.');
      } else if (res.reason === 'not_configured') {
        setError('RevenueCat mağaza anahtarı henüz girilmedi.');
      } else {
        setError(res.message || 'Geri yükleme başarısız.');
      }
    } finally {
      setBillingBusy(false);
    }
  }

  async function earnRewardedAd() {
    if (adBusy) return;
    setAdBusy(true);
    setError('');
    setStatus('');
    try {
      const adRes = await showRewardedAmethystAd();
      if (!adRes.earned) {
        setError(
          adRes.reason === 'closed_early'
            ? 'Ödül için reklamı sonuna kadar izlemelisin.'
            : 'Şu anda uygun ödüllü reklam bulunamadı. Biraz sonra tekrar dene.',
        );
        return;
      }
      const res = await apiRequest('/wallet/ad-reward', {
        method: 'POST',
        body: {network: 'admob', eventId: newUuid(), amount: 2},
        session,
        onSessionChange,
      });
      await loadAll();
      setStatus(res.credited ? '+2 Ametist hesabına eklendi.' : 'Bu reklam ödülü daha önce işlenmiş.');
    } catch (e) {
      setError(e.message);
    } finally {
      setAdBusy(false);
    }
  }

  useEffect(() => {
    loadAll();
    return subscribeReadingUpdates(session, () => {
      loadAll();
    });
  }, [session?.accessToken]);

  useEffect(() => {
    if (initialReadingId && session) openReading(initialReadingId);
  }, [initialReadingId, session?.accessToken]);

  if (!session) {
    return (
      <View style={ui.card}>
        <Text accessibilityRole="header" style={ui.heading}>
          Geçmiş ve cüzdan
        </Text>
        <Text style={ui.muted}>Geçmiş yorumlarını ve Ametist bakiyeni görmek için Hesap ekranından giriş yap.</Text>
      </View>
    );
  }

  return (
    <View style={{gap: 12}}>
      {wallet && (
        <View style={ui.card}>
          <Text accessibilityRole="header" style={ui.heading}>
            Ametistlerin
          </Text>
          <Text style={ui.body}>
            Kullanılabilir: {wallet.available} Ametist · Rezervde: {wallet.held} Ametist
          </Text>
          <Action variant="primary" disabled={adBusy} title={adBusy ? 'Reklam açılıyor...' : 'Reklam izle (+2 Ametist)'} onPress={earnRewardedAd} />
          {packs.length > 0 && (
            <View style={ui.softCard}>
              <Text style={ui.body}>Mağaza paketleri</Text>
              {packs.map(pk => {
                const price = storeOffers[pk.productId]?.priceString;
                return (
                  <Action
                    key={pk.productId}
                    disabled={billingBusy}
                    title={price ? `${pk.title} · ${price} · Satın al` : `${pk.title} · Satın al`}
                    onPress={() => handleBuyPack(pk)}
                  />
                );
              })}
              <Action disabled={billingBusy} title="Satın alımları geri yükle" onPress={handleRestorePurchases} />
            </View>
          )}
          {wallet.ledger?.length > 0 && (
            <View style={{gap: 4}}>
              <Text style={ui.body}>Son bakiye hareketleri:</Text>
              {wallet.ledger.slice(0, 6).map(item => (
                <Text key={item.operation + item.createdAt} style={ui.muted}>
                  {REASON_TR[item.reason] || item.reason}: {item.availableDelta >= 0 ? `+${item.availableDelta}` : item.availableDelta} Ametist · {item.createdAt.slice(0, 10)}
                </Text>
              ))}
            </View>
          )}
        </View>
      )}

      {detail && (
        <View style={ui.card}>
          <Text accessibilityRole="header" style={ui.heading}>
            Yorum durumu: {detail.state === 'complete' ? 'Hazır' : detail.state}
          </Text>
          {detail.cards?.length > 0 && (
            <View style={{gap: 8}}>
              {detail.cards.map((c, idx) => (
                <TarotCardFrame key={`${c}-${idx}`} code={c} positionLabel={`${idx + 1}. Kart`} />
              ))}
            </View>
          )}
          {detail.result ? (
            <>
              <Text style={ui.title}>{detail.result.title || 'Yorumun hazır'}</Text>
              <Text style={ui.body}>{detail.result.message}</Text>
              {detail.chart?.planets && <ChartWheel chart={detail.chart} title="Harita özeti" />}
              <Action title={detail.liked ? 'Beğenildi' : 'Beğen'} onPress={() => toggleLike(detail)} />
              <Action
                title="Paylaş (kişisel alanlar gizli)"
                onPress={() => Share.share({message: `${detail.result.title || 'Faleyna'}\n${detail.result.message}`})}
              />
            </>
          ) : (
            <Text style={ui.muted}>İsteğin hazırlanıyor ({remainingLabel(detail.readyAt)}). Hazır olmadan içerik açılmaz.</Text>
          )}
          <Action title="Durumu yenile" onPress={() => openReading(detail.id)} />
          <Action title="Kaydı sil" onPress={() => deleteReading(detail.id)} />
          <Action title="Listeye dön" onPress={() => setDetail(null)} />
        </View>
      )}

      <View style={ui.card}>
        <Text accessibilityRole="header" style={ui.heading}>
          Bekleyen istekler
        </Text>
        {pending.length === 0 ? (
          <Text style={ui.muted}>Bekleyen istek yok.</Text>
        ) : (
          pending.map(p => (
            <View key={p.id} style={ui.softCard}>
              <Text style={ui.body}>
                {p.kind} · {remainingLabel(p.readyAt)}
              </Text>
              <Action title="Durumu gör" onPress={() => openReading(p.id)} />
              <Action title="İptal et ve iade al" onPress={() => cancelPending(p.id)} />
            </View>
          ))
        )}
      </View>

      <View style={ui.card}>
        <Text accessibilityRole="header" style={ui.heading}>
          Son yorumların
        </Text>
        <Text style={ui.muted}>Hesabında en son 10 tamamlanmış ve hazır yorum saklanır.</Text>
        {history.length === 0 ? (
          <Text style={ui.muted}>Henüz tamamlanmış yorum yok.</Text>
        ) : (
          history.map(item => (
            <Action
              key={item.id}
              title={`${!item.readAt ? '[Yeni] ' : ''}${item.title || item.kind} · ${item.createdAt.slice(0, 10)}`}
              onPress={() => openReading(item.id)}
            />
          ))
        )}
        <Action title="Yenile" onPress={loadAll} />
      </View>

      {!!status && <Text style={ui.success}>{status}</Text>}
      {!!error && <Text style={ui.error}>{error}</Text>}
    </View>
  );
}
