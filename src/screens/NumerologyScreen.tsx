import React, { useEffect, useRef, useState } from 'react';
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
import { formatCalendarDate, parseProfileDate } from '../utils/zodiacFromDate';
import { displayCalendarDay, profileCalendarDay, normalizeIncomingBirthDate } from '../utils/profileBirthDate';
import { RootStackParamList } from '../types/navigation';

const PURPLE = '#5f3d9f';
const YELLOW = '#e7a96a';

type NumerologyRouteProp = RouteProp<RootStackParamList, 'Numerology'>;

export default function NumerologyScreen() {
  const route = useRoute<NumerologyRouteProp>();
  const { advisorId, advisorPrice } = route.params;

  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [tempDate, setTempDate] = useState(new Date());
  const [formOpen, setFormOpen] = useState(false);
  const nameEdited = useRef(false);
  const dateEdited = useRef(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [focus, setFocus] = useState('');
  const [loading, setLoading] = useState(false);
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');

  useEffect(() => {
    let active = true;
    getProfile().then(profile => {
      if (!active) return;
      const day = profileCalendarDay(normalizeIncomingBirthDate(profile?.birthDate));
      const parsed = parseProfileDate(day);
      if (parsed && !dateEdited.current) {
        setBirthDate(day);
        setTempDate(parsed);
      }

      if (active && profile?.fullName && !nameEdited.current) setFullName(profile.fullName);
    }).catch(() => {});
    return () => { active = false; };
  }, []);


  const handleSubmit = async () => {
    if (fullName.trim().length < 3) {
      setAlertMessage('Lütfen adınızı ve soyadınızı yazınız.');
      setAlertVisible(true);
      return;
    }
    if (!birthDate) {
      setAlertMessage('Lütfen doğum tarihini seç.');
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
        expectedAmount: Number(advisorPrice),
      });
      setFocus('');
      setAlertMessage('İsteğin alındı. Numeroloji yorumun en erken 5 dakika sonra hazır olacak.');
    } catch (err: any) {
      setAlertMessage(err?.message || 'Analiz gönderilemedi.');
    } finally {
      setLoading(false);
      setAlertVisible(true);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Layout showHeader showFooter>
          <ScrollView contentContainerStyle={formOpen ? styles.formContainer : styles.container} keyboardShouldPersistTaps="handled">
            {!formOpen ? (
              <View style={styles.infoPanel}>
                <Text style={styles.title}>Numeroloji & İsim Analizi</Text>
                <View style={styles.titleLine} />
                <View style={styles.descriptionBox}>
                  <View style={styles.descriptionRow}><Text style={styles.icon}>🔢</Text><Text style={styles.descText}>Adın ve doğum tarihin üzerinden sayıların sembolik anlamlarını keşfet.</Text></View>
                  <View style={styles.descriptionRow}><Text style={styles.icon}>✨</Text><Text style={styles.descText}>İlişkiler, kariyer veya yaşam yolunda merak ettiğin konuya odaklan.</Text></View>
                  <View style={styles.descriptionRow}><Text style={styles.icon}>📩</Text><Text style={styles.descText}>Yorumun en erken 5 dakika sonra fal geçmişinde açılır.</Text></View>
                </View>
                <Image source={require('../assets/images/numerology.jpg')} style={styles.heroIcon} resizeMode="contain" />
                <TouchableOpacity style={styles.calculateBtn} onPress={() => setFormOpen(true)}>
                  <Text style={styles.submitText}>Hesapla</Text>
                </TouchableOpacity>
              </View>
            ) : (
            <View style={styles.card}>
              <Text style={styles.label}>Ad Soyad</Text>
              <TextInput
                value={fullName}
                onChangeText={text => { nameEdited.current = true; setFullName(text); }}
                placeholder="Örn. Zeynep Yılmaz"
                placeholderTextColor="#8b7aa8"
                style={styles.input}
              />

              <Text style={styles.label}>Doğum Tarihi</Text>
              <TouchableOpacity style={styles.dateBtn} onPress={() => { setTempDate(parseProfileDate(birthDate) || new Date()); setDateOpen(true); }}>
                <Text style={styles.dateBtnText}>{birthDate ? displayCalendarDay(birthDate) : 'Tarih seçiniz'}</Text>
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

              <View style={styles.formFooter}>
                <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit}>
                  <Text style={styles.submitText} adjustsFontSizeToFit numberOfLines={1}>Analizi Başlat ({advisorPrice} Ametist)</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => { Keyboard.dismiss(); setFormOpen(false); }}>
                  <Text style={styles.submitText}>Vazgeç</Text>
                </TouchableOpacity>
              </View>
            </View>
            )}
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
              <TouchableOpacity style={styles.pickerConfirm} onPress={() => { dateEdited.current = true; setBirthDate(formatCalendarDate(tempDate)); setDateOpen(false); }}>
                <Text style={styles.pickerBtnText}>Tamam</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Loader visible={loading} />
      <SweetAlert visible={alertVisible} message={alertMessage} onClose={() => setAlertVisible(false)} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1 },
  formContainer: { padding: 16, paddingBottom: 32, flexGrow: 1 },
  infoPanel: { flex: 1, backgroundColor: '#FAEFE6', borderRadius: 6, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 16, marginHorizontal: 20, marginTop: 10, marginBottom: 10 },
  title: { fontSize: 22, fontWeight: '600', color: PURPLE, textAlign: 'center', paddingVertical: 10 },
  titleLine: { height: 3, backgroundColor: YELLOW, borderRadius: 2, marginTop: 6, marginBottom: 10 },
  descriptionBox: { marginBottom: 10, paddingHorizontal: 10 },
  descriptionRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 6 },
  icon: { width: 24, fontSize: 18, marginRight: 8, lineHeight: 20 },
  descText: { flex: 1, fontSize: 14, color: PURPLE, lineHeight: 20 },
  heroIcon: { width: '100%', height: 160, borderRadius: 10, marginTop: 10, marginBottom: 20 },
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
  calculateBtn: { backgroundColor: YELLOW, paddingVertical: 12, borderRadius: 10, marginTop: 6, width: '100%', alignItems: 'center' },
  formFooter: { flexDirection: 'row', alignItems: 'stretch', gap: 10, marginTop: 20 },
  submitBtn: { flex: 1.7, minWidth: 0, backgroundColor: PURPLE, borderRadius: 14, paddingHorizontal: 8, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  cancelBtn: { flex: 1, minWidth: 0, backgroundColor: YELLOW, borderRadius: 14, paddingHorizontal: 8, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  submitText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14, textAlign: 'center' },
  pickerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center' },
  pickerBox: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, width: '88%', alignItems: 'center' },
  pickerTitle: { fontSize: 16, fontWeight: '700', color: PURPLE, marginBottom: 8 },
  pickerBtnRow: { flexDirection: 'row', gap: 12, marginTop: 12 },
  pickerCancel: { backgroundColor: PURPLE, paddingHorizontal: 22, paddingVertical: 10, borderRadius: 10 },
  pickerConfirm: { backgroundColor: YELLOW, paddingHorizontal: 22, paddingVertical: 10, borderRadius: 10 },
  pickerBtnText: { color: '#FFFFFF', fontWeight: '700' },
});
