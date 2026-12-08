import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {useEffect, useMemo, useState} from 'react';
import {Image, Linking, NativeModules, Switch, Text, TextInput, View} from 'react-native';
import {apiMultipartRequest, apiRequest, newUuid} from './api';
import {Action, formatCardTitle, TarotCardFrame} from './Daily';
import {palette, ui} from './theme';

const DREAM_DRAFT_KEY = 'faleyna.dream.draft.v1';

const ZODIAC_TR = ['Koç', 'Boğa', 'İkizler', 'Yengeç', 'Aslan', 'Başak', 'Terazi', 'Akrep', 'Yay', 'Oğlak', 'Kova', 'Balık'];
const PLANET_TR = {Sun: 'Güneş', Moon: 'Ay', Mercury: 'Merkür', Venus: 'Venüs', Mars: 'Mars', Jupiter: 'Jüpiter', Saturn: 'Satürn', Uranus: 'Uranüs', Neptune: 'Neptün', Pluto: 'Plüton'};

const CITY_PRESETS = [
  {name: 'İstanbul', lat: '41.01', lon: '28.97', zone: 'Europe/Istanbul'},
  {name: 'Ankara', lat: '39.93', lon: '32.86', zone: 'Europe/Istanbul'},
  {name: 'İzmir', lat: '38.42', lon: '27.14', zone: 'Europe/Istanbul'},
  {name: 'Antalya', lat: '36.89', lon: '30.70', zone: 'Europe/Istanbul'},
  {name: 'Berlin', lat: '52.52', lon: '13.40', zone: 'Europe/Berlin'},
  {name: 'Londra', lat: '51.51', lon: '-0.13', zone: 'Europe/London'},
];

const FALLBACK_CARDS = [
  '0-the_fool-aptal', '1-buyucu', '2-bas_rahibe', '3-imparatorice', '4-imparator',
  '5-basrahip', '6-asiklar', '7-savas_arabasi', '8-guc', '9-ermis',
  '10-kader_carki', '11-adalet', '12-asilan_adam', '13-olum', '14-denge',
  '15-seytan', '16-kule', '17-yildiz', '18-ay', '19-gunes', '20-yargi', '21-dunya',
].map(code => ({code, title: formatCardTitle(code)}));

function formatSignPos(lon) {
  const idx = Math.floor((((lon % 360) + 360) % 360) / 30);
  const deg = (lon % 30).toFixed(1);
  return `${ZODIAC_TR[idx]} ${deg}°`;
}

export function ChartWheel({chart, title}) {
  if (!chart?.planets) return null;
  const size = 210;
  const center = size / 2;
  const signRadius = 88;
  const planetRadius = 60;
  return (
    <View style={{gap: 8, paddingVertical: 6}}>
      {!!title && <Text style={ui.heading}>{title}</Text>}
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 2,
          borderColor: palette.primary,
          backgroundColor: '#fffdf9',
          alignSelf: 'center',
          position: 'relative',
        }}>
        <View
          style={{
            position: 'absolute',
            left: center - 44,
            top: center - 44,
            width: 88,
            height: 88,
            borderRadius: 44,
            borderWidth: 1,
            borderColor: palette.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Text style={{fontSize: 11, color: palette.muted, textAlign: 'center'}}>
            {chart.ascendant != null ? `ASC ${formatSignPos(chart.ascendant)}` : 'Saat bilinmiyor'}
          </Text>
        </View>
        {ZODIAC_TR.map((name, i) => {
          const rad = ((i * 30 + 15 - 90) * Math.PI) / 180;
          const x = center + Math.cos(rad) * signRadius - 18;
          const y = center + Math.sin(rad) * signRadius - 8;
          return (
            <Text key={name} style={{position: 'absolute', left: x, top: y, width: 36, textAlign: 'center', fontSize: 9, color: palette.muted}}>
              {name.slice(0, 3)}
            </Text>
          );
        })}
        {chart.planets.map(p => {
          const rad = ((p.longitude - 90) * Math.PI) / 180;
          const x = center + Math.cos(rad) * planetRadius - 10;
          const y = center + Math.sin(rad) * planetRadius - 8;
          return (
            <Text key={p.body} style={{position: 'absolute', left: x, top: y, fontSize: 10, fontWeight: '700', color: palette.primary}}>
              {(PLANET_TR[p.body] || p.body).slice(0, 2)}
            </Text>
          );
        })}
      </View>
      <Text style={ui.muted}>
        {chart.planets.map(p => `${PLANET_TR[p.body] || p.body}: ${formatSignPos(p.longitude)}`).join(' · ')}
      </Text>
      {chart.wholeSignHouses && <Text style={ui.muted}>1. Ev: {formatSignPos(chart.wholeSignHouses[0])}</Text>}
    </View>
  );
}

