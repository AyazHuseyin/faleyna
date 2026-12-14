import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, NativeEventEmitter, NativeModules, PermissionsAndroid, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View, requireNativeComponent, type NativeSyntheticEvent, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Path, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';
import api from '../services/api';
import { useIstanbulDay } from '../utils/istanbulDay';
import fortuneService from '../services/fortuneService';
import { getProfile } from '../services/userService';
import { zodiacNameFromSlug, zodiacSlugFromDate } from '../utils/zodiacFromDate';
import { horizontalVector, projectSky, starHorizontal } from '../utils/skyGeometry';
import brightStars from '../assets/brightStars.json';
import constellationLines from '../assets/constellationLines.json';
import translatedConstellations from '../assets/constellationNames.json';

type Location = { latitude: number; longitude: number; declination: number; label: string };
type Planet = { body: string; azimuth: number; altitude: number };
type PlanetNote = { body: string; bodyTr: string; sign: string; degree: number; note: string };
type Comet = { name: string; raHours: number; decDegrees: number };
type Star = { id: string; name: string; ra: number; dec: number; group: string };
type CameraProps = ViewProps & { onCameraStatus?: (event: NativeSyntheticEvent<{ error?: boolean; horizontalFieldOfView?: number }>) => void };
const SkyCameraView = requireNativeComponent<CameraProps>('SkyCameraView');

