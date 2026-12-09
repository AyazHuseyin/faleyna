import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  Modal,
  Image,
} from 'react-native';
import { RouteProp, useRoute } from '@react-navigation/native';
import DatePicker from 'react-native-date-picker';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import SweetAlert from '../components/SweetAlert';
import fortuneService from '../services/fortuneService';
import { getProfile } from '../services/userService';
import { parseProfileDate } from '../utils/zodiacFromDate';
import { RootStackParamList } from '../types/navigation';

const PURPLE = '#5f3d9f';
const YELLOW = '#e7a96a';

type NumerologyRouteProp = RouteProp<RootStackParamList, 'Numerology'>;

export default function NumerologyScreen() {
  const route = useRoute<NumerologyRouteProp>();
  const { advisorId, advisorPrice } = route.params;

  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState(new Date(1996, 4, 15));
  const [tempDate, setTempDate] = useState(birthDate);
  const [dateOpen, setDateOpen] = useState(false);
  const [focus, setFocus] = useState('');
  const [loading, setLoading] = useState(false);
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');

  useEffect(() => {
    getProfile()
      .then(p => {
        if (p?.fullName && !fullName) setFullName(p.fullName);
        const parsed = parseProfileDate(p?.birthDate);
        if (parsed) {
          setBirthDate(parsed);
          setTempDate(parsed);
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async () => {
    if (fullName.trim().length < 3) {
      setAlertMessage('Lütfen adınızı ve soyadınızı yazınız.');
      setAlertVisible(true);
      return;
    }
    Keyboard.dismiss();
    setLoading(true);
    try {
      await fortuneService.sendNumerologyFortune({
        advisorId,
        fullName,
        birthDate,
        focus,
      });
      setFocus('');
      setAlertMessage('İsteğiniz alındı. Numeroloji analiziniz kısa sürede hazır olacak.');
    } catch (err: any) {
      setAlertMessage(err?.message || 'Analiz gönderilemedi.');
    } finally {
      setLoading(false);
      setAlertVisible(true);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Layout showHeader showFooter>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
            {/* Üst Bilgilendirme Kutusu (StarMap düzeni) */}
            <View style={styles.titleBox}>
              <Text style={styles.title}>Numeroloji & İsim Analizi</Text>
              <View style={styles.titleLine} />
              <View style={styles.descriptionBox}>
                <Text style={styles.descText}>🔢 Adın ve doğum tarihinle Yaşam Yolu ve Kader Sayın hesaplanır.</Text>
                <Text style={styles.descText}>✨ Kariyer, ilişki eğilimleri ve bu dönemin sayı enerjisi analiz edilir.</Text>
                <Text style={styles.descText}>📩 Sonuç kısa süre içinde fal geçmişine düşer.</Text>
              </View>
              <Image source={require('../assets/images/numerology.jpg')} style={styles.heroIcon} />
            </View>

            <View style={styles.card}>
              <Text style={styles.label}>Ad Soyad</Text>
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                placeholder="Örn. Zeynep Yılmaz"
                placeholderTextColor="#8b7aa8"
                style={styles.input}
              />

              <Text style={styles.label}>Doğum Tarihi</Text>
              <TouchableOpacity style={styles.dateBtn} onPress={() => { setTempDate(birthDate); setDateOpen(true); }}>
                <Text style={styles.dateBtnText}>{birthDate.toLocaleDateString('tr-TR')}</Text>
              </TouchableOpacity>

              <Text style={styles.label}>Odak / Niyet (İsteğe bağlı)</Text>
              <TextInput
                value={focus}
                onChangeText={setFocus}
                placeholder="Kariyer, aşk veya genel yaşam yolu..."
                placeholderTextColor="#8b7aa8"
                style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                multiline
              />

              <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit}>
                <Text style={styles.submitText}>Analizi Başlat ({advisorPrice} Ametist)</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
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
              <TouchableOpacity style={styles.pickerConfirm} onPress={() => { setBirthDate(tempDate); setDateOpen(false); }}>
                <Text style={styles.pickerBtnText}>Tamam</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Loader visible={loading} />
      <SweetAlert visible={alertVisible} message={alertMessage} onClose={() => setAlertVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  titleBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E7DBFA',
    alignItems: 'center',
    elevation: 2,
  },
  title: { fontSize: 20, fontWeight: '700', color: PURPLE, textAlign: 'center' },
  titleLine: { width: 60, height: 3, backgroundColor: YELLOW, borderRadius: 2, marginVertical: 8 },
  descriptionBox: { width: '100%', gap: 6, marginBottom: 10 },
  descText: { fontSize: 13, color: '#3b2c52', lineHeight: 18 },
  heroIcon: { width: 64, height: 64, borderRadius: 14 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E7DBFA',
    elevation: 2,
  },
  label: { fontSize: 13, fontWeight: '700', color: PURPLE, marginBottom: 6, marginTop: 10 },
  input: {
    backgroundColor: '#F7F3FC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#2b1042',
    borderWidth: 1,
    borderColor: '#D8C8F2',
  },
  dateBtn: {
    backgroundColor: '#F7F3FC',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#D8C8F2',
  },
  dateBtnText: { color: '#2b1042', fontSize: 15, fontWeight: '600' },
  submitBtn: {
    marginTop: 20,
    backgroundColor: PURPLE,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  pickerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center' },
  pickerBox: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, width: '88%', alignItems: 'center' },
  pickerTitle: { fontSize: 16, fontWeight: '700', color: PURPLE, marginBottom: 8 },
  pickerBtnRow: { flexDirection: 'row', gap: 12, marginTop: 12 },
  pickerCancel: { backgroundColor: YELLOW, paddingHorizontal: 22, paddingVertical: 10, borderRadius: 10 },
  pickerConfirm: { backgroundColor: PURPLE, paddingHorizontal: 22, paddingVertical: 10, borderRadius: 10 },
  pickerBtnText: { color: '#FFFFFF', fontWeight: '700' },
});
