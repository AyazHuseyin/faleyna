import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Animated, ScrollView, Keyboard } from 'react-native';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import SweetAlert from '../components/SweetAlert';
import fortuneService from '../services/fortuneService';

const PURPLE = '#5f3d9f';
const YELLOW = '#e7a96a';

export default function PendulumScreen() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<{ answer: string; guidance: string } | null>(null);
  const [needsPay, setNeedsPay] = useState(false);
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

  const ask = async (useAmethyst = false) => {
    Keyboard.dismiss();
    setLoading(true);
    try {
      const res = await fortuneService.askPendulum(question, useAmethyst);
      setNeedsPay(false);
      animateSwing();
      setAnswer(res);
    } catch (err: any) {
      if (err?.needsPayment) {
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
    <View style={{ flex: 1 }}>
      <Layout showHeader showFooter>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.titleBox}>
            <Text style={styles.title}>Evet / Hayır Sarkacı</Text>
            <View style={styles.titleLine} />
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
            />

            {!needsPay ? (
              <TouchableOpacity style={styles.btn} onPress={() => ask(false)}>
                <Text style={styles.btnText}>Sarkacı Salla</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.payBtn} onPress={() => ask(true)}>
                <Text style={styles.btnText}>5 Ametist ile Tekrar Sor</Text>
              </TouchableOpacity>
            )}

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
});
