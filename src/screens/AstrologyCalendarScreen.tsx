import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import DatePicker from 'react-native-date-picker';
import Icon from 'react-native-vector-icons/Feather';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import uuid from 'react-native-uuid';
import Layout from '../components/Layout';
import SelectPicker from '../components/SelectPicker';
import SharePopup from '../components/SharePopup';
import api from '../services/api';
import { getProfile } from '../services/userService';
import { makeTodayTimeDate, normalizeIncomingBirthDate, toTodayTimeDate } from '../utils/profileBirthDate';
import { formatCalendarDate, parseProfileDate } from '../utils/zodiacFromDate';
import { EUROPE_ISTANBUL, resolveTurkeyCoords } from '../utils/turkeyCoords';
import { useIstanbulDay } from '../utils/istanbulDay';
import eventBus from '../utils/eventBus';
import cityData from '../utils/cityData.json';

type Week = { id: string; startDay: string; endDay: string };
type Day = { day: string; status: string; title: string | null; message: string | null };
const pad = (value: number) => String(value).padStart(2, '0');
const today = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
const dateLabel = (day: string) => day.split('-').reverse().join('.');
const weekLabel = (week: Week) => `${dateLabel(week.startDay)} – ${dateLabel(week.endDay)}`;
const weekdays = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

