import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Layout from '../components/Layout';
import fortuneService from '../services/fortuneService';
import { RootStackParamList } from '../types/navigation';

const PURPLE = '#5f3d9f';
const YELLOW = '#e7a96a';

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
          <View style={styles.titleBox}>
            <Text style={styles.title}>Rüya Sembol Sözlüğü</Text>
            <View style={styles.titleLine} />
            <Text style={styles.subtitle}>Gördüğün sembollerin anlamını ücretsiz ara ve keşfet.</Text>
          </View>

          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Sembol ara... (örn. yılan, su, diş, altın)"
            placeholderTextColor="#8b7aa8"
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
  subtitle: { fontSize: 13, color: '#4c3b66', textAlign: 'center' },
  searchInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#2b1042',
    borderWidth: 1,
    borderColor: '#D8C8F2',
    marginBottom: 12,
    fontSize: 14,
  },
  ctaBanner: {
    backgroundColor: YELLOW,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    alignItems: 'center',
    marginBottom: 14,
  },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 15,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E7DBFA',
    elevation: 1,
  },
  cardTitle: { color: PURPLE, fontSize: 15, fontWeight: '700', marginBottom: 4 },
  cardBody: { color: '#3b2c52', fontSize: 13, lineHeight: 20 },
});
