import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Animated, AppState, ScrollView, Keyboard, KeyboardAvoidingView, Platform } from 'react-native';
import SharePopup from '../components/SharePopup';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import SweetAlert from '../components/SweetAlert';
import { useFocusEffect } from '@react-navigation/native';
import fortuneService, { getPendulumFreeAvailable } from '../services/fortuneService';
import uuid from 'react-native-uuid';

const PURPLE = '#5f3d9f';
const YELLOW = '#e7a96a';

export default function PendulumScreen() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<{ answer: string; guidance: string } | null>(null);
  const [showShare, setShowShare] = useState(false);
  const [needsPay, setNeedsPay] = useState<boolean | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const statusVersion = useRef(0);
  const refresh = useCallback(async () => {
    const version = ++statusVersion.current;
    setNeedsPay(null);
    setStatusFailed(false);
    try {
      const free = await getPendulumFreeAvailable();
      if (version === statusVersion.current) setNeedsPay(!free);
    } catch {
      if (version === statusVersion.current) setStatusFailed(true);
    }
  }, []);
  useFocusEffect(useCallback(() => {
    void refresh();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
    });
    // İstanbul gününün sonunda ekranda bekleyen kullanıcı için de hakkı yenile.
    const day = 86400000;
    let timer: ReturnType<typeof setTimeout>;
    const scheduleReset = () => {
      timer = setTimeout(() => {
        void refresh();
        scheduleReset();
      }, day - ((Date.now() + 3 * 3600000) % day));
    };
    scheduleReset();
    return () => { ++statusVersion.current; listener.remove(); clearTimeout(timer); };
  }, [refresh]));
  const [loading, setLoading] = useState(false);
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const pendingRequest = useRef<{ id: string; question: string; paid: boolean } | null>(null);
  const swing = useRef(new Animated.Value(0)).current;

  const animateSwing = () => {
    swing.setValue(0);
    Animated.sequence([
      Animated.timing(swing, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.timing(swing, { toValue: -1, duration: 240, useNativeDriver: true }),
      Animated.timing(swing, { toValue: 0.6, duration: 200, useNativeDriver: true }),
      Animated.timing(swing, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start();
  };

  const ask = async (useAmethyst = false) => {
    if (loading) return;
    const text = question.trim();
    if (!pendingRequest.current || pendingRequest.current.question !== text || pendingRequest.current.paid !== useAmethyst) {
      pendingRequest.current = { id: uuid.v4() as string, question: text, paid: useAmethyst };
    }
    Keyboard.dismiss();
    setLoading(true);
    try {
      const res = await fortuneService.askPendulum(text, useAmethyst, pendingRequest.current.id);
      pendingRequest.current = null;
      ++statusVersion.current;
      setNeedsPay(true);
      animateSwing();
      setAnswer(res);
    } catch (err: any) {
      if (err?.needsPayment || err?.definitive) pendingRequest.current = null;
      if (err?.needsPayment) {
        ++statusVersion.current;
        setNeedsPay(true);
        if (err?.insufficientBalance) {
          setAlertMessage(err.message);
          setAlertVisible(true);
        }
        return;
      }
      setAlertMessage(err?.message || 'Sarkaç yanıtı alınamadı.');
      setAlertVisible(true);
    } finally {
      setLoading(false);
    }
  };

  const rotate = swing.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-22deg', '22deg'],
  });

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Layout showHeader showFooter>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.titleBox}>
            <Text style={styles.title}>Evet / Hayır Sarkacı</Text>

            <Text style={styles.subtitle}>
              İçinden net bir soru tut ve sarkacı salla. Günde 1 kez ücretsiz, sonraki her soru 5 Ametisttir.
            </Text>
          </View>

          <View style={styles.card}>
            <View style={styles.pendulumWrap}>
              <Animated.View style={[styles.pendulumArm, { transform: [{ rotate }] }]}>
                <View style={styles.pendulumString} />
                <View style={styles.pendulumGem} />
              </Animated.View>
            </View>

            <Text style={styles.label}>Sorun (İsteğe bağlı)</Text>
            <TextInput
              value={question}
              onChangeText={setQuestion}
              placeholder="Aklındaki soruyu yaz..."
              placeholderTextColor="#8b7aa8"
              style={styles.input}
              maxLength={500}
            />

            {needsPay === null ? (
              <TouchableOpacity style={styles.btn} disabled={!statusFailed} onPress={refresh}>
                <Text style={styles.btnText}>{statusFailed ? 'Hak bilgisi alınamadı · Tekrar dene' : 'Günlük hak kontrol ediliyor…'}</Text>
              </TouchableOpacity>
            ) : !needsPay ? (
              <TouchableOpacity style={styles.btn} onPress={() => ask(false)}>
                <Text style={styles.btnText}>Ücretsiz Salla</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.payBtn} onPress={() => ask(true)}>
                <Text style={styles.btnText}>5 Ametist ile Salla</Text>
              </TouchableOpacity>
            )}

            {needsPay === true && <Text style={styles.resultNotice}>Bugünkü ücretsiz salla hakkını kullandın.</Text>}

            {answer && (
              <View style={styles.resultBox}>
                <Text style={styles.answerTitle}>{answer.answer}</Text>
                <Text style={styles.answerBody}>{answer.guidance}</Text>
                <Text style={styles.resultNotice}>Bu sonuç tek seferliktir, geçmişine kaydedilmez. Ayrılmadan önce paylaşabilirsin.</Text>
                <TouchableOpacity style={styles.shareBtn} onPress={() => setShowShare(true)}>
                  <Text style={styles.btnText}>Paylaş</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      </Layout>
      <Loader visible={loading} />
      <SweetAlert visible={alertVisible} message={alertMessage} onClose={() => setAlertVisible(false)} />
      <SharePopup visible={showShare} onClose={() => setShowShare(false)} title="Evet / Hayır Sarkacı" text={[answer?.answer, answer?.guidance].filter(Boolean).join('\n\n')} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  titleBox: { marginBottom: 12 },
  title: { fontSize: 18, fontWeight: 'bold', color: '#e7a96a', marginBottom: 12, backgroundColor: '#FAEFE6', padding: 10, textAlign: 'center', borderRadius: 8, elevation: 1 },
  subtitle: { fontSize: 13, color: '#4c3b66', textAlign: 'center', lineHeight: 19 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E7DBFA',
    elevation: 2,
  },
  pendulumWrap: { height: 110, alignItems: 'center', justifyContent: 'flex-start', marginBottom: 12 },
  pendulumArm: { alignItems: 'center' },
  pendulumString: { width: 2, height: 64, backgroundColor: YELLOW },
  pendulumGem: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: PURPLE,
    borderWidth: 2,
    borderColor: YELLOW,
  },
  label: { fontSize: 13, fontWeight: '700', color: PURPLE, marginBottom: 6 },
  input: {
    backgroundColor: '#F7F3FC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: '#2b1042',
    borderWidth: 1,
    borderColor: '#D8C8F2',
    marginBottom: 14,
  },
  btn: { backgroundColor: PURPLE, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  payBtn: { backgroundColor: YELLOW, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  resultBox: {
    marginTop: 16,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#FAF6FF',
    borderWidth: 1,
    borderColor: '#D8C8F2',
    alignItems: 'center',
  },
  answerTitle: { color: PURPLE, fontSize: 22, fontWeight: '700', marginBottom: 6 },
  answerBody: { color: '#3b2c52', fontSize: 13, textAlign: 'center', lineHeight: 20 },
  resultNotice: { color: '#685b76', fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: 10 },
  shareBtn: { backgroundColor: PURPLE, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10, marginTop: 12 },
});
