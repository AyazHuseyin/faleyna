import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Modal,
  BackHandler,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import SweetAlert from '../components/SweetAlert';
import fortuneService from '../services/fortuneService';

const PURPLE = '#5f3d9f';
const YELLOW = '#e7a96a';

type ChatMessage = { id: string; role: 'user' | 'advisor'; text: string };

export default function ConfessionScreen() {
  const navigation = useNavigation<any>();
  const scrollRef = useRef<ScrollView>(null);
  const sessionIdRef = useRef<string | null>(null);
  const remainingRef = useRef<number>(0);
  const allowExitRef = useRef(false);
  const pendingExitRef = useRef<{ action?: any; proceed?: () => void } | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number>(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [alertVisible, setAlertVisible] = useState(false);
  const [exitConfirmVisible, setExitConfirmVisible] = useState(false);
  const [composing, setComposing] = useState(false);
  useEffect(() => {
    const hide = Keyboard.addListener('keyboardDidHide', () => setComposing(false));
    const show = Keyboard.addListener('keyboardDidShow', () => setComposing(true));
    return () => { hide.remove(); show.remove(); };
  }, []);
  const [alertMessage, setAlertMessage] = useState('');

  useEffect(() => {
    remainingRef.current = remaining;
  }, [remaining]);

  useEffect(() => {
    return () => {
      if (sessionIdRef.current) {
        fortuneService.endConfessionSession(sessionIdRef.current);
      }
      setMessages([]);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e: any) => {
      if (allowExitRef.current || !sessionIdRef.current || remainingRef.current <= 0) {
        return;
      }
      e.preventDefault();
      pendingExitRef.current = { action: e.data.action };
      setExitConfirmVisible(true);
    });
    return unsubscribe;
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (exitConfirmVisible) {
          setExitConfirmVisible(false);
          pendingExitRef.current = null;
          return true;
        }
        if (sessionIdRef.current && remainingRef.current > 0 && !allowExitRef.current) {
          pendingExitRef.current = { proceed: () => navigation.goBack() };
          setExitConfirmVisible(true);
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [exitConfirmVisible, navigation])
  );

  const handleInterceptNavigate = (proceed: () => void) => {
    if (sessionIdRef.current && remainingRef.current > 0 && !allowExitRef.current) {
      pendingExitRef.current = { proceed };
      setExitConfirmVisible(true);
      return;
    }
    proceed();
  };

  const handleKeepChatting = () => {
    pendingExitRef.current = null;
    setExitConfirmVisible(false);
  };

  const handleConfirmExit = () => {
    allowExitRef.current = true;
    const activeId = sessionIdRef.current;
    sessionIdRef.current = null;
    remainingRef.current = 0;
    setSessionId(null);
    setRemaining(0);
    setMessages([]);
    setExitConfirmVisible(false);
    if (activeId) {
      fortuneService.endConfessionSession(activeId);
    }
    const pending = pendingExitRef.current;
    pendingExitRef.current = null;
    if (pending?.action) {
      navigation.dispatch(pending.action);
    } else if (pending?.proceed) {
      pending.proceed();
    } else {
      navigation.goBack();
    }
  };

  const handleStart = async () => {
    setLoading(true);
    try {
      const res = await fortuneService.startConfessionSession();
      allowExitRef.current = false;
      sessionIdRef.current = res.sessionId;
      remainingRef.current = res.remainingMessages;
      setSessionId(res.sessionId);
      setRemaining(res.remainingMessages);
      setMessages([
        {
          id: 'welcome',
          role: 'advisor',
          text: 'Hoş geldin canım. Burada duyguların, ilişkilerin ve aklını kurcalayan durumlar hakkında yargısızca dertleşebilirsin. Seni dinliyorum, bugün kalbinde en çok ne var?',
        },
      ]);
    } catch (err: any) {
      setAlertMessage(err?.message || 'Seans başlatılamadı.');
      setAlertVisible(true);
    } finally {
      setLoading(false);
    }
  };

  const pack = useRef(1);
  const purchasing = useRef(false);
  const extend = async () => {
    if (!sessionId || loading || purchasing.current) return;
    purchasing.current = true;
    setLoading(true);
    try {
      const res = await fortuneService.extendConfessionSession(sessionId, pack.current);
      pack.current += 1;
      setRemaining(res.remainingMessages);
    } catch (err: any) {
      setAlertMessage(err?.response?.data?.message || 'Paket doğrulanamadı. Tekrar deneyebilirsin.');
      setAlertVisible(true);
    } finally {
      purchasing.current = false;
      setLoading(false);
    }
  };

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text || !sessionId || remaining <= 0 || loading) return;

    const userMsg: ChatMessage = { id: String(Date.now()), role: 'user', text };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInputText('');
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

    let contextLines = messages
      .slice(-12)
      .map(m => `${m.role === 'user' ? 'Kullanıcı' : 'Danışman'}: ${m.text}`)
      .join('\n');
    if (contextLines.length > 3400) {
      contextLines = contextLines.slice(-3400);
    }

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
      setMessages(prev => prev.filter(m => m.id !== userMsg.id));
      setInputText(text);
      if (typeof err?.remainingMessages === 'number') {
        setRemaining(err.remainingMessages);
      }
      setAlertMessage(err?.message || 'Mesaj gönderilemedi.');
      setAlertVisible(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Layout showHeader showFooter onInterceptNavigate={handleInterceptNavigate}>
          <View style={styles.container}>
            {(!sessionId || !composing) && <View style={styles.titleBox}>
              <Text style={styles.title}>İçini Dök • Dert Köşesi</Text>

              <Text style={styles.privacyText}>
                🔒 Burada konuştukların kesinlikle hiçbir yerde kayıt edilmez ve geçmişinde tutulmaz. Bu ekrandan çıktığın an her şey tamamen silinir.
              </Text>
            </View>}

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
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="10 Ametist karşılığında 5 mesaj hakkı al"
                    disabled={loading}
                    onPress={extend}
                    style={[styles.extendButton, loading && styles.extendButtonDisabled]}
                  >
                    <Text style={styles.extendButtonText}>+5 mesaj · 10 Ametist</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView ref={scrollRef} style={styles.msgScroll} contentContainerStyle={{ padding: 12 }} keyboardShouldPersistTaps="handled" onLayout={() => scrollRef.current?.scrollToEnd({ animated: true })}>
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
                      onFocus={() => scrollRef.current?.scrollToEnd({ animated: true })}
                    />
                    <TouchableOpacity style={styles.sendBtn} onPress={handleSend}>
                      <Text style={styles.sendText}>Gönder</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <Text style={styles.counterText}>Ek mesaj alarak sohbete devam edebilirsin.</Text>
                )}
              </View>
            )}
          </View>
      </Layout>

      <Loader visible={loading} />
      <SweetAlert visible={alertVisible} message={alertMessage} onClose={() => setAlertVisible(false)} />
      <Modal
        visible={exitConfirmVisible}
        transparent
        animationType="fade"
        onRequestClose={handleKeepChatting}
      >
        <View style={styles.exitBackdrop}>
          <View style={styles.exitCard}>
            <Text style={styles.exitTitle}>Seanstan Çıkmak İstiyor musun?</Text>
            <Text style={styles.exitBody}>
              Henüz kullanmadığın <Text style={{ fontWeight: '700', color: PURPLE }}>{remaining} mesaj</Text> hakkın var.
              Bu ekrandan çıkarsan gizli sohbet seansın sonlanır ve kalan hakların kaybolur.
            </Text>
            <View style={styles.exitActions}>
              <TouchableOpacity style={styles.keepBtn} onPress={handleKeepChatting}>
                <Text style={styles.keepBtnText}>Sohbete Devam Et</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.leaveBtn} onPress={handleConfirmExit}>
                <Text style={styles.leaveBtnText}>Çık</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14 },
  titleBox: { marginBottom: 12 },
  title: { fontSize: 18, fontWeight: 'bold', color: '#e7a96a', marginBottom: 12, backgroundColor: '#FAEFE6', padding: 10, textAlign: 'center', borderRadius: 8, elevation: 1 },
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
    backgroundColor: '#FAEFE6',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E7CDB8',
    alignItems: 'center',
  },
  counterText: { fontSize: 12, fontWeight: '700', color: '#85451E', flexShrink: 1 },
  extendButton: { backgroundColor: PURPLE, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9 },
  extendButtonDisabled: { opacity: 0.55 },
  extendButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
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
  exitBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 8, 34, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  exitCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E7DBFA',
  },
  exitTitle: { fontSize: 17, fontWeight: '700', color: PURPLE, textAlign: 'center', marginBottom: 10 },
  exitBody: { fontSize: 13.5, color: '#3b2c52', lineHeight: 20, textAlign: 'center', marginBottom: 18 },
  exitActions: { gap: 10 },
  keepBtn: { backgroundColor: PURPLE, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  keepBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  leaveBtn: {
    backgroundColor: '#FAEFE6',
    borderColor: '#E7A96A',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  leaveBtnText: { color: '#85451E', fontWeight: '700', fontSize: 14 },
});
