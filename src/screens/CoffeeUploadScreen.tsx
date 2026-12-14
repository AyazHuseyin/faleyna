// src/screens/CoffeeUploadScreen.tsx
import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  Pressable,
  Linking,
  NativeModules,
} from 'react-native';
import { useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import Layout from '../components/Layout';
import SweetAlert from '../components/SweetAlert';
import Loader from '../components/Loader';
import { uploadCoffeeFortune, uploadPalmFortune } from '../services/fortuneService';
import { RootStackParamList } from '../types/navigation';

type CoffeeUploadRouteProp = RouteProp<RootStackParamList, 'CoffeeUpload'> & {
  params?: RootStackParamList['CoffeeUpload'];
};

function normalizeResponse(res: any): { success: boolean; message?: string } {
  if (!res) return { success: false, message: 'Sunucudan yanıt alınamadı.' };
  if (typeof res.success === 'boolean') return { success: res.success, message: res.message };
  if (res.data && typeof res.data.success === 'boolean') {
    return { success: res.data.success, message: res.data.message };
  }
  return { success: false, message: 'Beklenmeyen yanıt biçimi.' };
}

function extractErrorMessage(err: any): string {
  if (err?.response?.data?.message) return String(err.response.data.message);
  if (typeof err?.response?.data === 'string') return err.response.data;
  if (err?.message) return String(err.message);
  try {
    const asText = JSON.stringify(err);
    if (asText && asText !== '{}') return asText;
  } catch {}
  return 'Gönderim sırasında bir hata oluştu.';
}

// --- Upload helpers ---------------------------------------------------------

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jpe: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

function guessExtFromUri(uri: string | undefined): string {
  if (!uri) return 'jpg';
  const q = uri.split('?')[0];
  const m = q.match(/\.([a-z0-9]+)$/i);
  return m ? m[1].toLowerCase() : 'jpg';
}

function guessMime(type?: string | null, uri?: string | null): string {
  if (type && type.startsWith('image/')) return type;
  const ext = guessExtFromUri(uri ?? undefined);
  return MIME_BY_EXT[ext] || 'image/jpeg';
}

function guessName(fileName?: string | null, uri?: string | null, index?: number): string {
  if (fileName && /\./.test(fileName)) return fileName;
  const ext = guessExtFromUri(uri ?? undefined) || 'jpg';
  const i = (index ?? 0) + 1;
  return `camera_${Date.now()}_${i}.${ext}`;
}

type Asset = {
  uri: string;
  fileName?: string;
  type?: string;
  size?: number;
};

// ---------------------------------------------------------------------------

export default function CoffeeUploadScreen() {
  const route = useRoute<CoffeeUploadRouteProp>();
  const navigation = useNavigation<any>();
  const isPalm = (route.name as string) === 'PalmUpload';

  const params = route.params;
  const advisorId = params?.advisorId ?? '';
  const advisorName = params?.advisorName ?? '';
  const advisorPrice = params?.advisorPrice ?? 0;
  const isFreeToday = params && 'isFreeToday' in params ? params.isFreeToday ?? false : false;

  const [images, setImages] = useState<(Asset | null)[]>([null, null, null, null]);
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const resetForm = () => {
    setImages([null, null, null, null]);
  };

  const selectMedia = async (index: number, useCamera: boolean) => {
    const media = NativeModules.FaleynaMedia;
    const fn = useCamera ? media?.captureJpeg : media?.pickJpeg;
    if (!fn) {
      setAlertMessage('Bu cihazda fotoğraf seçici modülü hazır değil.');
      setAlertVisible(true);
      return;
    }
    try {
      const picked = await fn();
      if (picked?.uri) {
        const updated = [...images];
        updated[index] = {
          uri: picked.uri,
          fileName: picked.fileName,
          type: picked.type || 'image/jpeg',
          size: picked.size,
        };
        setImages(updated);
      }
    } catch (e: any) {
      if (e?.code === 'PICK_CANCELLED') return;
      if (e?.code === 'PERMISSION_DENIED') {
        setAlertMessage('Kamera izni verilmedi. Ayarlardan izin verebilirsiniz.');
        setAlertVisible(true);
        Linking.openSettings().catch(() => {});
        return;
      }
      setAlertMessage(e?.message || 'Fotoğraf alınamadı.');
      setAlertVisible(true);
    }
  };

  const pickFromLibrary = (index: number) => selectMedia(index, false);
  const pickFromCamera = (index: number) => selectMedia(index, true);

  const handleSubmit = async () => {
    const uploadedCount = images.filter(Boolean).length;
    if (uploadedCount < (isPalm ? 1 : 3)) {
      setAlertMessage(isPalm ? 'Lütfen avuç içi fotoğrafını yükle.' : 'Lütfen en az 3 fotoğraf yükleyin.');
      setAlertVisible(true);
      return;
    }

    setLoading(true);
    const start = Date.now();

    try {
      const filteredImages = images
        .filter((img): img is Asset => !!img?.uri)
        .map((img, i) => ({
          uri: img.uri,
          name: guessName(img.fileName, img.uri, i),
          type: guessMime(img.type, img.uri),
        }));

      const rawRes = isPalm
        ? await uploadPalmFortune(advisorId, filteredImages, advisorPrice)
        : await uploadCoffeeFortune(advisorId, filteredImages, advisorPrice);
      const { success, message } = normalizeResponse(rawRes);

      // ✅ Başarılıysa formu hemen sıfırla
      if (success) {
        resetForm();
      }

      setAlertMessage(success ? (isPalm ? 'El falın alındı. Yorumun en erken 5 dakika sonra hazır olacak.' : message || 'İşlem başarılı.') : message || 'İşlem başarısız.');
    } catch (err: any) {
      // Silentlog('[CoffeeUpload] error:', err);
      setAlertMessage(extractErrorMessage(err));
    } finally {
      const elapsed = Date.now() - start;
      const wait = Math.max(300 - elapsed, 0);
      setTimeout(() => {
        setLoading(false);
        setAlertVisible(true);
      }, wait);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Layout showHeader showFooter>
        <ScrollView contentContainerStyle={styles.container}>
          <Text style={styles.title}>{isPalm ? 'Avuç İçi Fotoğrafını Yükle' : 'Kahve Fotoğraflarını Yükle'}</Text>
          <Text style={styles.subTitle}>
            {advisorName} için {isFreeToday ? 'Ücretsiz' : `${advisorPrice} ametist taşı`} harcanacak
          </Text>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.slider}>
            {(isPalm ? images.slice(0, 1) : images).map((img, idx) => (
              <View key={idx} style={styles.imageBox}>
                <View style={styles.imageViewport}>
                  {img?.uri ? (
                    <Image
                      source={{ uri: img.uri }}
                      style={styles.imageFit}
                      resizeMode="contain"
                    />
                  ) : (
                    <View style={styles.emptyWrap}>
                      <Image
                        source={require('../assets/images/upload.webp')}
                        style={styles.uploadIcon}
                        resizeMode="contain"
                      />
                    </View>
                  )}
                </View>

                <View style={styles.row}>
                  <Pressable
                    onPress={() => pickFromLibrary(idx)}
                    style={[styles.smallBtn, styles.btnLibrary]}
                    disabled={loading}
                  >
                    <Text style={styles.smallBtnText}>Galeriden</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => pickFromCamera(idx)}
                    style={[styles.smallBtn, styles.btnCamera]}
                    disabled={loading}
                  >
                    <Text style={styles.smallBtnText}>Kamerayla</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </ScrollView>

          <Pressable onPress={handleSubmit} style={[styles.button, loading && { opacity: 0.7 }]} disabled={loading}>
            <Text style={styles.buttonText}>{loading ? 'Gönderiliyor…' : 'Gönder'}</Text>
          </Pressable>
        </ScrollView>
      </Layout>

      {loading && <Loader visible={true} />}
      <SweetAlert
        visible={alertVisible}
        message={alertMessage}
        onClose={() => setAlertVisible(false)}
      />
    </View>
  );
}

const BOX_W = 220;
const BOX_H = 270;
const VPAD = 10;

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#e7a96a',
    marginBottom: 4,
    backgroundColor: '#FAEFE6',
    padding: 10,
    textAlign: 'center',
    borderRadius: 8,
    elevation: 1,
  },
  subTitle: {
    fontSize: 14,
    color: '#5f3d9f',
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 8,
  },
  slider: { flexGrow: 0 },
  imageBox: {
    width: BOX_W,
    height: BOX_H,
    borderRadius: 10,
    marginRight: 20,
    alignItems: 'center',
    backgroundColor: '#FAEFE6',
    paddingVertical: VPAD,
    paddingHorizontal: 8,
    justifyContent: 'space-between',
  },
  imageViewport: {
    width: BOX_W - 2 * VPAD,
    height: 190,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageFit: {
    width: '100%',
    height: '100%',
  },
  emptyWrap: {
    width: '100%',
    height: '100%',
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadIcon: {
    width: '65%',
    height: '65%',
    tintColor: '#5f3d9f',
    marginBottom: 8,
  },
  emptyText: {
    color: '#6A5C87',
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  smallBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  btnLibrary: { backgroundColor: '#5f3d9f' },
  btnCamera: { backgroundColor: '#e7a96a' },
  smallBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },
  button: {
    backgroundColor: '#e7a96a',
    paddingVertical: 15,
    paddingHorizontal: 50,
    marginTop: 30,
    width: '100%',
    borderRadius: 10,
    alignSelf: 'center',
  },
  buttonText: { color: 'white', textAlign: 'center', fontWeight: 'bold' },
});
