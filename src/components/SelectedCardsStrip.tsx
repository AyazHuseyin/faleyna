import React from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { resolveAvatar } from '../utils/avatarResolver';
import { KATINA_CARDS } from '../assets/katinaCards';
import { ANGEL_CARDS } from '../assets/angelCards';
import PlayingCard, { playingCardName } from './PlayingCard';

const PURPLE = '#5f3d9f';
const YELLOW = '#e7a96a';

const TAROT_TR_WORDS: Record<string, string> = {
  tilsim: 'Tılsım',
  kilic: 'Kılıç',
  kupa: 'Kupa',
  degnek: 'Değnek',
  asi: 'Ası',
  ikilisi: 'İkilisi',
  uclusu: 'Üçlüsü',
  dortlusu: 'Dörtlüsü',
  beslisi: 'Beşlisi',
  altilisi: 'Altılısı',
  yedilisi: 'Yedilisi',
  sekizlisi: 'Sekizlisi',
  dokuzlusu: 'Dokuzlusu',
  onlusu: 'Onlusu',
  usagi: 'Uşağı',
  prensi: 'Prensi',
  sovalyesi: 'Şövalyesi',
  kralicesi: 'Kraliçesi',
  krali: 'Kralı',
  iki: 'İki',
  uc: 'Üç',
  dort: 'Dört',
  bes: 'Beş',
  alti: 'Altı',
  yedi: 'Yedi',
  sekiz: 'Sekiz',
  dokuz: 'Dokuz',
  on: 'On',
  dunya: 'Dünya',
  yargi: 'Yargı',
  gunes: 'Güneş',
  ay: 'Ay',
  yildiz: 'Yıldız',
  kule: 'Kule',
  seytan: 'Şeytan',
  denge: 'Denge',
  olum: 'Ölüm',
  asilan: 'Asılan',
  adam: 'Adam',
  adalet: 'Adalet',
  kader: 'Kader',
  carki: 'Çarkı',
  ermis: 'Ermiş',
  guc: 'Güç',
  savas: 'Savaş',
  arabasi: 'Arabası',
  asiklar: 'Aşıklar',
  basrahip: 'Başrahip',
  imparator: 'İmparator',
  imparatorice: 'İmparatoriçe',
  bas: 'Baş',
  rahibe: 'Rahibe',
  buyucu: 'Büyücü',
  aptal: 'Aptal',
};

export function formatTarotCardLabel(code: string): string {
  if (!code) return 'Kart';
  const stripped = code.replace(/\.png$/i, '').replace(/^\d+-/, '').replace(/^the_fool-/, '');
  return stripped
    .split('_')
    .filter(Boolean)
    .map(w => TAROT_TR_WORDS[w.toLowerCase()] || (w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

export function resolveCardDisplay(kind: string | undefined, code: string): { label: string; image?: any; isPlayingCard?: boolean } {
  const k = (kind || '').toLowerCase();
  if (k === 'katina') {
    const entry = KATINA_CARDS[code];
    if (entry) return { label: entry.name, image: entry.image };
    const tail = code.split('-').pop() || code;
    return { label: tail.charAt(0).toUpperCase() + tail.slice(1), image: resolveAvatar('katina.png') };
  }
  if (k === 'angel') {
    const entry = ANGEL_CARDS[code];
    if (entry) return { label: entry.name, image: entry.image };
    const tail = code.split('-').pop() || code;
    return { label: tail.charAt(0).toUpperCase() + tail.slice(1), image: resolveAvatar('angel.png') };
  }
  if (k === 'iskambil') {
    return { label: playingCardName(code), isPlayingCard: true };
  }
  // Tarot default
  const key = code.endsWith('.png') ? code : `${code}.png`;
  return { label: formatTarotCardLabel(code), image: resolveAvatar(key) };
}

type Props = {
  kind?: string;
  cards?: string[];
  compact?: boolean;
};

export default function SelectedCardsStrip({ kind, cards, compact = false }: Props) {
  const k = (kind || '').toLowerCase();
  const list = Array.isArray(cards) ? cards.filter(Boolean) : [];

  if (list.length > 0 && (k === 'tarot' || k === 'katina' || k === 'iskambil' || k === 'angel')) {
    const cardW = compact ? 64 : list.length > 3 ? 76 : 86;
    const cardH = compact ? 98 : list.length > 3 ? 116 : 132;
    return (
      <View style={[styles.wrap, compact && styles.wrapCompact]}>
        {!compact && <Text style={styles.sectionHeading}>Seçtiğin Kartlar</Text>}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.row, list.length <= 3 && styles.rowCentered]}
        >
          {list.map((code, idx) => {
            const info = resolveCardDisplay(k, code);
            return (
              <View key={`${code}_${idx}`} style={[styles.cardItem, { width: cardW + 8 }]}>
                <View style={[styles.posBadge, compact && styles.posBadgeCompact]}>
                  <Text style={styles.posText}>{idx + 1}</Text>
                </View>
                {info.isPlayingCard ? (
                  <View style={[styles.playingWrap, { width: cardW, height: cardH }]}>
                    <PlayingCard id={code} compact={compact} />
                  </View>
                ) : (
                  <Image
                    source={info.image}
                    style={[styles.cardImg, { width: cardW, height: cardH }]}
                    resizeMode="cover"
                  />
                )}
                <Text style={[styles.cardLabel, compact && styles.cardLabelCompact]} numberOfLines={2}>
                  {info.label}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      </View>
    );
  }

  if (!compact && (k === 'coffee' || k === 'palm')) {
    const icon = k === 'coffee' ? resolveAvatar('kahve.png') : resolveAvatar('palm.png');
    const caption =
      k === 'coffee'
        ? 'Fincan ve tabak fotoğrafların üzerinden yorumlandı • Görseller gizlilik gereği silindi.'
        : 'Avuç içi çizgilerin üzerinden yorumlandı • Fotoğraf gizlilik gereği silindi.';
    return (
      <View style={styles.visualBadge}>
        <Image source={icon} style={styles.visualIcon} resizeMode="cover" />
        <Text style={styles.visualText}>{caption}</Text>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#E7DBFA',
  },
  wrapCompact: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    paddingVertical: 4,
    paddingHorizontal: 0,
    marginBottom: 8,
  },
  sectionHeading: {
    fontSize: 12.5,
    fontWeight: '700',
    color: PURPLE,
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 4,
  },
  rowCentered: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  cardItem: {
    alignItems: 'center',
    position: 'relative',
  },
  posBadge: {
    position: 'absolute',
    top: -4,
    right: 0,
    zIndex: 3,
    backgroundColor: YELLOW,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  posBadgeCompact: {
    width: 17,
    height: 17,
    borderRadius: 8.5,
  },
  posText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  cardImg: {
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#D8C8F2',
    backgroundColor: '#251442',
  },
  playingWrap: {
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#D8C8F2',
  },
  cardLabel: {
    marginTop: 5,
    fontSize: 11,
    fontWeight: '700',
    color: '#351a75',
    textAlign: 'center',
    lineHeight: 14,
  },
  cardLabelCompact: {
    color: '#F6E8FF',
    fontSize: 10,
  },
  visualBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E7DBFA',
  },
  visualIcon: {
    width: 40,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E7A96A',
  },
  visualText: {
    flex: 1,
    fontSize: 11.5,
    color: '#4c3b66',
    lineHeight: 16,
    fontWeight: '600',
  },
});
