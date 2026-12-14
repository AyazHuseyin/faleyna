import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import SharePopup from '../components/SharePopup';
import StoryCardModal from '../components/StoryCardModal';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import SelectPicker from '../components/SelectPicker';
import fortuneService from '../services/fortuneService';
import { getProfile } from '../services/userService';
import { zodiacSlugFromDate } from '../utils/zodiacFromDate';
import { RootStackParamList } from '../types/navigation';

const PURPLE = '#5f3d9f';
const YELLOW = '#e7a96a';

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
  const [hasProfileSign, setHasProfileSign] = useState(false);
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<{ score: number; summary: string } | null>(null);
  const [showShare, setShowShare] = useState(false);
  const [showStory, setShowStory] = useState(false);

  const [resultSigns, setResultSigns] = useState({ a: '', b: '' });

  useEffect(() => {
    getProfile()
      .then(p => {
        const slug = zodiacSlugFromDate(p?.birthDate);
        if (slug) {
          setSignA(slug);
          setHasProfileSign(true);
        }
      })
      .catch(() => {});
  }, []);

  const handleCheck = async () => {
    setLoading(true);
    try {
      const data = await fortuneService.getMiniCompatibility(signA, signB);
      setResultSigns({ a: SIGNS.find(s => s.value === signA)?.label ?? signA, b: SIGNS.find(s => s.value === signB)?.label ?? signB });
      setRes(data);
    } catch {} finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Layout showHeader showFooter>
        <ScrollView contentContainerStyle={styles.container}>
          <View style={styles.titleBox}>
            <Text style={styles.title}>Günlük Mini Burç Uyumu</Text>

            <Text style={styles.subtitle}>
              İki burcu seçerek bugünkü ücretsiz uyum skorunu ve enerjinizi gör.
            </Text>
          </View>

          <View style={styles.card}>
            {!hasProfileSign && (
              <TouchableOpacity style={styles.infoNote} onPress={() => navigation.navigate('Profile')}>
                <Text style={styles.infoNoteText}>
                  💡 Profiline doğum tarihini girersen kendi burcun otomatik seçilir.
                </Text>
              </TouchableOpacity>
            )}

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

                <View style={styles.shareRow}>
                  <TouchableOpacity style={[styles.btn, styles.storyBtn]} onPress={() => setShowStory(true)}>
                    <Text style={styles.btnText}>Story Kartı (9:16)</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.btn, styles.shareMiniBtn]} onPress={() => setShowShare(true)}>
                    <Text style={styles.btnText}>Paylaş</Text>
                  </TouchableOpacity>
                </View>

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
      <SharePopup visible={showShare} onClose={() => setShowShare(false)} title={`${resultSigns.a} ve ${resultSigns.b} · Günlük Uyum`} text={res ? `%${res.score} Günlük Uyum\n\n${res.summary}` : ''} />
      <StoryCardModal
        visible={showStory}
        onClose={() => setShowStory(false)}
        data={
          res
            ? {
                variant: 'compat',
                signA: resultSigns.a,
                signB: resultSigns.b,
                score: res.score,
                summary: res.summary,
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
  btn: { marginTop: 18, backgroundColor: PURPLE, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  resultBox: {
    marginTop: 18,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#FAF6FF',
    borderWidth: 1,
    borderColor: '#D8C8F2',
  },
  score: { color: PURPLE, fontSize: 20, fontWeight: '700', textAlign: 'center', marginBottom: 8 },
  summary: { color: '#3b2c52', fontSize: 13, lineHeight: 20, textAlign: 'center' },
  shareRow: { flexDirection: 'row', gap: 10 },
  storyBtn: { flex: 1.4, backgroundColor: '#482882' },
  shareMiniBtn: { flex: 1 },
  ctaBtn: { marginTop: 12, backgroundColor: YELLOW, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
});
