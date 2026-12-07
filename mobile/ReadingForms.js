import React, {useMemo, useState} from 'react';
import {NativeModules, Switch, Text, TextInput, View} from 'react-native';
import {apiMultipartRequest, apiRequest, newUuid} from './api';
import {Action} from './Daily';
import {palette, ui} from './theme';

const ZODIAC_TR = ['Koç', 'Boğa', 'İkizler', 'Yengeç', 'Aslan', 'Başak', 'Terazi', 'Akrep', 'Yay', 'Oğlak', 'Kova', 'Balık'];
const PLANET_TR = {Sun: 'Güneş', Moon: 'Ay', Mercury: 'Merkür', Venus: 'Venüs', Mars: 'Mars', Jupiter: 'Jüpiter', Saturn: 'Satürn', Uranus: 'Uranüs', Neptune: 'Neptün', Pluto: 'Plüton'};

function formatSignPos(lon) {
  const idx = Math.floor(((lon % 360) + 360) % 360 / 30);
  const deg = (lon % 30).toFixed(1);
  return `${ZODIAC_TR[idx]} ${deg}°`;
}

function ChartWheel({chart, title}) {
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
          <Text style={{fontSize: 11, color: palette.muted}}>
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
      {chart.wholeSignHouses && (
        <Text style={ui.muted}>1. Ev: {formatSignPos(chart.wholeSignHouses[0])}</Text>
      )}
    </View>
  );
}

const SAMPLE_CARDS = [
  '0-the_fool-aptal', '1-buyucu', '2-bas_rahibe', '3-imparatorice', '4-imparator',
  '5-basrahip', '6-asiklar', '7-savas_arabasi', '8-guc', '9-ermis',
  '10-kader_carki', '11-adalet', '17-yildiz', '18-ay', '19-gunes', '21-dunya',
];