export default function AstrologyCalendarScreen() {
  const isFocused = useIsFocused();
  const istanbulDay = useIstanbulDay();
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [week, setWeek] = useState<Week | null>(null);
  const [days, setDays] = useState<Day[]>([]);
  const [selected, setSelected] = useState(today());
  const [birthDate, setBirthDate] = useState<Date | null>(null);
  const [birthTime, setBirthTime] = useState<Date | null>(null);
  const [city, setCity] = useState('');
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const [temporary, setTemporary] = useState(new Date());
  const [busy, setBusy] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(uuid.v4() as string);

  const loadWeeks = useCallback(async () => {
    const response = await api.get<Week[]>('/astrology-calendar/weeks');
    setWeeks(response.data);
    setWeek(current => response.data.find(item => item.id === current?.id) || response.data[0] || null);
    return response.data;
  }, []);

  useFocusEffect(useCallback(() => {
    let active = true;
    getProfile().then(profile => {
      if (!active) return;
      const date = normalizeIncomingBirthDate(profile.birthDate);
      const parsed = parseProfileDate(date);
      if (parsed) {
        setBirthDate(parsed);
        const parts = date.match(/T(\d{2}):(\d{2})/);
        if (parts) { setBirthTime(makeTodayTimeDate(Number(parts[1]), Number(parts[2]))); }
      }
      if (profile.birthCity) setCity(profile.birthCity);
    }).catch(() => {});
    loadWeeks().catch(() => { if (active) setError('Takvim bilgileri alınamadı.'); });
    return () => { active = false; };
  }, [loadWeeks]));

  const loadDays = useCallback(async () => {
    if (!week) return;
    const response = await api.get<Day[]>(`/astrology-calendar/weeks/${week.id}/days`);
    setDays(response.data);
  }, [week]);

  useEffect(() => {
    if (!week) return;
    setSelected(week.startDay <= today() && today() <= week.endDay ? today() : week.endDay);
    loadDays().catch(() => setError('Yorumlar alınamadı.'));
    const timer = setInterval(() => { void loadDays().catch(() => {}); }, 15000);
    return () => clearInterval(timer);
  }, [week?.id, loadDays, istanbulDay]);

  const active = weeks.find(item => item.startDay <= today() && item.endDay >= today());
  const day = days.find(item => item.day === selected);
  useEffect(() => {
    if (!isFocused || !week || day?.status !== 'ready') return;
    const markRead = () => {
      if (AppState.currentState === 'active') {
        void api
          .post(`/astrology-calendar/weeks/${week.id}/days/${selected}/read`)
          .then(() => {
            eventBus.emit('calendarUnreadRefresh', undefined);
          })
          .catch(() => {});
      }
    };
    markRead();
    const timer = setInterval(markRead, 30000);
    return () => clearInterval(timer);
  }, [isFocused, week?.id, selected, day?.status]);
  const dayList = week ? Array.from({ length: 7 }, (_, index) => {
    const d = new Date(week.startDay + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + index);
    return d.toISOString().slice(0, 10);
  }) : [];

  const buy = async () => {
    if (!birthDate || !birthTime || !city) { setError('Doğum tarihini, saatini ve ilini seçmelisin.'); return; }
    setBusy(true); setError('');
    try {
      const coords = resolveTurkeyCoords(city);
      const purchase = await api.post<{ status: string; weekId: string }>('/astrology-calendar/weeks', {
        requestId: requestId.current,
        birth: { date: formatCalendarDate(birthDate), time: `${pad(birthTime.getHours())}:${pad(birthTime.getMinutes())}:00`, latitude: coords.lat, longitude: coords.lon, zone: EUROPE_ISTANBUL },
      });
      try {
        const refreshed = await loadWeeks();
        const purchased = refreshed.find(item => item.id === purchase.data.weekId);
        if (!purchased) throw new Error('week_missing');
        setWeek(purchased);
        requestId.current = uuid.v4() as string;
      } catch {
        setError('Takvimin aktif. Haftanı görmek için ekranı yeniden açabilirsin.');
      }
    } catch (exception: any) {
      setError(exception?.response?.data?.message || 'İşlem tamamlanamadı. Tekrar dene.');
    } finally { setBusy(false); }
  };

  const retry = async () => {
    if (!week) return;
    try { await api.post(`/astrology-calendar/weeks/${week.id}/days/${selected}/retry`); await loadDays(); }
    catch { setError('Yorum yeniden başlatılamadı.'); }
  };

  return <Layout showHeader showFooter><ScrollView contentContainerStyle={styles.container}>
    <Text style={styles.header}>Kişisel Astroloji Takvimi</Text>
    <View style={styles.card}>
      {!active && <>
        <Text style={styles.title}>Gökyüzü sana ne anlatıyor?</Text>
        <Text style={styles.body}>Doğum haritana göre her gün yeni bir transit yorumu. Bir haftalık erişim 100 Ametist.</Text>
        <TouchableOpacity style={styles.field} onPress={() => { setTemporary(birthDate || new Date()); setPicker('date'); }}><Text>{birthDate ? dateLabel(formatCalendarDate(birthDate)) : 'Doğum tarihi seç'}</Text></TouchableOpacity>
        <TouchableOpacity style={styles.field} onPress={() => { setTemporary(toTodayTimeDate(birthTime || new Date())); setPicker('time'); }}><Text>{birthTime ? `${pad(birthTime.getHours())}:${pad(birthTime.getMinutes())}` : 'Doğum saati seç'}</Text></TouchableOpacity>
        <SelectPicker label="Doğum ili" selectedValue={city} onValueChange={value => setCity(String(value))} items={cityData.map(item => ({ label: item.il, value: item.il }))} />
        <TouchableOpacity style={styles.button} disabled={busy} onPress={buy}><Text style={styles.buttonText}>{busy ? 'İşleniyor…' : '7 Günlük Takvimi Başlat · 100 Ametist'}</Text></TouchableOpacity>
      </>}
      {!!active && <>
        <View style={styles.cardHeading}><View style={styles.iconTile}><Icon name="sun" size={24} color="#644381" /></View><Text style={styles.heading}>Aktif haftan</Text></View>
        <View style={styles.range}><Icon name="calendar" size={18} color="#644381" /><Text style={styles.rangeText}>{weekLabel(active)}</Text></View>
        <Text style={styles.caption}>Günlük yorumun hazır olduğunda buradan okuyabilirsin.</Text>
      </>}
    </View>
    {!!error && <Text style={styles.error}>{error}</Text>}
    {weeks.length > 0 && <View style={styles.card}>
      <View style={styles.cardHeading}><View style={styles.iconTile}><Icon name="book-open" size={22} color="#644381" /></View><Text style={styles.heading}>Haftalarım</Text></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>{weeks.map(item => <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityState={{selected: week?.id === item.id}} onPress={() => { if (week?.id !== item.id) { setDays([]); setWeek(item); } }} style={[styles.chip, week?.id === item.id && styles.chipActive]}><Text style={week?.id === item.id ? styles.white : styles.purple}>{weekLabel(item)}</Text></TouchableOpacity>)}</ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.row}>{dayList.map(item => <TouchableOpacity key={item} accessibilityRole="button" accessibilityState={{selected: selected === item, disabled: item > today()}} disabled={item > today()} onPress={() => setSelected(item)} style={[styles.dayChip, styles.chip, selected === item && styles.chipActive, item > today() && styles.disabled]}>
        <Text style={selected === item ? styles.white : styles.purple}>{weekdays[new Date(item + 'T12:00:00Z').getUTCDay()]}</Text>
        <Text style={selected === item ? styles.white : styles.purple}>{dateLabel(item)}</Text></TouchableOpacity>)}</ScrollView>
      <Text style={styles.title}>{dateLabel(selected)}</Text>
      {day?.status === 'ready' ? <><Text style={styles.subtitle}>{day.title}</Text><Text style={styles.body}>{day.message}</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.shareButton} onPress={() => setShowShare(true)}>
          <Icon name="share-2" size={17} color="#5f3d9f" /><Text style={styles.shareText}>Yorumu Paylaş</Text>
        </TouchableOpacity></> : day?.status === 'failed' ? <><Text style={styles.body}>Yorum hazırlanamadı, tekrar deneyebilirsin.</Text><TouchableOpacity style={styles.button} onPress={retry}><Text style={styles.buttonText}>Tekrar Dene</Text></TouchableOpacity></> : <><ActivityIndicator color="#5f3d9f"/><Text style={styles.body}>Yorumun hazırlanıyor…</Text></>}
    </View>}
    <Modal visible={picker !== null} transparent animationType="fade" onRequestClose={() => setPicker(null)}><View style={styles.overlay}><View style={styles.pickerCard}><DatePicker date={temporary} mode={picker || 'date'} locale="tr" is24hourSource={picker === 'time' ? 'locale' : undefined} theme="light" maximumDate={picker === 'date' ? new Date() : undefined} onDateChange={setTemporary} /><TouchableOpacity style={styles.button} onPress={() => { if (picker === 'date') setBirthDate(temporary); else setBirthTime(toTodayTimeDate(temporary)); setPicker(null); }}><Text style={styles.buttonText}>Tamam</Text></TouchableOpacity><TouchableOpacity onPress={() => setPicker(null)}><Text style={styles.cancel}>Vazgeç</Text></TouchableOpacity></View></View></Modal>
    <SharePopup visible={showShare} onClose={() => setShowShare(false)} title={`Astroloji Takvimi · ${dateLabel(selected)}`} text={[day?.title, day?.message].filter(Boolean).join('\n\n')} />
  </ScrollView></Layout>;
}

