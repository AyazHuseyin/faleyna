import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import DatePicker from 'react-native-date-picker';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import SweetAlert from '../components/SweetAlert';
import SelectPicker from '../components/SelectPicker';
import cityData from '../utils/cityData.json';
import fortuneService from '../services/fortuneService';
import { RootStackParamList } from '../types/navigation';

export default function RisingCalcScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [birthDate, setBirthDate] = useState(new Date(1996, 4, 15));
  const [birthTime, setBirthTime] = useState(new Date(1996, 4, 15, 12, 0));
  const [isTimeKnown, setIsTimeKnown] = useState(true);
  const [selectedCity, setSelectedCity] = useState('İstanbul');
  const [dateOpen, setDateOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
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
          <View style={styles.card}>
            <Text style={styles.title}>Ücretsiz Yükselen & Ay Burcu</Text>
            <Text style={styles.subtitle}>
              Doğum bilgilerini girerek Güneş, Ay ve Yükselen burcunu anında öğren.
            </Text>

            <Text style={styles.label}>Doğum Tarihi</Text>
            <TouchableOpacity style={styles.btnInput} onPress={() => setDateOpen(true)}>
              <Text style={styles.btnInputText}>{birthDate.toLocaleDateString('tr-TR')}</Text>
            </TouchableOpacity>

            <View style={styles.rowBetween}>
              <Text style={styles.label}>Doğum Saatini Biliyorum</Text>
              <TouchableOpacity
                style={[styles.toggleBtn, isTimeKnown && styles.toggleBtnActive]}
                onPress={() => setIsTimeKnown(!isTimeKnown)}
              >
                <Text style={styles.toggleText}>{isTimeKnown ? 'Evet' : 'Bilmiyorum'}</Text>
              </TouchableOpacity>
            </View>

            {isTimeKnown && (
              <TouchableOpacity style={styles.btnInput} onPress={() => setTimeOpen(true)}>
                <Text style={styles.btnInputText}>{birthTime.toTimeString().slice(0, 5)}</Text>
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

      <DatePicker
        modal
        open={dateOpen}
        date={birthDate}
        mode="date"
        locale="tr"
        maximumDate={new Date()}
        minimumDate={new Date(1920, 0, 1)}
        onConfirm={d => { setDateOpen(false); setBirthDate(d); }}
        onCancel={() => setDateOpen(false)}
      />
      <DatePicker
        modal
        open={timeOpen}
        date={birthTime}
        mode="time"
        locale="tr"
        is24hourSource="locale"
        onConfirm={d => { setTimeOpen(false); setBirthTime(d); }}
        onCancel={() => setTimeOpen(false)}
      />

      <Loader visible={loading} />
      <SweetAlert visible={alertVisible} message={alertMessage} onClose={() => setAlertVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  card: {
    backgroundColor: 'rgba(49, 11, 76, 0.88)',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(235, 211, 138, 0.35)',
  },
  title: { fontSize: 20, fontWeight: '700', color: '#ebd38a', textAlign: 'center', marginBottom: 6 },
  subtitle: { fontSize: 13, color: '#e6d8f5', textAlign: 'center', marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '600', color: '#ebd38a', marginBottom: 6, marginTop: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, marginBottom: 6 },
  btnInput: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(235,211,138,0.25)',
  },
  btnInputText: { color: '#fff', fontSize: 15 },
  toggleBtn: { backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10 },
  toggleBtnActive: { backgroundColor: '#5f3d9f', borderWidth: 1, borderColor: '#ebd38a' },
  toggleText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  calcBtn: { marginTop: 18, backgroundColor: '#ebd38a', borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  calcBtnText: { color: '#2b1042', fontWeight: '700', fontSize: 15 },
  resultBox: {
    marginTop: 18,
    padding: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(235,211,138,0.3)',
  },
  resItem: { color: '#fff', fontSize: 14, fontWeight: '600', marginBottom: 8 },
  ctaBtn: { marginTop: 10, backgroundColor: '#e7a96a', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  ctaText: { color: '#2b1042', fontWeight: '700', fontSize: 13 },
});