export default function ReadingComposer({offer, session, onSessionChange, onBooked, onCancel}) {
  const [note, setNote] = useState('');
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
  const [partnerConsent, setPartnerConsent] = useState(false);
  const [quote, setQuote] = useState(null);
  const [requestKey, setRequestKey] = useState(() => newUuid());
  const [chartPreview, setChartPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canConfirmInput = useMemo(() => {
    if (offer.kind === 'coffee') return photos.every(Boolean);
    if (offer.kind === 'dream') return note.trim().length > 0;
    if (offer.kind === 'tarot') return cards.length === 3;
    if (offer.kind === 'compatibility') return partnerConsent;
    if (offer.kind === 'transit') return startDate <= endDate;
    return true;
  }, [offer.kind, note, cards.length, photos, partnerConsent, startDate, endDate]);

  async function pickPhoto(slotIndex) {
    setError('');
    const media = NativeModules.FaleynaMedia;
    if (!media?.pickJpeg) {
      setError('Bu cihazda fotoğraf seçici modülü hazır değil.');
      return;
    }
    try {
      const picked = await media.pickJpeg();
      const next = [...photos];
      next[slotIndex] = picked;
      setPhotos(next);
    } catch (e) {
      if (e?.code !== 'PICK_CANCELLED') {
        setError(e?.message || 'Fotoğraf seçilemedi.');
      }
    }
  }

  function chartPayload(dateStr = birthDate, timeStr = unknownTime ? null : `${birthTime}:00`) {
    return {
      date: dateStr,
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

  function pickRandomCards() {
    const pool = [...SAMPLE_CARDS];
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
        const res = await apiRequest('/astrology/transit', {method: 'POST', body: {birth: chartPayload(), startDate, endDate}, session, onSessionChange});
        setChartPreview({kind: 'transit', chart: res.natal, samples: res.samples});
      } else if (offer.kind === 'compatibility') {
        const res = await apiRequest('/astrology/compatibility', {
          method: 'POST',
          body: {first: chartPayload(), second: chartPayload(partnerDate, null), secondPersonConsent: partnerConsent},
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
      const q = await apiRequest('/quotes', {
        method: 'POST',
        body: {kind: offer.kind, advisor: offer.advisor},
        session,
        onSessionChange,
      });
      setRequestKey(newUuid());
      setQuote(q);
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
        body.transit = {birth: chartPayload(), startDate, endDate};
      } else if (offer.kind === 'compatibility') {
        body.compatibility = {
          first: chartPayload(),
          second: chartPayload(partnerDate, null),
          secondPersonConsent: partnerConsent,
        };
      }
      const res = await apiRequest(`/quotes/${quote.id}/confirm`, {
        method: 'POST',
        body,
        session,
        onSessionChange,
      });
      onBooked(res.readingId);
    } catch (e) {
      if (e.code === 'insufficient_funds') {
        setError('Kullanılabilir Ametist bakiyen yetersiz.');
      } else if (e.code === 'price_changed' || e.code === 'quote_expired') {
        setQuote(null);
        setError('Teklif tutarı güncellendi veya süresi doldu. Lütfen güncel teklifi tekrar al.');
      } else {
        setError(e.code || e.message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={ui.card}>
      <Text accessibilityRole="header" style={ui.heading}>{offer.title} · {offer.displayName}</Text>
      <Text style={ui.muted}>Sonuç en erken 5 dakika sonra açılır.</Text>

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
          <Text style={ui.body}>Seçilen kartlar ({cards.length}/3): {cards.join(' · ') || 'Henüz seçilmedi'}</Text>
          <View style={ui.row}>
            <Action title="Rastgele 3 kart seç" onPress={pickRandomCards} />
            <Action title="Son seçimi geri al" onPress={() => setCards(cards.slice(0, -1))} />
          </View>
          <View style={ui.row}>
            {SAMPLE_CARDS.slice(0, 6).map(c => (
              <Action key={c} title={c} onPress={() => addCard(c)} />
            ))}
          </View>
        </View>
      )}

      {offer.kind === 'coffee' && (
        <View style={{gap: 8}}>
          <Text style={ui.muted}>Fincanın içi, karşı açı ve tabak fotoğrafları olmadan devam açılamaz.</Text>
          {['Fincanın içi', 'Fincanın diğer yüzü', 'Tabak'].map((label, idx) => (
            <View key={label} style={{gap: 4}}>
              <Text style={ui.body}>
                {idx + 1}. {label}: {photos[idx] ? `${photos[idx].fileName} (${Math.round((photos[idx].size || 0) / 1024)} KB)` : 'Seçilmedi'}
              </Text>
              <View style={ui.row}>
                <Action title={photos[idx] ? `${label} · Değiştir` : `${label} · Fotoğraf seç`} onPress={() => pickPhoto(idx)} />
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
          <TextInput
            accessibilityLabel="Kahve notun"
            placeholder="Niyetin veya kısa not (isteğe bağlı)"
            value={note}
            onChangeText={setNote}
            style={ui.input}
          />
        </View>
      )}

      {(offer.kind === 'natal' || offer.kind === 'solar' || offer.kind === 'transit' || offer.kind === 'compatibility') && (
        <View style={{gap: 8}}>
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
            <TextInput accessibilityLabel="Dönüş yılı" placeholder="2026" value={solarYear} onChangeText={setSolarYear} style={ui.input} />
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
                <Switch accessibilityLabel="İkinci kişinin izni" value={partnerConsent} onValueChange={setPartnerConsent} />
                <Text style={ui.body}>İkinci kişinin verisini kullanma iznim var</Text>
              </View>
            </>
          )}
          <Action title="Haritayı hesapla ve önizle" onPress={previewChart} />
          {chartPreview?.chart && <ChartWheel chart={chartPreview.chart} title="Hesaplanan harita" />}
          {chartPreview?.returnUtc && <Text style={ui.muted}>Solar Return anı (UTC): {chartPreview.returnUtc}</Text>}
          {chartPreview?.samples?.length > 0 && (
            <Text style={ui.muted}>İlk örnek gün açıları: {chartPreview.samples[0].aspects?.length || 0} açı</Text>
          )}
          {chartPreview?.aspects && (
            <Text style={ui.muted}>Bulunan sinastri açısı: {chartPreview.aspects.length}</Text>
          )}
        </View>
      )}

      {!quote ? (
        <Action title={busy ? 'Teklif alınıyor...' : 'Teklif al'} onPress={canConfirmInput && !busy ? requestQuote : () => setError('Gerekli alanları tamamla.')} />
      ) : (
        <View style={{gap: 8}}>
          <Text style={ui.body}>Teklif tutarı: {quote.amount} Ametist</Text>
          <Action title={busy ? 'Gönderiliyor...' : 'Onayla ve gönder'} onPress={confirmBooking} />
          <Action title="Vazgeç" onPress={() => setQuote(null)} />
        </View>
      )}
      {!!error && <Text style={ui.error}>{error}</Text>}
      <Action title="Geri" onPress={onCancel} />
    </View>
  );
}
