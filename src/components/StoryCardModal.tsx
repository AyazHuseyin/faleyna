import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Image,
  Modal,
  NativeModules,
  Platform,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';
import SelectedCardsStrip from './SelectedCardsStrip';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const CARD_W = Math.min(320, Math.round(SCREEN_W * 0.78), Math.round((SCREEN_H * 0.66) * (9 / 16)));
const CARD_H = Math.round(CARD_W * (16 / 9));

const PURPLE = '#5f3d9f';
const GOLD = '#e7a96a';
const appLogo = require('../assets/images/logo2.webp');

export type StoryCardData =
  | {
      variant: 'compat';
      signA: string;
      signB: string;
      score: number;
      summary: string;
    }
  | {
      variant: 'bigthree';
      sunSign: string;
      sunDegree: number;
      moonSign: string;
      moonDegree: number;
      risingSign: string | null;
      risingDegree: number | null;
    }
  | {
      variant: 'dailycard';
      title: string;
      motto?: string;
      message: string;
    }
  | {
      variant: 'reading';
      fortuneType: string;
      advisorName: string;
      kind?: string;
      cards?: string[];
      excerpt: string;
    };

type Props = {
  visible: boolean;
  onClose: () => void;
  data: StoryCardData | null;
};

function todayTr(): string {
  try {
    return new Date().toLocaleDateString('tr-TR', { day: '2-digit', month: 'long', year: 'numeric' });
  } catch {
    return '';
  }
}

