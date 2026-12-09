import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Animated, ScrollView, Keyboard } from 'react-native';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import SweetAlert from '../components/SweetAlert';
import { watchAdForDailyCard } from '../services/rewardService';
import fortuneService from '../services/fortuneService';

export default function PendulumScreen() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<{ answer: string; guidance: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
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

  const ask = async (fromAd = false) => {
    Keyboard.dismiss();
    setLoading(true);
    try {
      const res = await fortuneService.askPendulum(question, fromAd);
      animateSwing();
      setAnswer(res);
    } catch (err: any) {
      if (err?.needsAd) {
        setLoading(false);
        const adRes = await watchAdForDailyCard().catch(() => ({ success: false }));
        if (adRes?.success) {
          await ask(true);
        } else {
          setAlertMessage('Bugünkü ücretsiz sarkaç hakkın doldu. Reklam hazır olduğunda tekrar deneyebilirsin.');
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
    <View style={{ flex: 1 }}>
      <Layout showHeader showFooter>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.title}>Evet / Hayır Sarkacı</Text>
            <Text style={styles.subtitle}>
              İçinden net bir soru tut ve sarkacı salla. Günde 1 kez ücretsiz, sonrasında kısa reklamla tekrar sorabilirsin.
            </Text>

            <View style={styles.pendulumWrap}>
              <Animated.View style={[styles.pendulumArm, { transform: [{ rotate }] }]}>
                <View style={styles.pendulumString} />
                <View style={styles.pendulumGem} />
              </Animated.View>
            </View>

            <TextInput
              value={question}
              onChangeText={setQuestion}
              placeholder="Sorunu yaz (isteğe bağlı)..."
              placeholderTextColor="rgba(255,255,255,0.45)"
              style={styles.input}
            />

            <TouchableOpacity style={styles.btn} onPress={() => ask(false)}>
              <Text style={styles.btnText}>Sarkacı Salla</Text>
            </TouchableOpacity>

            {answer && (
              <View style={styles.resultBox}>
                <Text style={styles.answerTitle}>{answer.answer}</Text>
                <Text style={styles.answerBody}>{answer.guidance}</Text>
              </View>
            )}
          </View>
        </ScrollView>
      </Layout>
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
  subtitle: { fontSize: 13, color: '#e6d8f5', textAlign: 'center', lineHeight: 19, marginBottom: 14 },
  pendulumWrap: { height: 110, alignItems: 'center', justifyContent: 'flex-start', marginBottom: 12 },
  pendulumArm: { alignItems: 'center' },
  pendulumString: { width: 2, height: 64, backgroundColor: '#ebd38a' },
  pendulumGem: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#a855f7',
    borderWidth: 2,
    borderColor: '#ebd38a',
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#fff',
    borderWidth: 1,
    borderColor: 'rgba(235,211,138,0.25)',
    marginBottom: 12,
  },
  btn: { backgroundColor: '#e7a96a', borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  btnText: { color: '#2b1042', fontWeight: '700', fontSize: 15 },
  resultBox: {
    marginTop: 16,
    padding: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(235,211,138,0.35)',
    alignItems: 'center',
  },
  answerTitle: { color: '#ebd38a', fontSize: 22, fontWeight: '700', marginBottom: 6 },
  answerBody: { color: '#f3e8ff', fontSize: 13, textAlign: 'center', lineHeight: 19 },
});