// Bright reference stars, with equatorial coordinates in hours and degrees (J2000).
const stars: Star[] = [
  { id: 'betelgeuse', name: 'Betelgeuse', ra: 5.9195, dec: 7.407, group: 'Avcı' },
  { id: 'bellatrix', name: 'Bellatrix', ra: 5.4189, dec: 6.35, group: 'Avcı' },
  { id: 'alnitak', name: 'Alnitak', ra: 5.6793, dec: -1.943, group: 'Avcı' },
  { id: 'alnilam', name: 'Alnilam', ra: 5.6036, dec: -1.202, group: 'Avcı' },
  { id: 'mintaka', name: 'Mintaka', ra: 5.5334, dec: -0.299, group: 'Avcı' },
  { id: 'rigel', name: 'Rigel', ra: 5.2423, dec: -8.202, group: 'Avcı' },
  { id: 'saiph', name: 'Saiph', ra: 5.7959, dec: -9.67, group: 'Avcı' },
  { id: 'sirius', name: 'Sirius', ra: 6.7525, dec: -16.716, group: 'Büyük Köpek' },
  { id: 'procyon', name: 'Procyon', ra: 7.655, dec: 5.225, group: 'Küçük Köpek' },
  { id: 'aldebaran', name: 'Aldebaran', ra: 4.5987, dec: 16.509, group: 'Boğa' },
  { id: 'capella', name: 'Capella', ra: 5.2782, dec: 45.998, group: 'Arabacı' },
  { id: 'castor', name: 'Castor', ra: 7.5767, dec: 31.888, group: 'İkizler' },
  { id: 'pollux', name: 'Pollux', ra: 7.7553, dec: 28.026, group: 'İkizler' },
  { id: 'regulus', name: 'Regulus', ra: 10.1395, dec: 11.967, group: 'Aslan' },
  { id: 'spica', name: 'Spica', ra: 13.4199, dec: -11.161, group: 'Başak' },
  { id: 'arcturus', name: 'Arcturus', ra: 14.261, dec: 19.182, group: 'Çoban' },
  { id: 'antares', name: 'Antares', ra: 16.4901, dec: -26.432, group: 'Akrep' },
  { id: 'vega', name: 'Vega', ra: 18.6156, dec: 38.784, group: 'Çalgı' },
  { id: 'altair', name: 'Altair', ra: 19.8464, dec: 8.868, group: 'Kartal' },
  { id: 'deneb', name: 'Deneb', ra: 20.6905, dec: 45.28, group: 'Kuğu' },
  { id: 'polaris', name: 'Kutup Yıldızı', ra: 2.5303, dec: 89.264, group: 'Küçük Ayı' },
  { id: 'dubhe', name: 'Dubhe', ra: 11.0621, dec: 61.751, group: 'Büyük Ayı' },
  { id: 'merak', name: 'Merak', ra: 11.0307, dec: 56.382, group: 'Büyük Ayı' },
  { id: 'phecda', name: 'Phecda', ra: 11.8972, dec: 53.695, group: 'Büyük Ayı' },
  { id: 'megrez', name: 'Megrez', ra: 12.257, dec: 57.033, group: 'Büyük Ayı' },
  { id: 'alioth', name: 'Alioth', ra: 12.9005, dec: 55.96, group: 'Büyük Ayı' },
  { id: 'mizar', name: 'Mizar', ra: 13.3987, dec: 54.925, group: 'Büyük Ayı' },
  { id: 'alkaid', name: 'Alkaid', ra: 13.7923, dec: 49.313, group: 'Büyük Ayı' },
];
const constellationNames: Record<string, string> = { ...translatedConstellations, Ser1: 'Yılan', Ser2: 'Yılan', Ori: 'Avcı', UMa: 'Büyük Ayı', UMi: 'Küçük Ayı' };
const names: Record<string, string> = { Sun: 'Güneş', Moon: 'Ay', Mercury: 'Merkür', Venus: 'Venüs', Mars: 'Mars', Jupiter: 'Jüpiter', Saturn: 'Satürn', Uranus: 'Uranüs', Neptune: 'Neptün' };
// Astronomik açıklamalar: NASA Science, https://science.nasa.gov/solar-system/planets/
const planetFacts: Record<string, string> = {
  Sun: 'Güneş, Güneş Sistemi’nin merkezindeki yıldızdır. Enerjisi ve çekimi, çevresindeki gezegenleri etkiler.',
  Moon: 'Ay, Dünya’nın doğal uydusudur. Dünya’dan görünen aydınlık kısmı ay boyunca değişir.',
  Mercury: 'Merkür, Güneş’e en yakın ve Güneş Sistemi’nin en küçük gezegenidir. Yüzeyi çok sayıda krater taşır.',
  Venus: 'Venüs, yoğun atmosferiyle Güneş Sistemi’nin en sıcak gezegenidir. Kalın bulutları yüzeyini gizler.',
  Mars: 'Mars, yüzeyindeki demir oksit nedeniyle kızıl görünür. Büyük yanardağlara ve eski akarsu izlerine ev sahipliği yapar.',
  Jupiter: 'Jüpiter, Güneş Sistemi’nin en büyük gezegenidir. Büyük Kırmızı Leke, atmosferindeki dev bir fırtınadır.',
  Saturn: 'Satürn bir gaz devidir. Belirgin halkaları çoğunlukla buz ve kaya parçalarından oluşur.',
  Uranus: 'Uranüs, mavi-yeşil görünümüyle tanınan bir buz devidir. Dönüş ekseni yörüngesine göre oldukça eğiktir.',
  Neptune: 'Neptün, Güneş’e en uzak gezegendir. Mavi atmosferinde çok güçlü rüzgârlar görülür.',
};
// Kaynak: NASA Science, https://science.nasa.gov/skywatching/faq/ ve /solar-system/skywatching/night-sky-network/
const starFacts: Record<string, string> = {
  Sirius: 'Gece göğünün en parlak yıldızıdır; Büyük Köpek takımyıldızında yer alır.',
  Betelgeuse: 'Avcı takımyıldızında yer alan, kızıl tonuyla tanınan büyük bir yıldızdır.',
  Rigel: 'Avcı takımyıldızının parlak yıldızlarından biridir; mavimsi beyaz görünür.',
  Vega: 'Çalgı takımyıldızının parlak yıldızıdır ve Yaz Üçgeni’nin köşelerinden birini oluşturur.',
  Altair: 'Kartal takımyıldızının parlak yıldızıdır ve Yaz Üçgeni’nde yer alır.',
  Deneb: 'Kuğu takımyıldızının parlak yıldızıdır ve Yaz Üçgeni’nin bir köşesini oluşturur.',
  'Kutup Yıldızı': 'Kuzey gök kutbuna yakın bulunduğu için kuzey yönünü bulmaya yardımcı olur.',
  Aldebaran: 'Boğa takımyıldızında yer alan, turuncu-kızıl tonuyla tanınan parlak bir yıldızdır.',
  Antares: 'Akrep takımyıldızında yer alan kızıl bir üstdev yıldızdır.',
};

