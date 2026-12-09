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
} from 'react-native';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import SweetAlert from '../components/SweetAlert';
import fortuneService from '../services/fortuneService';

const PURPLE = '#5f3d9f';
const YELLOW = '#e7a96a';

type ChatMessage = { id: string; role: 'user' | 'advisor'; text: string };

export default function ConfessionScreen() {
  const scrollRef = useRef<ScrollView>(null);
  const sessionIdRef = useRef<string | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number>(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');

  useEffect(() => {
    return () => {
      if (sessionIdRef.current) {
        fortuneService.endConfessionSession(sessionIdRef.current);
      }
      setMessages([]);
    };
  }, []);

  const handleStart = async () => {
    setLoading(true);
    try {
      const res = await fortuneService.startConfessionSession();
      sessionIdRef.current = res.sessionId;
      setSessionId(res.sessionId);
      setRemaining(res.remainingMessages);
      setMessages([
        {
          id: 'welcome',
          role: 'advisor',
          text: 'Hoş geldin. Burada duyguların, ilişkilerin ve aklını kurcalayan durumlar hakkında yargısızca dertleşebilirsin. Seni dinliyorum, bugün kalbinde en çok ne var?',
        },
      ]);
    } catch (err: any) {
      setAlertMessage(err?.message || 'Seans başlatılamadı.');
      setAlertVisible(true);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text || !sessionId || remaining <= 0) return;

    const userMsg: ChatMessage = { id: String(Date.now()), role: 'user', text };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInputText('');
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

    const contextLines = messages
      .slice(-4)
      .map(m => `${m.role === 'user' ? 'Kullanıcı' : 'Danışman'}: ${m.text}`)
      .join('\n');

    setLoading(true);
    try {
      const res = await fortuneService.sendConfessionMessage(sessionId, text, contextLines);
      setRemaining(res.remainingMessages);
      setMessages(prev => [
        ...prev,
        { id: `${Date.now()}_r`, role: 'advisor', text: res.reply },
      ]);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (err: any) {
      setAlertMessage(err?.message || 'Mesaj gönderilemedi.');
      setAlertVisible(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Layout showHeader showFooter>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <View style={styles.container}>
            <View style={styles.titleBox}>
              <Text style={styles.title}>İçini Dök • Dert Köşesi</Text>
              <View style={styles.titleLine} />
              <Text style={styles.privacyText}>
                🔒 Burada konuştukların kesinlikle hiçbir yerde kayıt edilmez ve geçmişinde tutulmaz. Bu ekrandan çıktığın an her şey tamamen silinir.
              </Text>
            </View>

            {!sessionId ? (
              <View style={styles.startCard}>
                <Text style={styles.startTitle}>Gizli Sohbet Seansı</Text>
                <Text style={styles.startBody}>
                  Aşk, evlilik, aile iletişimi veya günlük kararların hakkında yargısız bir sohbet başlatabilirsin.{'\n\n'}
                  • 10 mesajlık gizli seans: <Text style={{ fontWeight: '700', color: PURPLE }}>25 Ametist</Text>{'\n'}
                  • Geçmişe kaydedilmez, çıkınca sıfırlanır.
                </Text>
                <TouchableOpacity style={styles.startBtn} onPress={handleStart}>
                  <Text style={styles.startBtnText}>Gizli Seansı Başlat (25 Ametist)</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.chatBox}>
                <View style={styles.counterBar}>
                  <Text style={styles.counterText}>Kalan mesaj hakkı: {remaining}</Text>
                </View>

                <ScrollView ref={scrollRef} style={styles.msgScroll} contentContainerStyle={{ padding: 12 }}>
                  {messages.map(m => (
                    <View
                      key={m.id}
                      style={[
                        styles.bubble,
                        m.role === 'user' ? styles.userBubble : styles.advisorBubble,
                      ]}
                    >
                      <Text style={m.role === 'user' ? styles.userText : styles.advisorText}>
                        {m.text}
                      </Text>
                    </View>
                  ))}
                </ScrollView>

                {remaining > 0 ? (
                  <View style={styles.inputRow}>
                    <TextInput
                      value={inputText}
                      onChangeText={setInputText}
                      placeholder="İçinden geçenleri yaz..."
                      placeholderTextColor="#8b7aa8"
                      style={styles.input}
                      multiline
                    />
                    <TouchableOpacity style={styles.sendBtn} onPress={handleSend}>
                      <Text style={styles.sendText}>Gönder</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity style={[styles.startBtn, { margin: 12 }]} onPress={handleStart}>
                    <Text style={styles.startBtnText}>Yeni Seans Başlat (25 Ametist)</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Layout>

      <Loader visible={loading} />
      <SweetAlert visible={alertVisible} message={alertMessage} onClose={() => setAlertVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14 },
  titleBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E7DBFA',
    alignItems: 'center',
    elevation: 2,
  },
  title: { fontSize: 19, fontWeight: '700', color: PURPLE, textAlign: 'center' },
  titleLine: { width: 56, height: 3, backgroundColor: YELLOW, borderRadius: 2, marginVertical: 7 },
  privacyText: { fontSize: 12, color: '#3b2c52', textAlign: 'center', lineHeight: 17, fontWeight: '600' },
  startCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E7DBFA',
    elevation: 2,
  },
  startTitle: { fontSize: 17, fontWeight: '700', color: PURPLE, textAlign: 'center', marginBottom: 10 },
  startBody: { fontSize: 13.5, color: '#3b2c52', lineHeight: 21, marginBottom: 18 },
  startBtn: { backgroundColor: PURPLE, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  startBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  chatBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E7DBFA',
    overflow: 'hidden',
  },
  counterBar: {
    backgroundColor: '#F5EEFF',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E7DBFA',
    alignItems: 'center',
  },
  counterText: { fontSize: 12, fontWeight: '700', color: PURPLE },
  msgScroll: { flex: 1 },
  bubble: { borderRadius: 14, padding: 12, marginBottom: 10, maxWidth: '86%' },
  userBubble: { alignSelf: 'flex-end', backgroundColor: PURPLE },
  advisorBubble: { alignSelf: 'flex-start', backgroundColor: '#F5EEFF', borderWidth: 1, borderColor: '#E7DBFA' },
  userText: { color: '#FFFFFF', fontSize: 13.5, lineHeight: 19 },
  advisorText: { color: '#2b1042', fontSize: 13.5, lineHeight: 19 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: '#E7DBFA',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: '#F7F3FC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: '#2b1042',
    borderWidth: 1,
    borderColor: '#D8C8F2',
    maxHeight: 90,
  },
  sendBtn: { backgroundColor: YELLOW, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12 },
  sendText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
});
