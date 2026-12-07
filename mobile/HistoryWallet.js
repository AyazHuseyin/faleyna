import React, {useEffect, useState} from 'react';
import {Share, Text, View} from 'react-native';
import {apiRequest, subscribeReadingUpdates} from './api';
import {Action} from './Daily';
import {ui} from './theme';

export default function HistoryWallet({session, onSessionChange, initialReadingId}) {
  const [pending, setPending] = useState([]);
  const [history, setHistory] = useState([]);
  const [wallet, setWallet] = useState(null);
  const [packs, setPacks] = useState([]);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');

  async function loadAll() {
    if (!session) return;
    setError('');
    try {
      const [p, h, w, pk] = await Promise.all([
        apiRequest('/readings/pending', {session, onSessionChange}),
        apiRequest('/history?limit=10', {session, onSessionChange}),
        apiRequest('/wallet', {session, onSessionChange}),
        apiRequest('/wallet/packs'),
      ]);
      setPending(p || []);
      setHistory(h || []);
      setWallet(w);
      setPacks(pk || []);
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
    } catch (e) {
      setError(e.message);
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
  }, [initialReadingId]);

  if (!session) {
    return (
      <View style={ui.card}>
        <Text accessibilityRole="header" style={ui.heading}>Geçmiş ve cüzdan</Text>
        <Text style={ui.muted}>Geçmiş yorumlarını ve Ametist bakiyeni görmek için Hesap ekranından giriş yap.</Text>
      </View>
    );
  }

  return (
    <View style={{gap: 12}}>
      {wallet && (
        <View style={ui.card}>
          <Text accessibilityRole="header" style={ui.heading}>Ametistlerin</Text>
          <Text style={ui.body}>Kullanılabilir: {wallet.available} Ametist · Rezervde: {wallet.held} Ametist</Text>
          <Text style={ui.muted}>Son işlemler: {wallet.ledger.length} kayıt</Text>
          {packs.length > 0 && (
            <Text style={ui.muted}>
              Paketler (mağaza onayı bekleniyor): {packs.map(pk => pk.title).join(' · ')}
            </Text>
          )}
        </View>
      )}

      {detail && (
        <View style={ui.card}>
          <Text accessibilityRole="header" style={ui.heading}>Yorum durumu: {detail.state}</Text>
          {detail.result ? (
            <>
              <Text style={ui.body}>{detail.result.title || 'Yorumun hazır'}</Text>
              <Text style={ui.body}>{detail.result.message}</Text>
              <Action title={detail.liked ? 'Beğenildi' : 'Beğen'} onPress={() => toggleLike(detail)} />
              <Action
                title="Paylaş (kişisel alanlar gizli)"
                onPress={() => Share.share({message: `${detail.result.title || 'Faleyna'}\n${detail.result.message}`})}
              />
            </>
          ) : (
            <Text style={ui.muted}>İsteğin hazırlanıyor. Hazır olmadan içerik açılmaz.</Text>
          )}
          <Action title="Durumu yenile" onPress={() => openReading(detail.id)} />
          <Action title="Kaydı sil" onPress={() => deleteReading(detail.id)} />
          <Action title="Listeye dön" onPress={() => setDetail(null)} />
        </View>
      )}

      <View style={ui.card}>
        <Text accessibilityRole="header" style={ui.heading}>Bekleyen istekler</Text>
        {pending.length === 0 ? (
          <Text style={ui.muted}>Bekleyen istek yok.</Text>
        ) : (
          pending.map(p => (
            <View key={p.id} style={{gap: 4}}>
              <Text style={ui.body}>{p.kind} · {p.state}</Text>
              <Action title="Durumu gör" onPress={() => openReading(p.id)} />
              <Action title="İptal et ve iade al" onPress={() => cancelPending(p.id)} />
            </View>
          ))
        )}
      </View>

      <View style={ui.card}>
        <Text accessibilityRole="header" style={ui.heading}>Son yorumların</Text>
        <Text style={ui.muted}>Hesabında en son 10 tamamlanmış ve hazır yorum saklanır.</Text>
        {history.length === 0 ? (
          <Text style={ui.muted}>Henüz tamamlanmış yorum yok.</Text>
        ) : (
          history.map(item => (
            <Action key={item.id} title={`${item.kind} · ${item.createdAt.slice(0, 10)}`} onPress={() => openReading(item.id)} />
          ))
        )}
        <Action title="Yenile" onPress={loadAll} />
      </View>
      {!!error && <Text style={ui.error}>{error}</Text>}
    </View>
  );
}