export default function SkyExplorer({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const native = NativeModules.SkyOrientation;
  const [matrix, setMatrix] = useState<number[] | null>(null);
  const [accuracy, setAccuracy] = useState(0);
  const [sensorError, setSensorError] = useState('');
  const [location, setLocation] = useState<Location | null>(null);
  const [planets, setPlanets] = useState<Planet[]>([]);
  const [notes, setNotes] = useState<PlanetNote[]>([]);
  const [comets, setComets] = useState<Comet[]>([]);
  const [cometStatus, setCometStatus] = useState('');
  const [moonPhase, setMoonPhase] = useState('');
  const [sign, setSign] = useState('');
  const istanbulDay = useIstanbulDay();
  const [signSlug, setSignSlug] = useState('');
  const [dailyInterpretation, setDailyInterpretation] = useState('');
  const [selected, setSelected] = useState<{ name: string; body?: string; group?: string; constellation?: boolean; comet?: boolean; magnitude?: number; altitude: number } | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [now, setNow] = useState(() => new Date());
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(true);
  const [locationError, setLocationError] = useState('');
  const [openSettings, setOpenSettings] = useState(false);
  const [cameraGranted, setCameraGranted] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraKey, setCameraKey] = useState(0);
  const [fieldOfView, setFieldOfView] = useState(70);
  const permissionBusy = useRef(false);
  const mounted = useRef(true);
  const awaitingSettings = useRef(false);
  const skyVisible = Boolean(location && cameraGranted && !cameraError);
  const skyVisibleRef = useRef(skyVisible);
  const lastOrientationAt = useRef(0);
  skyVisibleRef.current = skyVisible;

  useEffect(() => {
    if (!native) { setSensorError('Bu cihazda gökyüzü yön sensörü kullanılamıyor.'); return; }
    const listener = new NativeEventEmitter(native).addListener('skyOrientation', event => {
      if (!skyVisibleRef.current || Date.now() - lastOrientationAt.current < 100) return;
      lastOrientationAt.current = Date.now();
      if (Array.isArray(event.matrix) && event.matrix.length === 9) setMatrix(event.matrix);
      setAccuracy(event.accuracy);
    });
    native.start().then((ok: boolean) => { if (!ok) setSensorError('Cihazda gerekli yön sensörü bulunamadı.'); })
      .catch(() => setSensorError('Yön sensörü başlatılamadı.'));
    return () => { listener.remove(); native.stop(); };
  }, [native]);

  useEffect(() => {
    getProfile().then(profile => {
      const slug = zodiacSlugFromDate(profile?.birthDate);
      if (slug) { setSign(zodiacNameFromSlug(slug) || ''); setSignSlug(slug); }
    }).catch(() => {});
    fortuneService.getLiveSky().then(data => {
      setNotes(data?.planets || []);
      setMoonPhase(data?.moonPhaseName || '');
    }).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const updateComets = () => {
      api.get('/sky/comets').then(response => {
        if (!active) return;
        const available: Comet[] = Array.isArray(response.data) ? response.data : [];
        setComets(available);
        setCometStatus(available.length < 3 ? 'Bazı kuyruklu yıldız verilerine şu anda ulaşılamıyor.' : '');
      }).catch(() => {
        if (active) {
          setComets([]);
          setCometStatus('Kuyruklu yıldız verilerine şu anda ulaşılamıyor.');
        }
      });
    };
    updateComets();
    const timer = setInterval(updateComets, 15 * 60 * 1000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!location) return;
    let active = true;
    const update = async () => {
      try {
        const response = await api.post('/sky/positions', { latitude: location.latitude, longitude: location.longitude });
        if (active) { setPlanets(response.data.planets); setNow(new Date(response.data.at)); setError(''); }
      } catch { if (active) setError('Gökyüzü konumları alınamadı. İnternet bağlantını kontrol edip yeniden dene.'); }
    };
    setPlanets([]);
    update();
    const timer = setInterval(update, 60000);
    return () => { active = false; clearInterval(timer); };
  }, [location]);

  const prepareSky = async (requestPermissions: boolean) => {
    if (permissionBusy.current || !native) return;
    permissionBusy.current = true;
    setLocating(true);
    setLocationError('');
    setOpenSettings(false);
    try {
      if (Platform.OS === 'ios') {
        const perm = requestPermissions
          ? await native.requestPermissions()
          : await native.checkPermissions();
        if (!perm?.location) {
          setCameraGranted(false);
          setLocation(null);
          if (perm?.blocked) setOpenSettings(true);
          setLocationError('Gökyüzünü bulunduğun yerden görebilmen için konum izni gerekiyor.');
          return;
        }
        if (!perm?.camera) {
          setCameraGranted(false);
          if (perm?.blocked) setOpenSettings(true);
          setLocationError('Gökcisimlerini kameranın üzerinde görebilmen için kamera izni gerekiyor.');
          return;
        }
      } else {
        let fine = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
        let coarse = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION);
        let camera = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA);
        if ((!fine && !coarse) && requestPermissions) {
          const granted = await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
            PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
          ]);
          fine = granted[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED;
          coarse = granted[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED;
          if (!fine && !coarse && Object.values(granted).includes(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN)) setOpenSettings(true);
        }
        if (!fine && !coarse) {
          setCameraGranted(false);
          setLocation(null);
          setLocationError('Gökyüzünü bulunduğun yerden görebilmen için konum izni gerekiyor.');
          return;
        }
        if (!camera && requestPermissions) {
          const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
          camera = granted === PermissionsAndroid.RESULTS.GRANTED;
          if (granted === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) setOpenSettings(true);
        }
        if (!camera) {
          setCameraGranted(false);
          setLocationError('Gökcisimlerini kameranın üzerinde görebilmen için kamera izni gerekiyor.');
          return;
        }
      }
      const result = await native.currentLocation();
      if (!mounted.current) return;
      if (result && Number.isFinite(result.latitude) && Number.isFinite(result.longitude)) {
        setLocation({ ...result, label: 'Mevcut konum' });
        setCameraGranted(true);
        setCameraError('');
        setError('');
      } else {
        setCameraGranted(false);
        setLocationError('Konumun alınamadı. Telefonunun konum servislerini açıp tekrar dene.');
      }
    } catch {
      setCameraGranted(false);
      setLocationError('Konumun alınamadı. Telefonunun konum servislerini açıp tekrar dene.');
    } finally {
      permissionBusy.current = false;
      if (mounted.current) setLocating(false);
    }
  };

  useEffect(() => {
    mounted.current = true;
    if (native) prepareSky(false);
    else setLocating(false);
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active' && awaitingSettings.current) {
        awaitingSettings.current = false;
        prepareSky(false);
      }
    });
    return () => { mounted.current = false; listener.remove(); };
  }, [native]);

  const backgroundStars = useMemo(() => {
    if (!location || !cameraGranted) return [];
    return brightStars.flatMap(([raValue, decValue, magnitudeValue, nameValue, groupValue]) => {
      const ra = Number(raValue), dec = Number(decValue), magnitude = Number(magnitudeValue);
      if (stars.some(star => Math.abs(star.ra - ra) < 0.002 && Math.abs(star.dec - dec) < 0.03)) return [];
      const horizontal = starHorizontal(ra, dec, location.latitude, location.longitude, now);
      return [{ name: String(nameValue || ''), group: String(groupValue || ''), magnitude, altitude: horizontal.altitude,
        vector: horizontalVector(horizontal.azimuth, horizontal.altitude, location.declination) }];
    });
  }, [location, now, cameraGranted]);
  const constellationVectors = useMemo(() => {
    if (!location || !cameraGranted) return [];
    return constellationLines.map(([id, paths]) => ({ id: String(id), paths: (paths as number[][][]).map(path => path.map(([ra, dec]) => {
      const position = starHorizontal(ra / 15, dec, location.latitude, location.longitude, now);
      return { altitude: position.altitude, vector: horizontalVector(position.azimuth, position.altitude, location.declination) };
    })) }));
  }, [location, now, cameraGranted]);
  const projectedStars = skyVisible && location && matrix && size.width ? stars.map(star => {
    const horizontal = starHorizontal(star.ra, star.dec, location.latitude, location.longitude, now);
    return { ...star, ...horizontal, point: projectSky(horizontalVector(horizontal.azimuth, horizontal.altitude, location.declination), matrix, size.width, size.height, fieldOfView) };
  }) : [];
  const projectedBackground = skyVisible && matrix && size.width ? backgroundStars.flatMap(star => {
    const point = projectSky(star.vector, matrix, size.width, size.height, fieldOfView);
    return point ? [{ ...star, point }] : [];
  }) : [];
  const visiblePlanets = skyVisible && location && matrix && size.width ? planets.map(planet => ({ ...planet,
    point: projectSky(horizontalVector(planet.azimuth, planet.altitude, location.declination), matrix, size.width, size.height, fieldOfView) })) : [];
  const visibleComets = skyVisible && location && matrix && size.width ? comets.map(comet => {
    const horizontal = starHorizontal(comet.raHours, comet.decDegrees, location.latitude, location.longitude, now);
    return { ...comet, ...horizontal, point: projectSky(horizontalVector(horizontal.azimuth, horizontal.altitude, location.declination), matrix, size.width, size.height, fieldOfView) };
  }) : [];
  useEffect(() => {
    let active = true;
    setDailyInterpretation('');
    if (signSlug && selected?.body) {
      api.get('/daily/sky/interpretation', { params: { sign: signSlug, body: selected.body }, timeout: 25000 })
        .then(response => { if (active) setDailyInterpretation(response.data.message); })
        .catch(() => { if (active) setDailyInterpretation('Günlük yorum şu anda alınamadı. Daha sonra tekrar deneyebilirsin.'); });
    }
    return () => { active = false; };
  }, [signSlug, selected?.body, istanbulDay]);

  const selectedNote = notes.find(note => note.body === selected?.body);



  const starPoints = projectedBackground.map(star => {
    const radius = Math.max(0.8, 2.2 - star.magnitude * 0.25);
    return `M${star.point.x.toFixed(1)},${star.point.y.toFixed(1)}m-${radius},0a${radius},${radius} 0 1,0 ${radius * 2},0a${radius},${radius} 0 1,0 -${radius * 2},0`;
  }).join(' ');
  const constellationPaths = skyVisible && matrix ? constellationVectors.flatMap(constellation =>
    constellation.paths.flatMap(path => {
      const points = path.map(p => projectSky(p.vector, matrix, size.width, size.height, fieldOfView));
      return points.slice(1).flatMap((point, index) => {
        const previous = points[index];
        return previous && point ? [`M${previous.x.toFixed(1)},${previous.y.toFixed(1)}L${point.x.toFixed(1)},${point.y.toFixed(1)}`] : [];
      });
    })).join(' ') : '';

  return <View style={styles.page} onLayout={e => setSize(e.nativeEvent.layout)}>
    {SkyCameraView && location && cameraGranted && !cameraError && <SkyCameraView key={cameraKey} style={StyleSheet.absoluteFill} onCameraStatus={event => {
      if (event.nativeEvent.error) setCameraError('Kamera açılamadı. Başka bir uygulama kullanıyorsa kapatıp tekrar dene.');
      const fov = event.nativeEvent.horizontalFieldOfView;
      if (typeof fov === 'number' && fov >= 15 && fov <= 120) setFieldOfView(fov);
    }} />}
    <Svg style={StyleSheet.absoluteFill} width={size.width} height={size.height}>
      <Defs><RadialGradient id="space" cx="45%" cy="35%" r="85%"><Stop offset="0" stopColor="#34245b"/><Stop offset="1" stopColor="#080b20"/></RadialGradient>
      </Defs>
      <Circle cx={size.width / 2} cy={size.height / 2} r={Math.max(size.width, size.height)} fill={cameraGranted && location && !cameraError ? '#0a1020' : 'url(#space)'} opacity={cameraGranted && location && !cameraError ? 0.3 : 1} />
      <Path d={starPoints} fill="#fff" opacity={0.8} pointerEvents="none"/>
      <Path d={constellationPaths} fill="none" stroke="#a7b5e9" strokeOpacity={0.42} strokeWidth={1} pointerEvents="none"/>
      {projectedBackground.map((star, index) => <React.Fragment key={`catalog-${index}`}>
        <Circle cx={star.point.x} cy={star.point.y} r={12} fill="transparent" onPress={() => setSelected({ name: star.name || 'Yıldız', group: star.group, magnitude: star.magnitude, altitude: star.altitude })}/>
        {star.name && star.magnitude < 3 && <SvgText x={star.point.x + 5} y={star.point.y - 5} fill="#d4d9f2" fontSize="10" pointerEvents="none">{star.name}</SvgText>}
      </React.Fragment>)}
      {skyVisible && matrix && constellationVectors.map(constellation => {
        const reference = constellation.paths[0]?.[Math.floor((constellation.paths[0]?.length || 1) / 2)];
        const point = reference && projectSky(reference.vector, matrix, size.width, size.height, fieldOfView);
        const name = constellationNames[constellation.id];
        return point && name ? <React.Fragment key={`label-${constellation.id}`}>
          <Circle cx={point.x} cy={point.y + 18} r={18} fill="transparent" onPress={() => setSelected({ name, constellation: true, altitude: reference.altitude })}/>
          <SvgText x={point.x} y={point.y + 22} textAnchor="middle" fill="#b4b9e0" fontSize="11" pointerEvents="none">{name}</SvgText>
        </React.Fragment> : null;
      })}
      {projectedStars.filter(s => s.point).map(star => <React.Fragment key={star.id}>
        <Circle cx={star.point!.x} cy={star.point!.y} r={14} fill="transparent" onPress={() => setSelected({ name: star.name, group: star.group, altitude: star.altitude })}/>
        <Circle cx={star.point!.x} cy={star.point!.y} r={2.8} fill="#fff" pointerEvents="none"/>
        <SvgText x={star.point!.x + 7} y={star.point!.y - 6} fill="#e7e7ff" fontSize="11" pointerEvents="none">{star.name}</SvgText>
      </React.Fragment>)}
      {visiblePlanets.filter(p => p.point).map(planet => {
        return <React.Fragment key={planet.body}>
          <Circle cx={planet.point!.x} cy={planet.point!.y} r={6} fill="#edc983" pointerEvents="none"/>
          <Circle cx={planet.point!.x} cy={planet.point!.y} r={22} fill="transparent" onPress={() => setSelected({ name: names[planet.body] || planet.body, body: planet.body, altitude: planet.altitude })}/>
          <SvgText x={planet.point!.x} y={planet.point!.y + 18} textAnchor="middle" fill="#ffe7b4" fontSize="12" fontWeight="bold" pointerEvents="none">{names[planet.body]}</SvgText>
        </React.Fragment>;
      })}
      {visibleComets.filter(comet => comet.point).map(comet => <React.Fragment key={comet.name}>
        <Circle cx={comet.point!.x} cy={comet.point!.y} r={20} fill="transparent" onPress={() => setSelected({ name: comet.name, comet: true, altitude: comet.altitude })}/>
        <Circle cx={comet.point!.x} cy={comet.point!.y} r={4} fill="#aae6ef" pointerEvents="none"/>
        <SvgText x={comet.point!.x + 8} y={comet.point!.y - 8} fill="#b9eef4" fontSize="11" pointerEvents="none">☄ {comet.name}</SvgText>
      </React.Fragment>)}
    </Svg>
    <View style={[styles.header, { paddingTop: Math.max(46, insets.top + 8) }]}><TouchableOpacity onPress={onClose} style={styles.headerButton}><Text style={styles.headerText}>‹ Geri</Text></TouchableOpacity><Text style={styles.title}>Gökyüzünü Keşfet</Text><View style={styles.headerSpacer} /></View>
    {!!sensorError && <View style={styles.notice}><Text style={styles.noticeText}>{sensorError}</Text></View>}
    {!!matrix && accuracy === 0 && <View style={styles.notice}><Text style={styles.noticeText}>Pusula kalibrasyonu için telefonunu havada 8 çizerek hareket ettir.</Text></View>}
    {(!location || !cameraGranted) && <View style={styles.setup}>
      <Text style={styles.setupTitle}>Gökyüzü seni bekliyor ✨</Text>
      <Text style={styles.setupText}>Gökcisimlerini bulunduğun yere ve telefonunun yönüne göre göstermek için konum ve kamera izinleri gerekiyor.</Text>
      <TouchableOpacity style={styles.button} onPress={() => prepareSky(true)} disabled={locating}><Text style={styles.buttonText}>{locating ? 'Gökyüzün hazırlanıyor…' : 'İzinleri Ver ve Başla'}</Text></TouchableOpacity>
      {!!locationError && <Text style={styles.setupText}>{locationError}</Text>}
      {openSettings && <TouchableOpacity onPress={() => { awaitingSettings.current = true; Linking.openSettings(); }}><Text style={styles.credit}>İzinleri açmak için uygulama ayarlarına git</Text></TouchableOpacity>}

    </View>}
    {!!error && <View style={styles.error}><Text style={styles.noticeText}>{error}</Text>{location && <TouchableOpacity onPress={() => setLocation({ ...location })}><Text style={styles.retry}>Tekrar Dene</Text></TouchableOpacity>}</View>}
    {!!cameraError && <View style={styles.error}><Text style={styles.noticeText}>{cameraError}</Text><TouchableOpacity onPress={() => { setCameraError(''); setCameraKey(key => key + 1); }}><Text style={styles.retry}>Kamerayı Tekrar Aç</Text></TouchableOpacity></View>}
    {location && !matrix && !sensorError && <ActivityIndicator style={styles.loading} color="#fff"/>}
    {selected && <View style={styles.detail}><View style={styles.detailHeader}><Text style={styles.detailTitle}>{selected.name}</Text><TouchableOpacity onPress={() => setSelected(null)}><Text style={styles.close}>✕</Text></TouchableOpacity></View>
      <ScrollView style={{ maxHeight: 195 }}><Text style={styles.detailBody}>{selected.altitude < 0 ? 'Şu anda bulunduğun yerden ufkun altında.' : 'Şu anda bulunduğun yerden ufkun üzerinde.'}</Text>
        {selected.body && planetFacts[selected.body] && <><Text style={styles.detailSubtitle}>Gökcismi hakkında</Text><Text style={styles.detailBody}>{planetFacts[selected.body]}</Text></>}
        {starFacts[selected.name] && <Text style={styles.detailBody}>{starFacts[selected.name]}</Text>}
        {typeof selected.magnitude === 'number' && Number.isFinite(selected.magnitude) && <Text style={styles.detailBody}>Görünür parlaklık: {selected.magnitude.toFixed(1)} kadir. Daha küçük değer, daha parlak görünüm demektir.</Text>}
        {selected.group && <Text style={styles.detailBody}>{constellationNames[selected.group] || selected.group} takımyıldızındaki bir yıldız.</Text>}
        {selected.constellation && <Text style={styles.detailBody}>{selected.name} gökyüzündeki takımyıldızlarından biridir. {sign && selected.name === sign ? 'Bu takımyıldızı Güneş burcunla aynı adı taşıyor.' : 'Astrolojide burçlar gökyüzünü eşit bölümlere ayıran sembolik alanlar olarak yorumlanır.'}</Text>}
        {selected.comet && <Text style={styles.detailBody}>{selected.name} bir kuyruklu yıldızdır. İşaret, hesaplanan gökyüzü yönünü gösterir. Görülebilirliği parlaklığına ve gözlem koşullarına bağlıdır.</Text>}
        {selectedNote && <><Text style={styles.detailSubtitle}>Astrolojik yorum</Text><Text style={styles.detailBody}>{selected.name} {selectedNote.sign} burcunda · {selectedNote.degree}°{selected.body === 'Moon' && moonPhase ? ` · ${moonPhase}` : ''}{'\n'}{selectedNote.note}</Text></>}
        {selected.body && !selectedNote && <Text style={styles.detailBody}>Bu gökcismi için güncel astrolojik yorum alınamadı.</Text>}
        {sign && selected.body && <><Text style={styles.detailSubtitle}>{sign} burcun için bugün</Text><Text style={styles.detailBody}>{dailyInterpretation || 'Günlük yorum hazırlanıyor…'}</Text></>}
        {!sign && selected.body && <Text style={styles.detailBody}>Burcuna göre yorum için profiline doğum tarihini ekleyebilirsin.</Text>}
      </ScrollView></View>}
    {skyVisible && !selected && <View style={styles.hint}><Text style={styles.muted}>Telefonunu göğe çevir · Bir gökcismine dokun</Text></View>}
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#080b20' }, header: { paddingTop: 46, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerButton: { padding: 8, minWidth: 56 }, headerSpacer: { minWidth: 56 }, headerText: { color: '#f6d8a1', fontSize: 15, fontWeight: '700' }, title: { color: 'white', fontSize: 18, fontWeight: '700' },
  location: { alignSelf: 'center', backgroundColor: '#232044bb', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7 }, muted: { color: '#d5d4ee', fontSize: 12 },
  setup: { position: 'absolute', top: '28%', left: 24, right: 24, backgroundColor: '#fdf8f3', borderRadius: 22, padding: 22, gap: 12 },
  setupTitle: { color: '#382654', fontSize: 20, fontWeight: '700' }, setupText: { color: '#665977', fontSize: 14, lineHeight: 20 }, credit: { color: '#665977', fontSize: 11, textDecorationLine: 'underline' }, button: { backgroundColor: '#78529c', padding: 14, borderRadius: 14, alignItems: 'center' }, buttonText: { color: 'white', fontWeight: '700' },
  notice: { margin: 16, padding: 12, borderRadius: 12, backgroundColor: '#3e345bdc' }, noticeText: { color: '#fff', fontSize: 13 }, retry: { color: '#ffe3ab', fontWeight: '700', marginTop: 8 }, error: { position: 'absolute', top: 110, left: 20, right: 20, backgroundColor: '#743f54', padding: 12, borderRadius: 12 },
  detail: { position: 'absolute', bottom: 22, left: 16, right: 16, padding: 18, borderRadius: 20, backgroundColor: '#211a39ed' }, detailHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }, detailTitle: { color: '#ffdda0', fontSize: 19, fontWeight: '700' }, close: { color: '#fff', fontSize: 18 }, detailBody: { color: '#eeeaf8', lineHeight: 21, marginBottom: 8 }, detailSubtitle: { color: '#f7d39a', fontWeight: '700', marginBottom: 6 }, hint: { position: 'absolute', bottom: 40, alignSelf: 'center', backgroundColor: '#211a39cc', borderRadius: 20, padding: 12 }, loading: { position: 'absolute', top: '50%', alignSelf: 'center' },
});
