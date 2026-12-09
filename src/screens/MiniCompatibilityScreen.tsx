import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import SelectPicker from '../components/SelectPicker';
import fortuneService from '../services/fortuneService';
import { RootStackParamList } from '../types/navigation';

const SIGNS = [
  { label: 'Koç', value: 'koc' },
  { label: 'Boğa', value: 'boga' },
  { label: 'İkizler', value: 'ikizler' },
  { label: 'Yengeç', value: 'yengec' },
  { label: 'Aslan', value: 'aslan' },
  { label: 'Başak', value: 'basak' },
  { label: 'Terazi', value: 'terazi' },
  { label: 'Akrep', value: 'akrep' },
  { label: 'Yay', value: 'yay' },
  { label: 'Oğlak', value: 'oglak' },
  { label: 'Kova', value: 'kova' },
  { label: 'Balık', value: 'balik' },
];

export default function MiniCompatibilityScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [signA, setSignA] = useState('koc');
  const [signB, setSignB] = useState('terazi');
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<{ score: number; summary: string } | null>(null);

  const handleCheck = async () => {
    setLoading(true);
    try {
      const data = await fortuneService.getMiniCompatibility(signA, signB);
      setRes(data);
    } catch {} finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Layout showHeader showFooter>
        <ScrollView contentContainerStyle={styles.container}>
          <View style={styles.card}>
            <Text style={styles.title}>Günlük Mini Burç Uyumu</Text>
            <Text style={styles.subtitle}>
              İki burcu seçerek bugünkü ücretsiz uyum skorunu ve enerjinizi gör.
            </Text>

            <Text style={styles.label}>Senin Burcun</Text>
            <SelectPicker selectedValue={signA} onValueChange={v => setSignA(String(v))} items={SIGNS} />

            <Text style={styles.label}>Karşı Tarafın Burcu</Text>
            <SelectPicker selectedValue={signB} onValueChange={v => setSignB(String(v))} items={SIGNS} />

            <TouchableOpacity style={styles.btn} onPress={handleCheck}>
              <Text style={styles.btnText}>Günlük Uyumu Gör (Ücretsiz)</Text>
            </TouchableOpacity>

            {res && (
              <View style={styles.resultBox}>
                <Text style={styles.score}>%{res.score} Günlük Uyum</Text>
                <Text style={styles.summary}>{res.summary}</Text>

                <TouchableOpacity
                  style={styles.ctaBtn}
                  onPress={() => navigation.navigate('Commentator', { fortuneName: 'Aşk Uyumu' })}
                >
                  <Text style={styles.ctaText}>Detaylı Aşk Uyumu Analizi Aç (200 Ametist)</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      </Layout>
      <Loader visible={loading} />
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
  btn: { marginTop: 18, backgroundColor: '#ebd38a', borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  btnText: { color: '#2b1042', fontWeight: '700', fontSize: 15 },
  resultBox: {
    marginTop: 18,
    padding: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(235,211,138,0.35)',
  },
  score: { color: '#ebd38a', fontSize: 20, fontWeight: '700', textAlign: 'center', marginBottom: 8 },
  summary: { color: '#f3e8ff', fontSize: 13, lineHeight: 20, textAlign: 'center' },
  ctaBtn: { marginTop: 12, backgroundColor: '#e7a96a', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  ctaText: { color: '#2b1042', fontWeight: '700', fontSize: 13 },
});
