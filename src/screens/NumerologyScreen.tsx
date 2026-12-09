import React, { useState } from 'react';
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
} from 'react-native';
import { RouteProp, useRoute } from '@react-navigation/native';
import DatePicker from 'react-native-date-picker';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import SweetAlert from '../components/SweetAlert';
import fortuneService from '../services/fortuneService';
import { RootStackParamList } from '../types/navigation';

type NumerologyRouteProp = RouteProp<RootStackParamList, 'Numerology'>;

export default function NumerologyScreen() {
  const route = useRoute<NumerologyRouteProp>();
  const { advisorId, advisorPrice } = route.params;

  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState(new Date(1996, 4, 15));
  const [dateOpen, setDateOpen] = useState(false);
  const [focus, setFocus] = useState('');
  const [loading, setLoading] = useState(false);
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');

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
            <View style={styles.card}>
              <Text style={styles.title}>Numeroloji & İsim Analizi</Text>
              <Text style={styles.subtitle}>
                Adın ve doğum tarihinle Yaşam Yolu Sayın, Kader Sayın ve bu dönemin sayı enerjisi analiz edilir ({advisorPrice} Ametist).
              </Text>

              <Text style={styles.label}>Ad Soyad</Text>
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                placeholder="Örn. Zeynep Yılmaz"
                placeholderTextColor="rgba(255,255,255,0.45)"
                style={styles.input}
              />

              <Text style={styles.label}>Doğum Tarihi</Text>
              <TouchableOpacity style={styles.dateBtn} onPress={() => setDateOpen(true)}>
                <Text style={styles.dateBtnText}>{birthDate.toLocaleDateString('tr-TR')}</Text>
              </TouchableOpacity>

              <Text style={styles.label}>Odak / Niyet (İsteğe bağlı)</Text>
              <TextInput
                value={focus}
                onChangeText={setFocus}
                placeholder="Kariyer, aşk veya genel yaşam yolu..."
                placeholderTextColor="rgba(255,255,255,0.45)"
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

      <DatePicker
        modal
        open={dateOpen}
        date={birthDate}
        mode="date"
        locale="tr"
        maximumDate={new Date()}
        minimumDate={new Date(1920, 0, 1)}
        onConfirm={d => {
          setDateOpen(false);
          setBirthDate(d);
        }}
        onCancel={() => setDateOpen(false)}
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
  title: { fontSize: 20, fontWeight: '700', color: '#ebd38a', textAlign: 'center', marginBottom: 8 },
  subtitle: { fontSize: 13, color: '#e6d8f5', textAlign: 'center', lineHeight: 19, marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '600', color: '#ebd38a', marginBottom: 6, marginTop: 10 },
  input: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#fff',
    borderWidth: 1,
    borderColor: 'rgba(235, 211, 138, 0.25)',
  },
  dateBtn: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(235, 211, 138, 0.25)',
  },
  dateBtnText: { color: '#fff', fontSize: 15 },
  submitBtn: {
    marginTop: 20,
    backgroundColor: '#e7a96a',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: { color: '#2b1042', fontWeight: '700', fontSize: 15 },
});
