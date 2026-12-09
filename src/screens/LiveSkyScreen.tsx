import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Share,
} from 'react-native';
import Svg, { Circle, Line, Text as SvgText, Defs, RadialGradient, Stop, Path } from 'react-native-svg';
import ViewShot from 'react-native-view-shot';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import fortuneService from '../services/fortuneService';
import { RootStackParamList } from '../types/navigation';

const ZODIAC_GLYPHS = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];
const PLANET_COLORS: Record<string, string> = {
  Sun: '#ffd166',
  Moon: '#f5f3ff',
  Mercury: '#a5b4fc',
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
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fortuneService
      .getLiveSky()
      .then((data: SkyData) => {
        if (!active) return;
        setSky(data);
        if (data?.planets?.length) setSelectedPlanet(data.planets[1] || data.planets[0]);
      })
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const handleShare = async () => {
    if (!sky) return;
    try {
      await Share.share({
        message:
          `🌙 Faleyna Canlı Gökyüzü (${sky.day})\n` +
          `${sky.moonPhaseName} (%${sky.moonIllumination}) • Ay: ${sky.moonSign} • Güneş: ${sky.sunSign}\n` +
          `❤️ Aşk: ${sky.scores.love}/10 • 💼 Kariyer: ${sky.scores.career}/10 • 🔮 Sezgi: ${sky.scores.intuition}/10\n` +
          `${sky.summary}`,
      });
    } catch {}
  };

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

  const cx = 140;
  const cy = 140;
  const outerR = 124;
  const innerR = 92;
  const orbitR = 72;

  return (
    <View style={{ flex: 1 }}>
      <Layout showHeader showFooter>
        <ScrollView contentContainerStyle={styles.container}>
          <ViewShot ref={shotRef} options={{ format: 'png', quality: 0.9 }}>
            <View style={styles.headerRow}>
              <Text style={styles.screenTitle}>Canlı Gökyüzü</Text>
              <TouchableOpacity style={styles.shareBtn} onPress={handleShare}>
                <Text style={styles.shareBtnText}>Paylaş</Text>
              </TouchableOpacity>
            </View>

            {sky && (
              <>
                <View style={styles.wheelCard}>
                  <Svg width={280} height={280} viewBox="0 0 280 280">
                    <Defs>
                      <RadialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
                        <Stop offset="0%" stopColor="#ebd38a" stopOpacity="0.45" />
                        <Stop offset="100%" stopColor="#310b4c" stopOpacity="0" />
                      </RadialGradient>
                    </Defs>

                    <Circle cx={cx} cy={cy} r={48} fill="url(#moonGlow)" />
                    <Circle cx={cx} cy={cy} r={outerR} stroke="rgba(235,211,138,0.55)" strokeWidth={1.5} fill="rgba(22,8,42,0.75)" />
                    <Circle cx={cx} cy={cy} r={innerR} stroke="rgba(235,211,138,0.4)" strokeWidth={1} fill="none" />
                    <Circle cx={cx} cy={cy} r={orbitR} stroke="rgba(235,211,138,0.22)" strokeWidth={1} strokeDasharray="3,4" fill="none" />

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
                          <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(235,211,138,0.28)" strokeWidth={1} />
                          <SvgText x={gx} y={gy} fill="#ebd38a" fontSize={13} textAnchor="middle">
                            {glyph}
                          </SvgText>
                        </React.Fragment>
                      );
                    })}

                    {/* Center Moon Sphere */}
                    <Circle cx={cx} cy={cy} r={28} fill="#e8e2d5" stroke="#ebd38a" strokeWidth={1.5} />
                    {sky.moonIllumination < 95 && (
                      <Path
                        d={`M ${cx} ${cy - 28} A 28 28 0 1 0 ${cx} ${cy + 28} A ${Math.max(2, Math.abs(28 * (1 - sky.moonIllumination / 50)))} 28 0 1 ${sky.moonIllumination > 50 ? 1 : 0} ${cx} ${cy - 28}`}
                        fill="rgba(25, 11, 45, 0.85)"
                      />
                    )}

                    {/* Planets along orbital ring */}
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
                            r={isSel ? 11 : 8}
                            fill={color}
                            stroke={isSel ? '#ffffff' : '#310b4c'}
                            strokeWidth={isSel ? 2 : 1}
                            onPress={() => setSelectedPlanet(p)}
                          />
                          <SvgText
                            x={px}
                            y={py + 4}
                            fill="#1b092c"
                            fontSize={10}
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

                  <Text style={styles.moonCaption}>
                    {sky.moonPhaseName} • %{sky.moonIllumination} Aydınlık
                  </Text>
                </View>

                {/* Status Pills */}
                <View style={styles.pillsRow}>
                  <View style={styles.pill}><Text style={styles.pillText}>Ay: {sky.moonSign}</Text></View>
                  <View style={styles.pill}><Text style={styles.pillText}>Güneş: {sky.sunSign}</Text></View>
                  <View style={[styles.pill, sky.mercuryRetrograde ? styles.retroActive : styles.retroCalm]}>
                    <Text style={styles.pillText}>
                      {sky.mercuryRetrograde ? 'Merkür Retrosu Aktif' : 'Merkür Düz Seyirde'}
                    </Text>
                  </View>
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
                        <Text style={[styles.planetChipText, active && { color: '#2b1042' }]}>
                          {PLANET_GLYPHS[p.body]} {p.bodyTr} ({p.sign})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {selectedPlanet && (
                  <View style={styles.glassCard}>
                    <Text style={styles.cardTitle}>
                      {PLANET_GLYPHS[selectedPlanet.body]} {selectedPlanet.bodyTr} • {selectedPlanet.sign} {selectedPlanet.degree}°
                      {selectedPlanet.retrograde ? ' (Retro)' : ''}
                    </Text>
                    <Text style={styles.cardBody}>{selectedPlanet.note}</Text>
                  </View>
                )}

                {/* Cosmic Energy Bars */}
                <View style={styles.glassCard}>
                  <Text style={styles.cardTitle}>Günün Kozmik Enerjisi</Text>
                  <Text style={[styles.cardBody, { marginBottom: 12 }]}>{sky.summary}</Text>
                  {renderEnergyBar('Aşk & Çekim', sky.scores.love, '#f472b6')}
                  {renderEnergyBar('Kariyer & Para', sky.scores.career, '#fbbf24')}
                  {renderEnergyBar('Sezgi & Ruh Hali', sky.scores.intuition, '#a78bfa')}
                  {renderEnergyBar('İletişim & Dikkat', sky.scores.communication, '#60a5fa')}
                </View>

                {/* Upcoming Events & Funnel CTA */}
                <View style={styles.glassCard}>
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
        </ScrollView>
      </Layout>
      <Loader visible={loading} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 14, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  screenTitle: { fontSize: 21, fontWeight: '700', color: '#ebd38a' },
  shareBtn: {
    backgroundColor: 'rgba(235,211,138,0.2)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ebd38a',
  },
  shareBtnText: { color: '#ebd38a', fontWeight: '600', fontSize: 13 },
  wheelCard: { alignItems: 'center', marginBottom: 10 },
  moonCaption: { color: '#e9dcf7', fontSize: 13, marginTop: 6, fontWeight: '600' },
  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginBottom: 12 },
  pill: {
    backgroundColor: 'rgba(49,11,76,0.85)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(235,211,138,0.35)',
  },
  retroActive: { borderColor: '#f87171', backgroundColor: 'rgba(127,29,29,0.55)' },
  retroCalm: { borderColor: '#ebd38a', backgroundColor: 'rgba(95,61,159,0.55)' },
  pillText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  planetStrip: { marginBottom: 12 },
  planetChip: {
    backgroundColor: 'rgba(49,11,76,0.8)',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 7,
    marginRight: 8,
    borderWidth: 1,
    borderColor: 'rgba(235,211,138,0.3)',
  },
  planetChipActive: { backgroundColor: '#ebd38a' },
  planetChipText: { color: '#f3e8ff', fontSize: 12, fontWeight: '600' },
  glassCard: {
    backgroundColor: 'rgba(49, 11, 76, 0.88)',
    borderRadius: 16,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(235, 211, 138, 0.3)',
  },
  cardTitle: { color: '#ebd38a', fontSize: 15, fontWeight: '700', marginBottom: 6 },
  cardBody: { color: '#f3e8ff', fontSize: 13, lineHeight: 20 },
  barWrap: { marginBottom: 10 },
  barHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  barLabel: { color: '#e9dcf7', fontSize: 13 },
  barScore: { color: '#ebd38a', fontWeight: '700', fontSize: 13 },
  barTrack: { height: 8, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 6 },
  ctaBtn: {
    marginTop: 12,
    backgroundColor: '#e7a96a',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  ctaText: { color: '#2b1042', fontWeight: '700', fontSize: 14 },
});
