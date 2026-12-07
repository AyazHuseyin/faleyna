import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import ReadingComposer from './ReadingForms';
import {palette, ui} from './theme';

const generations = new Set(['coffee','tarot','natal','solar','transit','dream','compatibility']);
const method = {
  coffee:'Fincanın iki açısı ve tabağın fotoğrafı üzerinden semboller yorumlanır.',
  tarot:'Niyetini yazıp üç kart seçersin. Kartlar seçtiğin sırada yorumlanır.',
  natal:'Doğum tarihi, yer ve biliniyorsa saat ile kişisel harita hesaplanır.',
  solar:'Doğum bilgileri, yıl ve dönüş yeriyle yıllık harita hesaplanır.',
  transit:'Doğum bilgileri ve seçilen tarih aralığıyla gezegen geçişleri incelenir.',
  dream:'Hatırladığın rüyayı yazarsın. Metindeki semboller yorumlanır.',
  compatibility:'İki profilin doğum bilgileri ve ikinci kişinin izniyle uyum yorumlanır.',
};
export default function Catalog({baseUrl, session, onSessionChange, onBooked}) {
  const [attempt, setAttempt] = useState(0);
  const [offers, setOffers] = useState(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(null);
  const [advisor,setAdvisor] = useState(null);
  const [composing, setComposing] = useState(false);
  const [query, setQuery] = useState('');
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
  const chosenOffer = selected && advisor ? offers?.find(r => r.kind === selected.kind && r.advisor === advisor) : null;
  if (composing && chosenOffer) {
    return <ReadingComposer offer={chosenOffer} session={session} onSessionChange={onSessionChange} onBooked={onBooked} onCancel={() => setComposing(false)} />;
  }
  const kinds = [...new Map((offers ?? []).map(row => [row.kind,row])).values()];
  const filteredKinds = query.trim()
    ? kinds.filter(row => row.title.toLowerCase().includes(query.trim().toLowerCase()) || row.kind.toLowerCase().includes(query.trim().toLowerCase()))
    : kinds;
  return <View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.heading}>{selected?.title ?? 'Yorumlar'}</Text>
    {failed ? <Pressable accessibilityRole="button" onPress={() => setAttempt(n => n+1)}>
      <Text style={styles.action}>Katalog alınamadı. Tekrar dene</Text></Pressable>
    : !offers ? <ActivityIndicator accessibilityLabel="Katalog yükleniyor" />
    : selected ? <>
      <Text style={ui.body}>{method[selected.kind]}</Text>
      <Text style={ui.badge}>Sonuç en erken 5 dakika sonra açılır.</Text>
      {offers.filter(row => row.kind === selected.kind).map(row => <View key={row.advisor}>
        <Pressable accessibilityRole="button" accessibilityState={{selected:advisor===row.advisor}} onPress={()=>setAdvisor(row.advisor)}><Text style={styles.action}>{row.displayName}</Text></Pressable>
        <Text style={ui.muted}>{row.amethyst} Ametist · Günlük ücretsiz hak sınırı {row.dailyFreeSlots}</Text>
        {advisor===row.advisor && <>
          <Text style={ui.body} accessibilityLiveRegion="polite">Seçilen yorumcu: {row.displayName} · Standart toplam {row.amethyst} Ametist</Text>
          <Pressable accessibilityRole="button" onPress={() => setComposing(true)}><Text style={styles.action}>Hazırlığa başla</Text></Pressable>
        </>}
      </View>)}
      <Pressable accessibilityRole="button" onPress={() => {setSelected(null);setAdvisor(null);}}><Text style={styles.action}>Kataloğa dön</Text></Pressable>
    </> : <>
      <TextInput
        accessibilityLabel="Tür ara"
        placeholder="Tür ara (ör. Rüya, Kahve, Tarot)"
        value={query}
        onChangeText={setQuery}
        style={ui.input}
      />
      {filteredKinds.length ? filteredKinds.map(row => generations.has(row.kind)
        ? <Pressable key={row.kind} accessibilityRole="button" onPress={() => setSelected(row)}><Text style={styles.action}>{row.title}</Text></Pressable>
        : <Text key={row.kind}>{row.title} için uygulamanın yeni sürümü gerekiyor.</Text>)
      : <Text style={ui.muted}>Şu anda açık bir yorum türü yok.</Text>}
    </>}
  </View>;
}
const styles=StyleSheet.create({
  panel:{marginTop:8,borderRadius:22,backgroundColor:palette.surface,borderTopWidth:4,borderTopColor:palette.accentBar,padding:20,gap:12},
  heading:{fontSize:24,fontWeight:'600',color:palette.ink},
  action:{minHeight:48,paddingVertical:12,color:palette.primary,fontSize:17,fontWeight:'600'},
  name:{fontSize:18,fontWeight:'600',color:palette.ink},
});
