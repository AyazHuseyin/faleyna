import React, {useEffect, useState} from 'react';
import Catalog from './Catalog';
import {ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

const host = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';

export default function App() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({status: 'loading'});
  useEffect(() => {
    if (!__DEV__) return;
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 10000);
    setState({status: 'loading'});
    async function load() {
      try {
        const response = await fetch(`http://${host}:5080/api/preview/intention`, {signal: controller.signal});
        if (!response.ok) throw new Error();
        const result = response.status === 204 ? null : await response.json();
        if (response.status !== 204 && !result?.message?.trim()) throw new Error();
        if (active) setState(result ? {status: 'ready', message: result.message} : {status: 'empty'});
      } catch {
        if (active) setState({status: 'error'});
      } finally {
        clearTimeout(timeout);
      }
    }
    load();
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [attempt]);

  return <ScrollView contentContainerStyle={styles.page}>
    <Text style={styles.brand}>Faleyna</Text>
    {__DEV__ && <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Günün niyeti</Text>
      {state.status === 'loading' ? <ActivityIndicator accessibilityLabel="Niyet yükleniyor" color="#6f3d78" /> :
        <Text accessibilityLiveRegion="polite" style={styles.message}>{state.message ??
          (state.status === 'empty' ? 'Şimdilik bir niyet bulunmuyor.' : 'Niyet yüklenemedi. Biraz sonra tekrar deneyebilirsin.')}</Text>}
      {['error','empty'].includes(state.status) && <Pressable accessibilityRole="button" style={styles.button}
        onPress={() => setAttempt(value => value + 1)}><Text style={styles.buttonText}>Tekrar dene</Text></Pressable>}
    </View>}
    <Catalog baseUrl={__DEV__ ? `http://${host}:5080` : 'https://api.faleyna.com'} />
  </ScrollView>;
}

const styles = StyleSheet.create({
  page: {flexGrow: 1, justifyContent: 'center', padding: 24, backgroundColor: '#f6f1e9'},
  brand: {fontSize: 19, color: '#613566', marginBottom: 20},
  card: {backgroundColor: '#fffcf7', borderRadius: 24, padding: 24, gap: 18},
  title: {fontSize: 30, fontWeight: '600', color: '#38213c'},
  message: {fontSize: 20, lineHeight: 30, color: '#392e38'},
  button: {minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 14, backgroundColor: '#613566'},
  buttonText: {fontWeight: '600', color: '#fff'},
});
