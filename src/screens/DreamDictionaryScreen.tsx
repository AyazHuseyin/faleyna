import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Layout from '../components/Layout';
import fortuneService from '../services/fortuneService';
import { RootStackParamList } from '../types/navigation';

export default function DreamDictionaryScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Array<{ slug: string; title: string; summary: string }>>([]);

  useEffect(() => {
    const t = setTimeout(() => {
      fortuneService.searchDreamSymbols(query).then(setItems).catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <View style={{ flex: 1 }}>
      <Layout showHeader showFooter>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Ücretsiz Rüya Sembol Sözlüğü</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Sembol ara... (örn. yılan, su, diş, altın)"
            placeholderTextColor="rgba(255,255,255,0.45)"
            style={styles.searchInput}
          />

          <TouchableOpacity
            style={styles.ctaBanner}
            onPress={() => navigation.navigate('Commentator', { fortuneName: 'Rüya Yorumu' })}
          >
            <Text style={styles.ctaText}>Rüyanı tüm detaylarıyla yorumlat (25 Ametist) →</Text>
          </TouchableOpacity>

          {items.map(item => (
            <View key={item.slug} style={styles.card}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardBody}>{item.summary}</Text>
            </View>
          ))}
        </ScrollView>
      </Layout>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 20, fontWeight: '700', color: '#ebd38a', textAlign: 'center', marginBottom: 12 },
  searchInput: {
    backgroundColor: 'rgba(49, 11, 76, 0.9)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: '#fff',
    borderWidth: 1,
    borderColor: 'rgba(235, 211, 138, 0.35)',
    marginBottom: 12,
  },
  ctaBanner: {
    backgroundColor: '#e7a96a',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    marginBottom: 14,
  },
  ctaText: { color: '#2b1042', fontWeight: '700', fontSize: 13 },
  card: {
    backgroundColor: 'rgba(49, 11, 76, 0.85)',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(235, 211, 138, 0.25)',
  },
  cardTitle: { color: '#ebd38a', fontSize: 15, fontWeight: '700', marginBottom: 4 },
  cardBody: { color: '#f3e8ff', fontSize: 13, lineHeight: 19 },
});
