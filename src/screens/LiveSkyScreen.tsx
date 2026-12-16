import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
} from 'react-native';
import Svg, { Circle, Line, Text as SvgText, Defs, RadialGradient, Stop, Path } from 'react-native-svg';
import ViewShot from 'react-native-view-shot';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Layout from '../components/Layout';
import SharePopup from '../components/SharePopup';
import Loader from '../components/Loader';
import fortuneService from '../services/fortuneService';
import api from '../services/api';
import { useIstanbulDay } from '../utils/istanbulDay';
import { getProfile } from '../services/userService';
import { zodiacNameFromSlug, zodiacSlugFromDate } from '../utils/zodiacFromDate';
import { RootStackParamList } from '../types/navigation';
import SkyExplorer from './SkyExplorer';
import SkySourcesModal from '../components/SkySourcesModal';
import eventBus from '../utils/eventBus';

const PURPLE = '#5f3d9f';
const YELLOW = '#e7a96a';
const ZODIAC_GLYPHS = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];
const PLANET_COLORS: Record<string, string> = {
  Sun: '#ffd166',
  Moon: '#f8fafc',
  Mercury: '#93c5fd',
  Venus: '#f9a8d4',
  Mars: '#fb7185',
  Jupiter: '#fdba74',
  Saturn: '#fde68a',
};
const PLANET_GLYPHS: Record<string, string> = {
  Sun: '☉',
  Moon: '☽',
  Mercury: '☿',
  Venus: '♀',
  Mars: '♂',
  Jupiter: '♃',
  Saturn: '♄',
};

type SkyPlanet = {
  body: string;
  bodyTr: string;
  longitude: number;
  sign: string;
  degree: number;
  retrograde: boolean;
  note: string;
};

type SkyData = {
  day: string;
  moonPhaseName: string;
  moonIllumination: number;
  moonPhaseAngle: number;
  daysToFullMoon: number;
  daysToNewMoon: number;
  moonSign: string;
  sunSign: string;
  mercuryRetrograde: boolean;
  summary: string;
  scores: { love: number; career: number; intuition: number; communication: number };
  planets: SkyPlanet[];
};

