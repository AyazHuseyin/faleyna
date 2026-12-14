import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

const SUITS: Record<string, { symbol: string; name: string; color: string }> = {
  kupa: { symbol: '♥', name: 'Kupa', color: '#b32c45' },
  karo: { symbol: '♦', name: 'Karo', color: '#b32c45' },
  maca: { symbol: '♠', name: 'Maça', color: '#242333' },
  sinek: { symbol: '♣', name: 'Sinek', color: '#242333' },
};
const RANKS: Record<string, { mark: string; name: string }> = {
  asi: { mark: 'A', name: 'Ası' }, ikilisi: { mark: '2', name: 'İkilisi' },
  uclu: { mark: '3', name: 'Üçlüsü' }, dortlu: { mark: '4', name: 'Dörtlüsü' },
  besli: { mark: '5', name: 'Beşlisi' }, altilisi: { mark: '6', name: 'Altılısı' },
  yedilisi: { mark: '7', name: 'Yedilisi' }, sekizlisi: { mark: '8', name: 'Sekizlisi' },
  dokuzlusu: { mark: '9', name: 'Dokuzlusu' }, onlusu: { mark: '10', name: 'Onlusu' },
  valesi: { mark: 'J', name: 'Valesi' }, kizi: { mark: 'Q', name: 'Kızı' },
  papazi: { mark: 'K', name: 'Papazı' },
};

export function playingCardName(id: string): string {
  const [suit, rank] = id.replace(/^iskambil-/, '').split('_');
  return `${SUITS[suit]?.name ?? suit} ${RANKS[rank]?.name ?? rank}`;
}

export default function PlayingCard({ id, compact = false }: { id: string; compact?: boolean }) {
  const [suit, rank] = id.replace(/^iskambil-/, '').split('_');
  const cardSuit = SUITS[suit];
  const cardRank = RANKS[rank];
  if (!cardSuit || !cardRank) return null;
  const pipCount = Number(cardRank.mark);
  return (
    <View style={styles.card} accessible accessibilityLabel={playingCardName(id)}>
      <View style={styles.corner}>
        <Text style={[styles.rank, compact && styles.smallRank, { color: cardSuit.color }]}>{cardRank.mark}</Text>
        <Text style={[styles.cornerSuit, compact && styles.smallRank, { color: cardSuit.color }]}>{cardSuit.symbol}</Text>
      </View>
      {Number.isInteger(pipCount) && pipCount >= 2 ? (
        <View style={styles.pips}>
          {Array.from({ length: pipCount }, (_, index) => (
            <Text key={index} style={[styles.pip, compact && styles.smallPip, { color: cardSuit.color }]}>{cardSuit.symbol}</Text>
          ))}
        </View>
      ) : (
        <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.symbol, compact && styles.smallSymbol, { color: cardSuit.color }]}>{cardSuit.symbol}</Text>
      )}
      <View style={styles.bottomCorner}>
        <Text style={[styles.rank, compact && styles.smallRank, { color: cardSuit.color }]}>{cardRank.mark}</Text>
        <Text style={[styles.cornerSuit, compact && styles.smallRank, { color: cardSuit.color }]}>{cardSuit.symbol}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, width: '100%', height: '100%', backgroundColor: '#fffaf3', borderRadius: 7, borderWidth: 1, borderColor: '#e4d5c5', alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', top: 3, left: 5, alignItems: 'center' },
  bottomCorner: { position: 'absolute', bottom: 3, right: 5, alignItems: 'center', transform: [{ rotate: '180deg' }] },
  rank: { fontSize: 16, fontWeight: '800', lineHeight: 19 },
  cornerSuit: { fontSize: 14, lineHeight: 16 },
  symbol: { fontSize: 46, fontWeight: '700' },
  smallRank: { fontSize: 11, lineHeight: 12 },
  smallSymbol: { fontSize: 30 },
  pips: { width: '62%', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  pip: { width: '33%', textAlign: 'center', fontSize: 16, lineHeight: 19 },
  smallPip: { fontSize: 10, lineHeight: 12 },
});
