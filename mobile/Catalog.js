import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Pressable, StyleSheet, Text, View} from 'react-native';

const generations = new Set(['coffee','tarot','natal','solar','transit','dream','compatibility']);
export default function Catalog({baseUrl}) {
  const [attempt, setAttempt] = useState(0);
  const [offers, setOffers] = useState(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    setFailed(false);
    setOffers(null);
    async function load() {
      try {
        const response = await fetch(baseUrl + '/api/v1/catalog?clientVersion=1', {signal: controller.signal});
        if (!response.ok) throw new Error();
        const rows = await response.json();
        if (!Array.isArray(rows)) throw new Error();
        if (active) setOffers(rows);
      } catch {
        if (active) setFailed(true);
      } finally {
        clearTimeout(timeout);
      }
    }
    load();
    return () => { active=false; clearTimeout(timeout); controller.abort(); };
  }, [baseUrl, attempt]);
  const kinds = [...new Map((offers ?? []).map(row => [row.kind,row])).values()];
  return <View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.heading}>{selected?.title ?? 'Yorumlar'}</Text>
    {failed ? <Pressable accessibilityRole="button" onPress={() => setAttempt(n => n+1)}>
      <Text style={styles.action}>Katalog alınamadı. Tekrar dene</Text></Pressable>
    : !offers ? <ActivityIndicator accessibilityLabel="Katalog yükleniyor" />
    : selected ? <>
      {offers.filter(row => row.kind === selected.kind).map(row => <View key={row.advisor}>
        <Text style={styles.name}>{row.displayName}</Text>
        <Text>{row.amethyst} Ametist · Günlük ücretsiz hak sınırı {row.dailyFreeSlots}</Text>
      </View>)}
      <Pressable accessibilityRole="button" onPress={() => setSelected(null)}><Text style={styles.action}>Kataloğa dön</Text></Pressable>
    </> : kinds.length ? kinds.map(row => generations.has(row.kind)
      ? <Pressable key={row.kind} accessibilityRole="button" onPress={() => setSelected(row)}><Text style={styles.action}>{row.title}</Text></Pressable>
      : <Text key={row.kind}>{row.title} için uygulamanın yeni sürümü gerekiyor.</Text>)
    : <Text>Şu anda açık bir yorum türü yok.</Text>}
  </View>;
}
const styles=StyleSheet.create({
  panel:{marginTop:18,borderRadius:24,backgroundColor:'#fffcf7',padding:24,gap:14},
  heading:{fontSize:24,fontWeight:'600',color:'#38213c'},
  action:{minHeight:48,paddingVertical:12,color:'#613566',fontSize:17},
  name:{fontSize:18,fontWeight:'600',color:'#38213c'},
});