const styles = StyleSheet.create({
  shareButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#f2eaf8', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  shareText: { color: '#5f3d9f', fontWeight: '700' },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  iconTile: { backgroundColor: '#f2eaf8', borderRadius: 14, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, color: '#52336c', fontSize: 20, fontWeight: '700' },
  range: { backgroundColor: '#faf5ef', borderRadius: 10, padding: 12, flexDirection: 'row', gap: 9, alignItems: 'center', marginBottom: 10 },
  rangeText: { color: '#51365f', fontSize: 16, fontWeight: '700', flexShrink: 1 },
  caption: { color: '#594d60', lineHeight: 21 },
  dayChip: { alignItems: 'center', gap: 4 },
  container: { padding: 16, paddingBottom: 32 }, header: { backgroundColor: '#FAEFE6', color: '#e7a96a', textAlign: 'center', fontSize: 18, fontWeight: 'bold', padding: 10, borderRadius: 8, marginBottom: 12, elevation: 1 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#eadcf3' },
  title: { color: '#5f3d9f', fontSize: 17, fontWeight: '800', marginBottom: 10 }, subtitle: { color: '#5f3d9f', fontWeight: '700', marginBottom: 8 },
  body: { color: '#41334d', fontSize: 14, lineHeight: 22, marginBottom: 12 }, field: { backgroundColor: '#f7f3fc', borderRadius: 9, padding: 13, marginBottom: 10 },
  button: { backgroundColor: '#5f3d9f', borderRadius: 10, padding: 13, alignItems: 'center', marginTop: 8 }, buttonText: { color: '#fff', fontWeight: '700' },
  row: { marginTop: 8, marginBottom: 16 }, chip: { backgroundColor: '#f7f3fc', borderRadius: 9, padding: 10, marginRight: 6 }, chipActive: { backgroundColor: '#5f3d9f' },
  white: { color: '#fff' }, purple: { color: '#5f3d9f' }, disabled: { opacity: 0.4 }, error: { color: '#a32835', marginBottom: 12 },
  overlay: { flex: 1, backgroundColor: '#0008', justifyContent: 'center', alignItems: 'center' }, pickerCard: { width: '90%', backgroundColor: '#fff', borderRadius: 16, padding: 16, alignItems: 'center' }, cancel: { color: '#5f3d9f', padding: 12 },
});