function validDateStr(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s.trim());
}

function validTimeStr(s) {
  return /^\d{2}:\d{2}$/.test(s.trim());
}

export default function ReadingComposer({offer, quota, session, onSessionChange, onBooked, onOpenWallet, onOpenAuth, onCancel}) {
  const [note, setNote] = useState('');
  const [deckCards, setDeckCards] = useState(FALLBACK_CARDS);
  const [cardQuery, setCardQuery] = useState('');
  const [cards, setCards] = useState([]);
  const [photos, setPhotos] = useState([null, null, null]);
  const [birthDate, setBirthDate] = useState('1995-06-15');
  const [birthTime, setBirthTime] = useState('12:00');
  const [unknownTime, setUnknownTime] = useState(false);
  const [zone, setZone] = useState('Europe/Istanbul');
  const [lat, setLat] = useState('41.01');
  const [lon, setLon] = useState('28.97');
  const [solarYear, setSolarYear] = useState('2026');
  const [startDate, setStartDate] = useState('2026-12-01');
  const [endDate, setEndDate] = useState('2026-12-15');
  const [partnerDate, setPartnerDate] = useState('1996-08-20');
  const [partnerTime, setPartnerTime] = useState('12:00');
  const [unknownPartnerTime, setUnknownPartnerTime] = useState(true);
  const [partnerConsent, setPartnerConsent] = useState(false);
  const [quote, setQuote] = useState(null);
  const [walletAvailable, setWalletAvailable] = useState(null);
  const [requestKey, setRequestKey] = useState(() => newUuid());
  const [chartPreview, setChartPreview] = useState(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (offer.kind === 'tarot') {
      apiRequest('/catalog/decks/legacy-tarot/cards')
        .then(rows => {
          if (Array.isArray(rows) && rows.length > 0) setDeckCards(rows);
        })
        .catch(() => {});
    }
    if (offer.kind === 'dream') {
      AsyncStorage.getItem(DREAM_DRAFT_KEY)
        .then(saved => {
          if (saved) setNote(saved);
        })
        .catch(() => {});
    }
  }, [offer.kind]);

  useEffect(() => {
    if (offer.kind === 'dream') {
      AsyncStorage.setItem(DREAM_DRAFT_KEY, note).catch(() => {});
    }
  }, [offer.kind, note]);

  const isAstro = offer.kind === 'natal' || offer.kind === 'solar' || offer.kind === 'transit' || offer.kind === 'compatibility';

  const canConfirmInput = useMemo(() => {
    if (offer.kind === 'coffee') return photos.every(Boolean);
    if (offer.kind === 'dream') return note.trim().length > 0;
    if (offer.kind === 'tarot') return cards.length === 3;
    if (isAstro) {
      if (!validDateStr(birthDate) || (!unknownTime && !validTimeStr(birthTime))) return false;
      if (offer.kind === 'transit') return validDateStr(startDate) && validDateStr(endDate) && startDate <= endDate;
      if (offer.kind === 'compatibility') {
        return partnerConsent && validDateStr(partnerDate) && (unknownPartnerTime || validTimeStr(partnerTime));
      }
      return true;
    }
    return true;
  }, [offer.kind, isAstro, note, cards.length, photos, birthDate, birthTime, unknownTime, partnerDate, partnerTime, unknownPartnerTime, partnerConsent, startDate, endDate]);

  async function selectMedia(slotIndex, useCamera) {
    setError('');
    setPermissionDenied(false);
    const media = NativeModules.FaleynaMedia;
    const fn = useCamera ? media?.captureJpeg : media?.pickJpeg;
    if (!fn) {
      setError('Bu cihazda medya modülü hazır değil.');
      return;
    }
    try {
      const picked = await fn();
      const next = [...photos];
      next[slotIndex] = picked;
      setPhotos(next);
    } catch (e) {
      if (e?.code === 'PERMISSION_DENIED') {
        setPermissionDenied(true);
        setError('Kamera veya galeri izni reddedildi. Ayarlardan izin verebilir veya diğer seçeneği kullanabilirsin.');
      } else if (e?.code !== 'PICK_CANCELLED') {
        setError(e?.message || 'Fotoğraf alınamadı.');
      }
    }
  }

  function chartPayload(dateStr = birthDate, timeStr = unknownTime ? null : `${birthTime}:00`) {
    return {
      date: dateStr.trim(),
      time: timeStr,
      latitude: Number(lat) || 41.01,
      longitude: Number(lon) || 28.97,
      zone: zone.trim() || 'Europe/Istanbul',
    };
  }

  function addCard(code) {
    if (cards.includes(code) || cards.length >= 3) return;
    setCards([...cards, code]);
  }

  function removeCardAt(index) {
    setCards(cards.filter((_, i) => i !== index));
  }

  function pickRandomCards() {
    const pool = deckCards.map(c => c.code);
    const picked = [];
    while (picked.length < 3 && pool.length) {
      const idx = Math.floor(Math.random() * pool.length);
      picked.push(pool.splice(idx, 1)[0]);
    }
    setCards(picked);
  }

  async function previewChart() {
    setBusy(true);
    setError('');
    try {
      if (offer.kind === 'natal') {
        const res = await apiRequest('/astrology/chart', {method: 'POST', body: chartPayload(), session, onSessionChange});
        setChartPreview({kind: 'natal', chart: res});
      } else if (offer.kind === 'solar') {
        const res = await apiRequest('/astrology/solar-return', {
          method: 'POST',
          body: {birth: chartPayload(), year: Number(solarYear) || 2026, latitude: Number(lat) || 41.01, longitude: Number(lon) || 28.97, zone: zone.trim() || 'Europe/Istanbul'},
          session,
          onSessionChange,
        });
        setChartPreview({kind: 'solar', returnUtc: res.returnUtc, chart: res.chart});
      } else if (offer.kind === 'transit') {
        const res = await apiRequest('/astrology/transit', {method: 'POST', body: {birth: chartPayload(), startDate: startDate.trim(), endDate: endDate.trim()}, session, onSessionChange});
        setChartPreview({kind: 'transit', chart: res.natal, samples: res.samples});
      } else if (offer.kind === 'compatibility') {
        const res = await apiRequest('/astrology/compatibility', {
          method: 'POST',
          body: {
            first: chartPayload(),
            second: chartPayload(partnerDate, unknownPartnerTime ? null : `${partnerTime}:00`),
            secondPersonConsent: partnerConsent,
          },
          session,
          onSessionChange,
        });
        setChartPreview({kind: 'compatibility', chart: res.first, aspects: res.aspects});
      }
    } catch (e) {
      setError(e.code || e.message);
    } finally {
      setBusy(false);
    }
  }

  async function requestQuote() {
    if (!session) {
      setError('Yorum başlatmak için önce Hesap ekranından giriş yapmalısın.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const [q, w] = await Promise.all([
        apiRequest('/quotes', {method: 'POST', body: {kind: offer.kind, advisor: offer.advisor}, session, onSessionChange}),
        apiRequest('/wallet', {session, onSessionChange}).catch(() => null),
      ]);
      setRequestKey(newUuid());
      setQuote(q);
      if (w) setWalletAvailable(w.available);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmBooking() {
    if (!quote || busy) return;
    setBusy(true);
    setError('');
    try {
      if (offer.kind === 'coffee') {
        const formData = new FormData();
        formData.append('requestKey', requestKey);
        if (note.trim()) formData.append('note', note.trim());
        photos.forEach((p, idx) => {
          formData.append(`photo${idx + 1}`, {
            uri: p.uri,
            name: p.fileName || `coffee${idx + 1}.jpg`,
            type: p.type || 'image/jpeg',
          });
        });
        const res = await apiMultipartRequest(`/quotes/${quote.id}/confirm-coffee`, {
          formData,
          session,
          onSessionChange,
        });
        onBooked(res.readingId);
        return;
      }
      const body = {requestKey};
      if (offer.kind === 'dream') {
        body.note = note.trim();
        body.cards = [];
      } else if (offer.kind === 'tarot') {
        body.note = note.trim();
        body.cards = cards;
      } else if (offer.kind === 'natal') {
        body.chart = chartPayload();
      } else if (offer.kind === 'solar') {
        body.solarReturn = {
          birth: chartPayload(),
          year: Number(solarYear) || 2026,
          latitude: Number(lat) || 41.01,
          longitude: Number(lon) || 28.97,
          zone: zone.trim() || 'Europe/Istanbul',
        };
      } else if (offer.kind === 'transit') {
        body.transit = {birth: chartPayload(), startDate: startDate.trim(), endDate: endDate.trim()};
      } else if (offer.kind === 'compatibility') {
        body.compatibility = {
          first: chartPayload(),
          second: chartPayload(partnerDate, unknownPartnerTime ? null : `${partnerTime}:00`),
          secondPersonConsent: partnerConsent,
        };
      }
      const res = await apiRequest(`/quotes/${quote.id}/confirm`, {
        method: 'POST',
        body,
        session,
        onSessionChange,
      });
      if (offer.kind === 'dream') {
        await AsyncStorage.removeItem(DREAM_DRAFT_KEY).catch(() => {});
      }
      onBooked(res.readingId);
    } catch (e) {
      if (e.code === 'insufficient_balance' || e.code === 'insufficient_funds') {
        setError('Kullanılabilir Ametist bakiyen yetersiz. Cüzdan ekranından bakiye veya reklam ödülü alabilirsin.');
      } else if (e.code === 'price_changed' || e.code === 'quote_expired' || e.code === 'quota_changed') {
        setQuote(null);
        setError('Teklif tutarı veya hak durumu değişti. Güncel teklifi yeniden al.');
      } else {
        setError(e.code || e.message);
      }
    } finally {
      setBusy(false);
    }
  }

  const filteredDeck = cardQuery.trim()
    ? deckCards.filter(
        c =>
          c.title.toLowerCase().includes(cardQuery.trim().toLowerCase()) ||
          c.code.toLowerCase().includes(cardQuery.trim().toLowerCase()),
      )
    : deckCards;

  return (
    <View style={ui.card}>
      <Text accessibilityRole="header" style={ui.heading}>
        {offer.title} · {offer.displayName}
      </Text>
      <Text style={ui.muted}>Sonuç en erken 5 dakika sonra açılır.</Text>
      {offer.kind === 'coffee' && quota && (
        <Text style={ui.success}>
          Günlük ücretsiz kahve hakkın: {quota.remainingToday} / {quota.dailyFreeSlots}
        </Text>
      )}

      {(offer.kind === 'dream' || offer.kind === 'tarot') && (
        <TextInput
          accessibilityLabel={offer.kind === 'dream' ? 'Rüya metni' : 'Niyetin'}
          placeholder={offer.kind === 'dream' ? 'Hatırladığın rüyayı yaz...' : 'Niyetini yaz (isteğe bağlı)'}
          multiline
          value={note}
          onChangeText={setNote}
          style={[ui.input, ui.textArea]}
        />
      )}

      {offer.kind === 'tarot' && (
        <View style={{gap: 8}}>
          <Text style={ui.body}>Seçilen kart sırası ({cards.length}/3):</Text>
          {[0, 1, 2].map(slot => (
            <View key={slot} style={ui.softCard}>
              {cards[slot] ? (
                <>
                  <TarotCardFrame code={cards[slot]} positionLabel={`${slot + 1}. Pozisyon`} />
                  <Action title={`${slot + 1}. kartı kaldır`} onPress={() => removeCardAt(slot)} />
                </>
              ) : (
                <Text style={ui.body}>{slot + 1}. Pozisyon: Seçilmedi</Text>
              )}
            </View>
          ))}
          <View style={ui.row}>
            <Action title="Rastgele 3 kart seç" onPress={pickRandomCards} />
            {cards.length > 0 && <Action title="Son seçimi geri al" onPress={() => setCards(cards.slice(0, -1))} />}
          </View>
          <TextInput
            accessibilityLabel="Kart ara"
            placeholder="78 karttan ara (ör. Güneş, Kupa, Aptal)"
            value={cardQuery}
            onChangeText={setCardQuery}
            style={ui.input}
          />
          <View style={ui.row}>
            {filteredDeck.slice(0, 12).map(c => (
              <Action key={c.code} title={c.title} disabled={cards.includes(c.code) || cards.length >= 3} onPress={() => addCard(c.code)} />
            ))}
          </View>
          <Text style={ui.muted}>Deste boyutu: {deckCards.length} kart</Text>
        </View>
      )}

      {offer.kind === 'coffee' && (
        <View style={{gap: 8}}>
          <View style={ui.softCard}>
            <Text style={ui.body}>Çekim kılavuzu</Text>
            <Text style={ui.muted}>1. Fincan içini iyi ışıkta, parlamadan yukarıdan çek.</Text>
            <Text style={ui.muted}>2. Fincanın diğer yüzünü eğimli açıyla ekle.</Text>
            <Text style={ui.muted}>3. Tabağı düz açıyla seç; 3 fotoğraf dolmadan devam açılmaz.</Text>
          </View>
          {['Fincanın içi', 'Fincanın diğer yüzü', 'Tabak'].map((label, idx) => (
            <View key={label} style={ui.softCard}>
              <View style={ui.row}>
                {photos[idx]?.uri && <Image source={{uri: photos[idx].uri}} style={ui.thumb} accessibilityLabel={`${label} önizleme`} />}
                <View style={{flex: 1}}>
                  <Text style={ui.body}>
                    {idx + 1}. {label}
                  </Text>
                  <Text style={ui.muted}>
                    {photos[idx] ? `${photos[idx].fileName} (${Math.round((photos[idx].size || 0) / 1024)} KB)` : 'Seçilmedi'}
                  </Text>
                </View>
              </View>
              <View style={ui.row}>
                <Action title="Kamera" onPress={() => selectMedia(idx, true)} />
                <Action title="Galeri" onPress={() => selectMedia(idx, false)} />
                {photos[idx] && (
                  <Action
                    title="Kaldır"
                    onPress={() => {
                      const next = [...photos];
                      next[idx] = null;
                      setPhotos(next);
                    }}
                  />
                )}
              </View>
            </View>
          ))}
          {permissionDenied && <Action title="Uygulama izin ayarlarını aç" onPress={() => Linking.openSettings().catch(() => {})} />}
          <TextInput
            accessibilityLabel="Kahve notun"
            placeholder="Niyetin veya kısa not (isteğe bağlı)"
            value={note}
            onChangeText={setNote}
            style={ui.input}
          />
        </View>
      )}

      {isAstro && (
        <View style={{gap: 8}}>
          <Text style={ui.muted}>Hızlı konum seçimi:</Text>
          <View style={ui.row}>
            {CITY_PRESETS.map(city => (
              <Action
                key={city.name}
                title={city.name}
                onPress={() => {
                  setLat(city.lat);
                  setLon(city.lon);
                  setZone(city.zone);
                }}
              />
            ))}
          </View>
          <TextInput accessibilityLabel="Doğum tarihi" placeholder="YYYY-AA-GG" value={birthDate} onChangeText={setBirthDate} style={ui.input} />
          <View style={ui.row}>
            <Switch accessibilityLabel="Saati bilmiyorum" value={unknownTime} onValueChange={setUnknownTime} />
            <Text style={ui.body}>Saati bilmiyorum (evler çıkarılmaz)</Text>
          </View>
          {!unknownTime && (
            <TextInput accessibilityLabel="Doğum saati" placeholder="SS:DD" value={birthTime} onChangeText={setBirthTime} style={ui.input} />
          )}
          <TextInput accessibilityLabel="Saat dilimi" placeholder="Europe/Istanbul" value={zone} onChangeText={setZone} style={ui.input} />
          <View style={ui.row}>
            <TextInput accessibilityLabel="Enlem" placeholder="Enlem" value={lat} onChangeText={setLat} style={[ui.input, {flex: 1}]} />
            <TextInput accessibilityLabel="Boylam" placeholder="Boylam" value={lon} onChangeText={setLon} style={[ui.input, {flex: 1}]} />
          </View>
          {offer.kind === 'solar' && (
            <TextInput accessibilityLabel="Dönüş yılı" placeholder="2026" keyboardType="number-pad" value={solarYear} onChangeText={setSolarYear} style={ui.input} />
          )}
          {offer.kind === 'transit' && (
            <View style={ui.row}>
              <TextInput accessibilityLabel="Başlangıç" placeholder="YYYY-AA-GG" value={startDate} onChangeText={setStartDate} style={[ui.input, {flex: 1}]} />
              <TextInput accessibilityLabel="Bitiş" placeholder="YYYY-AA-GG" value={endDate} onChangeText={setEndDate} style={[ui.input, {flex: 1}]} />
            </View>
          )}
          {offer.kind === 'compatibility' && (
            <>
              <TextInput accessibilityLabel="İkinci doğum tarihi" placeholder="YYYY-AA-GG" value={partnerDate} onChangeText={setPartnerDate} style={ui.input} />
              <View style={ui.row}>
                <Switch accessibilityLabel="İkinci kişinin saatini bilmiyorum" value={unknownPartnerTime} onValueChange={setUnknownPartnerTime} />
                <Text style={ui.body}>İkinci kişinin saati bilinmiyor</Text>
              </View>
              {!unknownPartnerTime && (
                <TextInput accessibilityLabel="İkinci doğum saati" placeholder="SS:DD" value={partnerTime} onChangeText={setPartnerTime} style={ui.input} />
              )}
              <View style={ui.row}>
                <Switch accessibilityLabel="İkinci kişinin izni" value={partnerConsent} onValueChange={setPartnerConsent} />
                <Text style={ui.body}>İkinci kişinin verisini kullanma iznim var</Text>
              </View>
            </>
          )}
          <Action title="Haritayı hesapla ve önizle" onPress={previewChart} />
          {chartPreview?.chart && <ChartWheel chart={chartPreview.chart} title="Hesaplanan harita" />}
          {chartPreview?.chart?.aspects?.length > 0 && (
            <Text style={ui.muted}>
              Öne çıkan gezegen açıları: {chartPreview.chart.aspects.slice(0, 5).map(a => `${a.firstBody}-${a.secondBody} (${a.aspect})`).join(' · ')}
            </Text>
          )}
          {chartPreview?.returnUtc && <Text style={ui.muted}>Solar Return anı (UTC): {chartPreview.returnUtc}</Text>}
          {chartPreview?.samples?.length > 0 && (
            <Text style={ui.muted}>Örnek geçiş günü sayısı: {chartPreview.samples.length}</Text>
          )}
          {chartPreview?.aspects && <Text style={ui.muted}>Bulunan sinastri açısı: {chartPreview.aspects.length}</Text>}
        </View>
      )}

      {!quote ? (
        <View style={{gap: 6}}>
          <Action
            variant="primary"
            disabled={busy}
            title={busy ? 'Teklif alınıyor...' : 'Teklif al'}
            onPress={canConfirmInput && !busy ? requestQuote : () => setError('Lütfen gerekli alanları eksiksiz ve geçerli biçimde tamamla.')}
          />
          {!session && onOpenAuth && <Action title="Giriş yapmak için Hesap ekranını aç" onPress={onOpenAuth} />}
        </View>
      ) : (
        <View style={ui.softCard}>
          <Text style={ui.body}>
            Teklif tutarı: {quote.amount} Ametist {walletAvailable !== null ? `(Kullanılabilir bakiye: ${walletAvailable} Ametist)` : ''}
          </Text>
          <Text style={ui.muted}>Son onay zamanı: {quote.expiresAt.replace('T', ' ').slice(0, 19)} UTC</Text>
          <Action variant="primary" disabled={busy} title={busy ? 'Gönderiliyor...' : 'Onayla ve gönder'} onPress={confirmBooking} />
          {onOpenWallet && <Action title="Cüzdana git" onPress={onOpenWallet} />}
          <Action title="Vazgeç" onPress={() => setQuote(null)} />
        </View>
      )}
      {!!error && <Text style={ui.error}>{error}</Text>}
      <Action title="Geri" onPress={onCancel} />
    </View>
  );
}