export default function StoryCardModal({ visible, onClose, data }: Props) {
  const shotRef = useRef<View>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!data) return null;

  const buildTextFallback = () => {
    if (data.variant === 'compat') {
      return `${data.signA} ✦ ${data.signB} • Bugünkü Uyumumuz: %${data.score}\n\n${data.summary}\n\n#faleyna`;
    }
    if (data.variant === 'bigthree') {
      return `Büyük Üçlüm ✦\n☀️ Güneş: ${data.sunSign} (${data.sunDegree}°)\n🌙 Ay: ${data.moonSign} (${data.moonDegree}°)\n⬆️ Yükselen: ${data.risingSign ? `${data.risingSign} (${data.risingDegree}°)` : 'Bilinmiyor'}\n\n#faleyna`;
    }
    if (data.variant === 'dailycard') {
      return `${data.title}${data.motto ? `\n“${data.motto}”` : ''}\n\n${data.message}\n\n#faleyna`;
    }
    return `${data.fortuneType} • ${data.advisorName}\n\n${data.excerpt}\n\n#faleyna`;
  };

  const handleSaveStory = async () => {
    if (!shotRef.current || saving) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const uri = await captureRef(shotRef.current, {
        format: 'png',
        quality: 1,
        width: 1080,
        height: 1920,
        result: 'tmpfile',
      });
      if (NativeModules.FaleynaMedia?.saveImageToGallery) {
        await NativeModules.FaleynaMedia.saveImageToGallery(uri);
        setStatusMsg('9:16 Story kartı galeriye kaydedildi! Instagram veya WhatsApp Hikayende paylaşabilirsin.');
      } else {
        await Share.share({ url: uri, title: 'Faleyna Story Kartı', message: buildTextFallback() });
      }
    } catch {
      setStatusMsg('Görsel kaydedilemedi. Metin olarak paylaşmayı deneyebilirsin.');
    } finally {
      setSaving(false);
    }
  };

  const handleShareText = async () => {
    try {
      await Share.share({ title: 'Faleyna', message: buildTextFallback() });
    } catch {}
  };

  const shortExcerpt = (s: string, maxLen: number) => {
    const clean = s.replace(/\s+/g, ' ').trim();
    return clean.length > maxLen ? `${clean.slice(0, maxLen - 1).trim()}…` : clean;
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.topBar}>
            <Text style={styles.sheetTitle}>Story Kartı (9:16)</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* 9:16 Yakalanacak Görsel Kart */}
          <View ref={shotRef} collapsable={false} style={[styles.storyCard, { width: CARD_W, height: CARD_H }]}>
            <View style={styles.glowTop} pointerEvents="none" />
            <View style={styles.glowBottom} pointerEvents="none" />
            <View style={styles.innerFrame}>
              {/* Marka Başlığı */}
              <View style={styles.brandHeader}>
                <Image source={appLogo} style={styles.brandLogo} />
                <Text style={styles.brandName}>Faleyna</Text>
                <Text style={styles.datePill}>{todayTr()}</Text>
              </View>

              {/* İçerik */}
              <View style={styles.centerBody}>
                {data.variant === 'compat' && (
                  <>
                    <Text style={styles.kicker}>GÜNLÜK BURÇ UYUMU</Text>
                    <Text style={styles.pairTitle}>
                      {data.signA} ✦ {data.signB}
                    </Text>
                    <View style={styles.scoreRing}>
                      <Text style={styles.scoreValue}>%{data.score}</Text>
                      <Text style={styles.scoreSub}>KOZMİK UYUM</Text>
                    </View>
                    <Text style={styles.quoteText}>{shortExcerpt(data.summary, 240)}</Text>
                  </>
                )}

                {data.variant === 'bigthree' && (
                  <>
                    <Text style={styles.kicker}>KOZMİK KİMLİK KARTI</Text>
                    <Text style={styles.heroHeading}>Büyük Üçlüm</Text>
                    <View style={styles.tripleStack}>
                      <View style={styles.tripleRow}>
                        <Text style={styles.tripleEmoji}>☀️</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.tripleLabel}>Güneş Burcum</Text>
                          <Text style={styles.tripleVal}>
                            {data.sunSign} · {data.sunDegree}°
                          </Text>
                        </View>
                      </View>
                      <View style={styles.tripleRow}>
                        <Text style={styles.tripleEmoji}>🌙</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.tripleLabel}>Ay Burcum</Text>
                          <Text style={styles.tripleVal}>
                            {data.moonSign} · {data.moonDegree}°
                          </Text>
                        </View>
                      </View>
                      <View style={styles.tripleRow}>
                        <Text style={styles.tripleEmoji}>⬆️</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.tripleLabel}>Yükselen Burcum</Text>
                          <Text style={styles.tripleVal}>
                            {data.risingSign ? `${data.risingSign} · ${data.risingDegree}°` : 'Saat Bilinmiyor'}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </>
                )}

                {data.variant === 'dailycard' && (
                  <>
                    <Text style={styles.kicker}>GÜNÜN REHBER KARTI</Text>
                    <Text style={styles.heroHeading}>{data.title}</Text>
                    {!!data.motto && (
                      <View style={styles.mottoPill}>
                        <Text style={styles.mottoText}>“{data.motto}”</Text>
                      </View>
                    )}
                    <Text style={styles.quoteText}>{shortExcerpt(data.message, 250)}</Text>
                  </>
                )}

                {data.variant === 'reading' && (
                  <>
                    <Text style={styles.kicker}>{data.fortuneType.toUpperCase()}</Text>
                    <Text style={styles.advisorLine}>{data.advisorName}</Text>
                    {Array.isArray(data.cards) && data.cards.length > 0 && (
                      <SelectedCardsStrip kind={data.kind} cards={data.cards.slice(0, 3)} compact />
                    )}
                    <Text style={styles.quoteText}>{shortExcerpt(data.excerpt, data.cards?.length ? 190 : 280)}</Text>
                  </>
                )}
              </View>

              {/* Alt İmza */}
              <View style={styles.storyFooter}>
                <Text style={styles.footerTag}>✦ faleyna.com ✦</Text>
              </View>
            </View>
          </View>

          {!!statusMsg && <Text style={styles.statusText}>{statusMsg}</Text>}

          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveStory} disabled={saving}>
              {saving ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.primaryBtnText}>Galeriye Kaydet (Story)</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryBtn} onPress={handleShareText}>
              <Text style={styles.secondaryBtnText}>Metin Paylaş</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 6, 24, 0.84)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  sheet: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 380,
  },
  topBar: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 6,
  },
  sheetTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  closeBtn: { paddingHorizontal: 10, paddingVertical: 4 },
  closeText: { color: '#fff', fontSize: 20, fontWeight: '700' },
  storyCard: {
    backgroundColor: '#1d0d3a',
    borderRadius: 22,
    overflow: 'hidden',
    padding: 12,
    borderWidth: 1.5,
    borderColor: GOLD,
    elevation: 8,
  },
  glowTop: {
    position: 'absolute',
    top: -60,
    right: -40,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(138, 92, 214, 0.34)',
  },
  glowBottom: {
    position: 'absolute',
    bottom: -70,
    left: -50,
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: 'rgba(231, 169, 106, 0.20)',
  },
  innerFrame: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(231, 169, 106, 0.45)',
    padding: 16,
    justifyContent: 'space-between',
  },
  brandHeader: { alignItems: 'center', gap: 4 },
  brandLogo: { width: 38, height: 38, borderRadius: 12 },
  brandName: { color: '#FFE4BC', fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  datePill: {
    color: '#D8C8F2',
    fontSize: 10.5,
    fontWeight: '600',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 99,
  },
  centerBody: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10, paddingVertical: 8 },
  kicker: { color: GOLD, fontSize: 10.5, fontWeight: '800', letterSpacing: 1.4, textAlign: 'center' },
  pairTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '800', textAlign: 'center' },
  heroHeading: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  advisorLine: { color: '#F5E4FF', fontSize: 15, fontWeight: '700', textAlign: 'center' },
  scoreRing: {
    width: 118,
    height: 118,
    borderRadius: 59,
    borderWidth: 3,
    borderColor: GOLD,
    backgroundColor: 'rgba(95, 61, 159, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  scoreValue: { color: '#FFE4BC', fontSize: 32, fontWeight: '900' },
  scoreSub: { color: '#E8D9FF', fontSize: 9, fontWeight: '700', letterSpacing: 1 },
  quoteText: {
    color: '#F5EEFF',
    fontSize: 12.5,
    lineHeight: 18.5,
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  tripleStack: { width: '100%', gap: 9, marginTop: 6 },
  tripleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(231,169,106,0.35)',
  },
  tripleEmoji: { fontSize: 20 },
  tripleLabel: { color: '#D8C8F2', fontSize: 10.5, fontWeight: '600' },
  tripleVal: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  mottoPill: {
    backgroundColor: 'rgba(231, 169, 106, 0.18)',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(231, 169, 106, 0.5)',
  },
  mottoText: { color: '#FFE4BC', fontSize: 12.5, fontWeight: '700', textAlign: 'center', fontStyle: 'italic' },
  storyFooter: { alignItems: 'center', paddingTop: 6 },
  footerTag: { color: '#CBB8E8', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  statusText: {
    color: '#FFE4BC',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 10,
    paddingHorizontal: 10,
    fontWeight: '600',
  },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 12, width: '100%' },
  primaryBtn: {
    flex: 1.4,
    backgroundColor: PURPLE,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: GOLD,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13.5 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: GOLD,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13.5 },
});
