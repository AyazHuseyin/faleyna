import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Modal } from 'react-native';
import DatePicker from 'react-native-date-picker';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import SweetAlert from '../components/SweetAlert';
import SelectPicker from '../components/SelectPicker';
import StoryCardModal from '../components/StoryCardModal';
import cityData from '../utils/cityData.json';
import fortuneService from '../services/fortuneService';
import { getProfile } from '../services/userService';
import { formatCalendarDate, parseProfileDate } from '../utils/zodiacFromDate';
import { displayCalendarDay, formatLocalHM, makeTodayTimeDate, normalizeIncomingBirthDate, profileCalendarDay, toTodayTimeDate } from '../utils/profileBirthDate';
import { RootStackParamList } from '../types/navigation';

const PURPLE = '#5f3d9f';
const YELLOW = '#e7a96a';

export default function RisingCalcScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [birthDate, setBirthDate] = useState('1996-05-15');
  const [birthTime, setBirthTime] = useState(() => makeTodayTimeDate(12, 0));
  const [hasProfileBirthDate, setHasProfileBirthDate] = useState(false);
  const [isTimeKnown, setIsTimeKnown] = useState(true);
  const [selectedCity, setSelectedCity] = useState('İstanbul');
  const [dateOpen, setDateOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [tempDate, setTempDate] = useState(new Date(1996, 4, 15));
  const [tempTime, setTempTime] = useState(birthTime);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    sunSign: string;
    sunDegree: number;
    moonSign: string;
    moonDegree: number;
    risingSign: string | null;
    risingDegree: number | null;
  } | null>(null);
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [showStory, setShowStory] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    getProfile()
      .then(p => {
        if (!active) return;
        const profileBirthDate = normalizeIncomingBirthDate(p?.birthDate);
        const parsed = parseProfileDate(profileBirthDate);
        if (parsed) {
          setBirthDate(profileCalendarDay(profileBirthDate));
          setTempDate(parsed);
          setHasProfileBirthDate(true);
        }
        const time = profileBirthDate.match(/T(\d{2}):(\d{2})/);
        if (time) {
          setBirthTime(makeTodayTimeDate(Number(time[1]), Number(time[2])));
        }
        if (p?.birthCity && cityData.some(city => city.il === p.birthCity)) {
          setSelectedCity(p.birthCity);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []));

  const cityList = cityData.map(c => ({ label: c.il, value: c.il }));

  const handleCalculate = async () => {
    if (!selectedCity) {
      setAlertMessage('Lütfen doğum şehrinizi seçiniz.');
      setAlertVisible(true);
      return;
    }
    setLoading(true);
    try {
      const res = await fortuneService.calculateRisingSign({
        birthDate,
        birthTime,
        isTimeKnown,
        city: selectedCity,
      });
      setResult(res);
    } catch (err: any) {
      setAlertMessage(err?.message || 'Hesaplama yapılamadı.');
      setAlertVisible(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Layout showHeader showFooter>
        <ScrollView contentContainerStyle={styles.container}>
          <View style={styles.titleBox}>
            <Text style={styles.title}>Ücretsiz Yükselen & Ay Burcu</Text>

            <Text style={styles.subtitle}>
              Doğum bilgilerini girerek Güneş, Ay ve Yükselen burcunu anında öğren.
            </Text>
          </View>

          <View style={styles.card}>
            {!hasProfileBirthDate && (
              <TouchableOpacity style={styles.infoNote} onPress={() => navigation.navigate('Profile')}>
                <Text style={styles.infoNoteText}>
                  💡 Doğum tarihini profiline kaydedersen bir sonraki girişinde otomatik doldurulur.
                </Text>
              </TouchableOpacity>
            )}

            <Text style={styles.label}>Doğum Tarihi</Text>
            <TouchableOpacity style={styles.btnInput} onPress={() => { setTempDate(parseProfileDate(birthDate) || new Date()); setDateOpen(true); }}>
              <Text style={styles.btnInputText}>{displayCalendarDay(birthDate)}</Text>
            </TouchableOpacity>

            <View style={styles.rowBetween}>
              <Text style={styles.label}>Doğum Saatini Biliyorum</Text>
              <TouchableOpacity
                style={[styles.toggleBtn, isTimeKnown && styles.toggleBtnActive]}
                onPress={() => setIsTimeKnown(!isTimeKnown)}
              >
                <Text style={[styles.toggleText, isTimeKnown && { color: '#fff' }]}>
                  {isTimeKnown ? 'Evet' : 'Bilmiyorum'}
                </Text>
              </TouchableOpacity>
            </View>

            {isTimeKnown && (
              <TouchableOpacity style={styles.btnInput} onPress={() => { setTempTime(toTodayTimeDate(birthTime)); setTimeOpen(true); }}>
                <Text style={styles.btnInputText}>{formatLocalHM(birthTime)}</Text>
              </TouchableOpacity>
            )}

            <Text style={styles.label}>Doğum Şehri</Text>
            <SelectPicker
              selectedValue={selectedCity}
              onValueChange={v => setSelectedCity(String(v))}
              items={cityList}
            />

            <TouchableOpacity style={styles.calcBtn} onPress={handleCalculate}>
              <Text style={styles.calcBtnText}>Ücretsiz Hesapla</Text>
            </TouchableOpacity>

            {result && (
              <View style={styles.resultBox}>
                <Text style={styles.resItem}>☀️ Güneş Burcun: {result.sunSign} ({result.sunDegree}°)</Text>
                <Text style={styles.resItem}>🌙 Ay Burcun: {result.moonSign} ({result.moonDegree}°)</Text>
                <Text style={styles.resItem}>
                  ⬆️ Yükselen Burcun: {result.risingSign ? `${result.risingSign} (${result.risingDegree}°)` : 'Saat bilinmediği için hesaplanmadı'}
                </Text>

                <TouchableOpacity
                  style={styles.storyBtn}
                  onPress={() => setShowStory(true)}
                >
                  <Text style={styles.storyBtnText}>Büyük Üçlü Story Kartı Paylaş (9:16)</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.ctaBtn}
                  onPress={() => navigation.navigate('Commentator', { fortuneName: 'Yıldız Haritası' })}
                >
                  <Text style={styles.ctaText}>Detaylı Doğum Haritanı Aç (450 Ametist)</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      </Layout>

      <Modal visible={dateOpen} transparent animationType="fade" onRequestClose={() => setDateOpen(false)}>
        <View style={styles.pickerBackdrop}>
          <View style={styles.pickerBox}>
            <Text style={styles.pickerTitle}>Doğum Tarihi Seç</Text>
            <DatePicker
              date={tempDate}
              mode="date"
              locale="tr"
              maximumDate={new Date()}
              minimumDate={new Date(1920, 0, 1)}
              onDateChange={setTempDate}
              theme="light"
            />
            <View style={styles.pickerBtnRow}>
              <TouchableOpacity style={styles.pickerCancel} onPress={() => setDateOpen(false)}>
                <Text style={styles.pickerBtnText}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.pickerConfirm} onPress={() => { setBirthDate(formatCalendarDate(tempDate)); setDateOpen(false); }}>
                <Text style={styles.pickerBtnText}>Tamam</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={timeOpen} transparent animationType="fade" onRequestClose={() => setTimeOpen(false)}>
        <View style={styles.pickerBackdrop}>
          <View style={styles.pickerBox}>
            <Text style={styles.pickerTitle}>Doğum Saati Seç</Text>
            <DatePicker
              date={tempTime}
              mode="time"
              locale="tr"
              is24hourSource="locale"
              onDateChange={setTempTime}
              theme="light"
            />
            <View style={styles.pickerBtnRow}>
              <TouchableOpacity style={styles.pickerCancel} onPress={() => setTimeOpen(false)}>
                <Text style={styles.pickerBtnText}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.pickerConfirm} onPress={() => { setBirthTime(toTodayTimeDate(tempTime)); setTimeOpen(false); }}>
                <Text style={styles.pickerBtnText}>Tamam</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Loader visible={loading} />
      <SweetAlert visible={alertVisible} message={alertMessage} onClose={() => setAlertVisible(false)} />
      <StoryCardModal
        visible={showStory}
        onClose={() => setShowStory(false)}
        data={
          result
            ? {
                variant: 'bigthree',
                sunSign: result.sunSign,
                sunDegree: result.sunDegree,
                moonSign: result.moonSign,
                moonDegree: result.moonDegree,
                risingSign: result.risingSign,
                risingDegree: result.risingDegree,
              }
            : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  titleBox: { marginBottom: 12 },
  title: { fontSize: 18, fontWeight: 'bold', color: '#e7a96a', marginBottom: 12, backgroundColor: '#FAEFE6', padding: 10, textAlign: 'center', borderRadius: 8, elevation: 1 },
  subtitle: { fontSize: 13, color: '#4c3b66', textAlign: 'center' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E7DBFA',
    elevation: 2,
  },
  infoNote: {
    backgroundColor: '#F5EEFF',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#D8C8F2',
  },
  infoNoteText: { color: PURPLE, fontSize: 12, lineHeight: 17, textAlign: 'center', fontWeight: '600' },
  label: { fontSize: 13, fontWeight: '700', color: PURPLE, marginBottom: 6, marginTop: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, marginBottom: 6 },
  btnInput: {
    backgroundColor: '#F7F3FC',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#D8C8F2',
  },
  btnInputText: { color: '#2b1042', fontSize: 15, fontWeight: '600' },
  toggleBtn: { backgroundColor: '#EFE7FA', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10 },
  toggleBtnActive: { backgroundColor: PURPLE },
  toggleText: { color: PURPLE, fontSize: 12, fontWeight: '700' },
  calcBtn: { marginTop: 18, backgroundColor: PURPLE, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  calcBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  resultBox: {
    marginTop: 18,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#FAF6FF',
    borderWidth: 1,
    borderColor: '#D8C8F2',
  },
  resItem: { color: PURPLE, fontSize: 14, fontWeight: '700', marginBottom: 8 },
  storyBtn: {
    marginTop: 8,
    backgroundColor: PURPLE,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  storyBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  ctaBtn: { marginTop: 10, backgroundColor: YELLOW, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  pickerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center' },
  pickerBox: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, width: '88%', alignItems: 'center' },
  pickerTitle: { fontSize: 16, fontWeight: '700', color: PURPLE, marginBottom: 8 },
  pickerBtnRow: { flexDirection: 'row', gap: 12, marginTop: 12 },
  pickerCancel: { backgroundColor: YELLOW, paddingHorizontal: 22, paddingVertical: 10, borderRadius: 10 },
  pickerConfirm: { backgroundColor: PURPLE, paddingHorizontal: 22, paddingVertical: 10, borderRadius: 10 },
  pickerBtnText: { color: '#FFFFFF', fontWeight: '700' },
});