export default function LiveSkyScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const shotRef = useRef<any>(null);
  const [sky, setSky] = useState<SkyData | null>(null);
  const [selectedPlanet, setSelectedPlanet] = useState<SkyPlanet | null>(null);
  const istanbulDay = useIstanbulDay();
  const [dailySignMessage, setDailySignMessage] = useState('');
  const [userSignTr, setUserSignTr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [exploring, setExploring] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [calendarUnreadCount, setCalendarUnreadCount] = useState<number>(0);

  const refreshCalendarUnread = useCallback(() => {
    fortuneService.getAstrologyCalendarUnreadCount().then(setCalendarUnreadCount).catch(() => {});
  }, []);

  useEffect(() => {
    eventBus.on('calendarUnreadRefresh', refreshCalendarUnread);
    return () => {
      eventBus.off('calendarUnreadRefresh', refreshCalendarUnread);
    };
  }, [refreshCalendarUnread]);

  useFocusEffect(
    useCallback(() => {
      refreshCalendarUnread();
    }, [refreshCalendarUnread])
  );

  useEffect(() => {
    let active = true;
    setDailySignMessage('');
    Promise.all([
      fortuneService.getLiveSky().catch(() => null),
      getProfile().catch(() => null),
    ]).then(([data, profile]) => {
      if (!active) return;
      if (data) {
        setSky(data);
        if (data?.planets?.length) setSelectedPlanet(data.planets[1] || data.planets[0]);
      }
      const slug = zodiacSlugFromDate(profile?.birthDate);
      if (slug) {
        setUserSignTr(zodiacNameFromSlug(slug));
        api.get('/daily/sky/interpretation', { params: { sign: slug, body: 'Sun' }, timeout: 25000 })
          .then(response => { if (active) setDailySignMessage(response.data.message); })
          .catch(() => { if (active) setDailySignMessage('Günlük yorum şu anda alınamadı. Daha sonra tekrar deneyebilirsin.'); });
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [istanbulDay]);

  const handleShare = () => { if (sky) setShowShare(true); };

  const renderEnergyBar = (label: string, val: number, color: string) => (
    <View style={styles.barWrap} key={label}>
      <View style={styles.barHeader}>
        <Text style={styles.barLabel}>{label}</Text>
        <Text style={styles.barScore}>{val}/10</Text>
      </View>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${Math.min(100, val * 10)}%`, backgroundColor: color }]} />
      </View>
    </View>
  );

  const cx = 148;
  const cy = 148;
  const outerR = 132;
  const innerR = 98;
  const orbitR = 76;

  return (
    <View style={{ flex: 1 }}>
      <Modal visible={exploring} animationType="slide" onRequestClose={() => setExploring(false)}>
        {exploring && <SkyExplorer onClose={() => setExploring(false)} />}
      </Modal>
      <Layout showHeader showFooter>
        <ScrollView contentContainerStyle={styles.container}>
          <ViewShot ref={shotRef} options={{ format: 'png', quality: 0.9 }}>
            {/* Kabartmalı eski sayfa başlığı */}
            <View style={styles.titleBox}>
              <View style={styles.headerRow}>
                <Text style={styles.screenTitle}>Canlı Gökyüzü</Text>
                <TouchableOpacity style={styles.shareBtn} onPress={handleShare}>
                  <Text style={styles.shareBtnText}>Paylaş</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.exploreButtonWrap}>
              <TouchableOpacity
                onPress={() => navigation.navigate('AstrologyCalendar')}
                style={[styles.exploreButton, { marginBottom: 0 }]}
              >
                <Text style={styles.exploreIcon}>✦</Text>
                <View style={styles.exploreCopy}><Text style={styles.exploreTitle}>Kişisel Astroloji Takvimi</Text><Text style={styles.exploreSubtitle}>Doğum haritana özel 7 günlük yorum</Text></View>
                <Text style={styles.exploreArrow}>›</Text>
              </TouchableOpacity>
              {calendarUnreadCount > 0 && (
                <View style={styles.unreadBadge} pointerEvents="none">
                  <Text style={styles.unreadBadgeText}>
                    {calendarUnreadCount > 99 ? '99+' : String(calendarUnreadCount)}
                  </Text>
                </View>
              )}
            </View>
            <TouchableOpacity onPress={() => setExploring(true)} style={styles.exploreButton} accessibilityRole="button">
              <Text style={styles.exploreIcon}>✦</Text>
              <View style={styles.exploreCopy}>
                <Text style={styles.exploreTitle}>Gökyüzünü 360° Keşfet</Text>
                <Text style={styles.exploreSubtitle}>Telefonunu göğe çevir, evreni keşfet</Text>
              </View>
              <Text style={styles.exploreArrow}>›</Text>
            </TouchableOpacity>

            {sky && (
              <>
                <View style={styles.wheelCard}>
                  <Svg width={296} height={296} viewBox="0 0 296 296">
                    <Defs>
                      <RadialGradient id="skyBg" cx="50%" cy="50%" r="50%">
                        <Stop offset="0%" stopColor="#4c2882" stopOpacity="1" />
                        <Stop offset="65%" stopColor="#2c1254" stopOpacity="1" />
                        <Stop offset="100%" stopColor="#190833" stopOpacity="1" />
                      </RadialGradient>
                      <RadialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
                        <Stop offset="0%" stopColor="#fde68a" stopOpacity="0.6" />
                        <Stop offset="100%" stopColor="#310b4c" stopOpacity="0" />
                      </RadialGradient>
                    </Defs>

                    <Circle cx={cx} cy={cy} r={outerR} fill="url(#skyBg)" stroke="#ebd38a" strokeWidth={2.5} />
                    <Circle cx={cx} cy={cy} r={54} fill="url(#moonGlow)" />
                    <Circle cx={cx} cy={cy} r={innerR} stroke="#ebd38a" strokeWidth={1.5} fill="none" />
                    <Circle cx={cx} cy={cy} r={orbitR} stroke="rgba(255,255,255,0.38)" strokeWidth={1.2} strokeDasharray="4,4" fill="none" />

                    {ZODIAC_GLYPHS.map((glyph, i) => {
                      const a1 = ((i * 30 - 90) * Math.PI) / 180;
                      const aMid = (((i * 30 + 15) - 90) * Math.PI) / 180;
                      const x1 = cx + innerR * Math.cos(a1);
                      const y1 = cy + innerR * Math.sin(a1);
                      const x2 = cx + outerR * Math.cos(a1);
                      const y2 = cy + outerR * Math.sin(a1);
                      const gx = cx + ((innerR + outerR) / 2) * Math.cos(aMid);
                      const gy = cy + ((innerR + outerR) / 2) * Math.sin(aMid) + 5;
                      return (
                        <React.Fragment key={i}>
                          <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(235,211,138,0.55)" strokeWidth={1.2} />
                          <SvgText x={gx} y={gy} fill="#fff3c4" fontSize={15} fontWeight="bold" textAnchor="middle">
                            {glyph}
                          </SvgText>
                        </React.Fragment>
                      );
                    })}

                    <Circle cx={cx} cy={cy} r={30} fill="#f5efe2" stroke="#ebd38a" strokeWidth={2} />
                    {sky.moonIllumination < 95 && (
                      <Path
                        d={`M ${cx} ${cy - 30} A 30 30 0 1 0 ${cx} ${cy + 30} A ${Math.max(2, Math.abs(30 * (1 - sky.moonIllumination / 50)))} 30 0 1 ${sky.moonIllumination > 50 ? 1 : 0} ${cx} ${cy - 30}`}
                        fill="rgba(25, 10, 48, 0.85)"
                      />
                    )}

                    {sky.planets.map(p => {
                      const rad = ((p.longitude - 90) * Math.PI) / 180;
                      const px = cx + orbitR * Math.cos(rad);
                      const py = cy + orbitR * Math.sin(rad);
                      const isSel = selectedPlanet?.body === p.body;
                      const color = PLANET_COLORS[p.body] || '#ebd38a';
                      return (
                        <React.Fragment key={p.body}>
                          <Circle
                            cx={px}
                            cy={py}
                            r={isSel ? 13 : 10}
                            fill={color}
                            stroke={isSel ? '#ffffff' : '#1b092c'}
                            strokeWidth={isSel ? 2.5 : 1.5}
                            onPress={() => setSelectedPlanet(p)}
                          />
                          <SvgText
                            x={px}
                            y={py + 4}
                            fill="#1b092c"
                            fontSize={11}
                            fontWeight="bold"
                            textAnchor="middle"
                            onPress={() => setSelectedPlanet(p)}
                          >
                            {PLANET_GLYPHS[p.body] || '•'}
                          </SvgText>
                        </React.Fragment>
                      );
                    })}
                  </Svg>

                  <View style={styles.moonBadge}>
                    <Text style={styles.moonCaption}>
                      {sky.moonPhaseName} • %{sky.moonIllumination} Aydınlık
                    </Text>
                  </View>
                </View>

                {/* Status Pills (High contrast) */}
                <View style={styles.pillsRow}>
                  <View style={styles.pill}><Text style={styles.pillText}>Ay: {sky.moonSign}</Text></View>
                  <View style={styles.pill}><Text style={styles.pillText}>Güneş: {sky.sunSign}</Text></View>
                  <View style={[styles.pill, sky.mercuryRetrograde ? styles.retroActive : styles.retroCalm]}>
                    <Text style={styles.pillText}>
                      {sky.mercuryRetrograde ? 'Merkür Retrosu Aktif' : 'Merkür Düz Seyirde'}
                    </Text>
                  </View>
                </View>

                {/* Kişisel Doğum Tarihi Bağlantısı */}
                <View style={styles.whiteCard}>
                  <Text style={styles.cardTitle}>
                    {userSignTr ? `Senin Burcun (${userSignTr}) İçin Bugün` : 'Sana Özel Gökyüzü Etkisi'}
                  </Text>
                  {userSignTr ? (
                    <Text style={styles.cardBody}>
                      {dailySignMessage || 'Günlük yorum hazırlanıyor…'}
                    </Text>
                  ) : (
                    <>
                      <Text style={styles.cardBody}>
                        Profilinde doğum tarihin kayıtlı değil. Doğum tarihini kaydederek bugünkü gökyüzünün burcuna özel etkisini burada görebilirsin.
                      </Text>
                      <TouchableOpacity style={styles.ctaBtn} onPress={() => navigation.navigate('Profile')}>
                        <Text style={styles.ctaText}>Profilinden Doğum Tarihini Gir</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>

                {/* Selected Planet Tap Selector */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.planetStrip}>
                  {sky.planets.map(p => {
                    const active = selectedPlanet?.body === p.body;
                    return (
                      <TouchableOpacity
                        key={p.body}
                        style={[styles.planetChip, active && styles.planetChipActive]}
                        onPress={() => setSelectedPlanet(p)}
                      >
                        <Text style={[styles.planetChipText, active && { color: '#fff' }]}>
                          {PLANET_GLYPHS[p.body]} {p.bodyTr} ({p.sign})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {selectedPlanet && (
                  <View style={styles.whiteCard}>
                    <Text style={styles.cardTitle}>
                      {PLANET_GLYPHS[selectedPlanet.body]} {selectedPlanet.bodyTr} • {selectedPlanet.sign} {selectedPlanet.degree}°
                      {selectedPlanet.retrograde ? ' (Retro)' : ''}
                    </Text>
                    <Text style={styles.cardBody}>{selectedPlanet.note}</Text>
                  </View>
                )}

                {/* Cosmic Energy Bars */}
                <View style={styles.whiteCard}>
                  <Text style={styles.cardTitle}>Günün Kozmik Enerjisi</Text>
                  <Text style={[styles.cardBody, { marginBottom: 12 }]}>{sky.summary}</Text>
                  {renderEnergyBar('Aşk & Çekim', sky.scores.love, '#ec4899')}
                  {renderEnergyBar('Kariyer & Para', sky.scores.career, '#e7a96a')}
                  {renderEnergyBar('Sezgi & Ruh Hali', sky.scores.intuition, '#7c3aed')}
                  {renderEnergyBar('İletişim & Dikkat', sky.scores.communication, '#3b82f6')}
                </View>

                {/* Upcoming Events & Funnel CTA */}
                <View style={styles.whiteCard}>
                  <Text style={styles.cardTitle}>Yaklaşan Gökyüzü Olayları</Text>
                  <Text style={styles.cardBody}>
                    • Dolunay’a {sky.daysToFullMoon} gün kaldı{'\n'}
                    • Yeniay’a {sky.daysToNewMoon} gün kaldı
                  </Text>
                  <TouchableOpacity
                    style={styles.ctaBtn}
                    onPress={() => navigation.navigate('Commentator', { fortuneName: 'Yeniay & Dolunay' })}
                  >
                    <Text style={styles.ctaText}>Haritana Etkisini Gör</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </ViewShot>
          <TouchableOpacity style={styles.sourcesLinkWrap} onPress={() => setSourcesOpen(true)}>
            <Text style={styles.sourcesLinkText}>Gökyüzü veri kaynakları ve lisanslar</Text>
          </TouchableOpacity>
        </ScrollView>
      </Layout>
      <Loader visible={loading} />
      <SkySourcesModal visible={sourcesOpen} onClose={() => setSourcesOpen(false)} />
      <SharePopup visible={showShare} onClose={() => setShowShare(false)} title={`Canlı Gökyüzü · ${sky?.day || ''}`} text={sky ? `${sky.moonPhaseName} (%${sky.moonIllumination}) • Ay: ${sky.moonSign} • Güneş: ${sky.sunSign}\nAşk: ${sky.scores.love}/10 • Kariyer: ${sky.scores.career}/10 • Sezgi: ${sky.scores.intuition}/10\n\n${sky.summary}` : ''} />
    </View>
  );
}

const styles = StyleSheet.create({
  exploreButtonWrap: { position: 'relative', marginBottom: 16 },
  unreadBadge: {
    position: 'absolute',
    top: -6,
    right: -4,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: 11,
    backgroundColor: '#E53935',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    includeFontPadding: false,
    textAlign: 'center',
  },
  exploreButton: { backgroundColor: '#38205f', borderColor: '#a989da', borderWidth: 1, borderRadius: 18, marginBottom: 16, paddingVertical: 15, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', elevation: 4 },
  exploreIcon: { color: '#ffd78e', fontSize: 28, marginRight: 12 },
  exploreCopy: { flex: 1 },
  exploreTitle: { color: '#fff9ed', fontSize: 16, fontWeight: '800' },
  exploreSubtitle: { color: '#ded1ed', fontSize: 12, marginTop: 4 },
  exploreArrow: { color: '#ffd78e', fontSize: 32, marginLeft: 8 },
  container: { padding: 14, paddingBottom: 32 },
  titleBox: { backgroundColor: '#FAEFE6', borderRadius: 8, padding: 10, marginBottom: 12, elevation: 1 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  screenTitle: { flex: 1, fontSize: 18, fontWeight: 'bold', color: '#e7a96a', textAlign: 'center', marginLeft: 65 },
  shareBtn: {
    backgroundColor: '#F7DDC7',
    borderColor: '#E7A96A',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  shareBtnText: { color: '#85451E', fontWeight: '700', fontSize: 13 },
  wheelCard: { alignItems: 'center', marginBottom: 12 },
  moonBadge: {
    marginTop: 8,
    backgroundColor: PURPLE,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ebd38a',
  },
  moonCaption: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginBottom: 12 },
  pill: {
    backgroundColor: PURPLE,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#ebd38a',
  },
  retroActive: { backgroundColor: '#b91c1c', borderColor: '#fecaca' },
  retroCalm: { backgroundColor: '#4c2882', borderColor: '#ebd38a' },
  pillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  planetStrip: { marginBottom: 12 },
  planetChip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#D8C8F2',
  },
  planetChipActive: { backgroundColor: PURPLE, borderColor: PURPLE },
  planetChipText: { color: PURPLE, fontSize: 12, fontWeight: '700' },
  whiteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E7DBFA',
    elevation: 2,
  },
  cardTitle: { color: PURPLE, fontSize: 15, fontWeight: '700', marginBottom: 6 },
  cardBody: { color: '#3b2c52', fontSize: 13, lineHeight: 20 },
  barWrap: { marginBottom: 10 },
  barHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  barLabel: { color: '#3b2c52', fontSize: 13, fontWeight: '600' },
  barScore: { color: PURPLE, fontWeight: '700', fontSize: 13 },
  barTrack: { height: 8, borderRadius: 6, backgroundColor: '#EFE7FA', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 6 },
  ctaBtn: {
    marginTop: 12,
    backgroundColor: YELLOW,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  sourcesLinkWrap: { alignSelf: 'center', marginTop: 4, paddingVertical: 8, paddingHorizontal: 12 },
  sourcesLinkText: { color: '#7b6b94', fontSize: 11.5, textDecorationLine: 'underline' },
});
