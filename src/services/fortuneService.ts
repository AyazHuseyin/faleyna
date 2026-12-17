// src/services/fortuneService.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import api, { apiErrorCode } from './api';
import {
  getCatalog,
  KIND_META,
  KIND_ORDER,
  KindCode,
  kindFromDisplayName,
  lookupAdvisorDisplay,
} from './advisorService';
import { EUROPE_ISTANBUL, resolveTurkeyCoords } from '../utils/turkeyCoords';
import { formatCalendarDate } from '../utils/zodiacFromDate';
import { formatLocalHM } from '../utils/profileBirthDate';
import eventBus from '../utils/eventBus';

/* ------------ Types ------------ */
type PartnerPayload = {
  birthDate: string;
  birthTime: string | null;
  isTimeKnown: boolean;
  city: string;
  district: string;
};

export type LoveCompatibilityPayload = {
  partnerA: PartnerPayload;
  partnerB: PartnerPayload;
  advisorId: string | number;
  advisorPrice: number;
};

export type DailyIntentionDto = { id: string; text: string };
export type DailyCardDto = {
  title: string;
  message: string;
  motto: string;
  date: string;
  alreadyOpened: boolean;
};
export type DailyCardStatusDto = {
  alreadyOpened: boolean;
  hasCard: boolean;
  date: string | null;
};
/* -------------------------------- */

const DAILY_CARD_DAY_KEY = 'faleyna.dailyCard.day';

const SIGN_TO_TR: Record<string, string> = {
  aries: 'koc',
  taurus: 'boga',
  gemini: 'ikizler',
  cancer: 'yengec',
  leo: 'aslan',
  virgo: 'basak',
  libra: 'terazi',
  scorpio: 'akrep',
  sagittarius: 'yay',
  capricorn: 'oglak',
  aquarius: 'kova',
  pisces: 'balik',
  koc: 'koc',
  boga: 'boga',
  ikizler: 'ikizler',
  yengec: 'yengec',
  aslan: 'aslan',
  basak: 'basak',
  terazi: 'terazi',
  akrep: 'akrep',
  yay: 'yay',
  oglak: 'oglak',
  kova: 'kova',
  balik: 'balik',
};

function newUuid(): string {
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function istanbulTodayYmd(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: EUROPE_ISTANBUL }).format(new Date());
  } catch {
    return formatCalendarDate(new Date());
  }
}

function toYmd(raw?: string | Date | null): string {
  if (!raw) return '1995-01-01';
  if (raw instanceof Date) return formatCalendarDate(raw);
  const s = String(raw).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? '1995-01-01' : formatCalendarDate(parsed);
}

function toHms(raw?: string | null): string | null {
  if (!raw) return null;
  const m = String(raw).trim().match(/^(\d{2}):(\d{2})/);
  return m ? `${m[1]}:${m[2]}:00` : null;
}

function friendlyError(err: any): Error {
  const code = apiErrorCode(err);
  if (code === 'insufficient_balance' || code === 'insufficient_funds') {
    return new Error(
      'Yetersiz Ametist bakiyesi. Bakiye ekranından Ametist yükleyebilir veya reklam izleyerek kazanabilirsiniz.'
    );
  }
  if (code === 'quote_expired' || code === 'price_changed' || code === 'quota_changed') {
    return new Error('Fiyat veya günlük hak durumu güncellendi. Lütfen tekrar deneyin.');
  }
  if (code === 'invalid_photo') {
    return new Error('Lütfen net ve geçerli 3 kahve fincanı fotoğrafı seçin.');
  }
  const msg = err?.response?.data?.message || err?.message || 'İşlem sırasında bir hata oluştu.';
  return new Error(msg);
}

async function createQuote(kind: KindCode, advisor: string | number): Promise<{ id: string; amount: number }> {
  const res = await api.post('/quotes', { kind, advisor: String(advisor) });
  return res.data;
}

function formatCardPretty(code: string): string {
  const idx = code.indexOf('-');
  const rest = idx >= 0 ? code.slice(idx + 1) : code;
  const part = rest.includes('-') ? rest.slice(rest.lastIndexOf('-') + 1) : rest;
  return part
    .split('_')
    .filter(Boolean)
    .map((w) => w[0].toLocaleUpperCase('tr-TR') + w.slice(1))
    .join(' ');
}

function matchesTypeFilter(kind: string, types: string[]): boolean {
  if (!types || types.length === 0) return true;
  const kindName = KIND_META[kind as KindCode]?.name || kind;
  return types.some((t) => {
    if (t === kindName || t === kind) return true;
    return kindFromDisplayName(t) === kind;
  });
}

/* ---------- Upload Coffee Fortune ---------- */
export const uploadCoffeeFortune = async (
  advisorId: string | number,
  images: { uri: string; name?: string; type?: string }[],
  _advisorPrice: number
): Promise<any> => {
  try {
    const valid = images.filter((i) => !!i?.uri).slice(0, 3);
    if (valid.length < 3) {
      throw new Error('Lütfen en az 3 kahve fotoğrafı seçin.');
    }
    const quote = await createQuote('coffee', advisorId);
    const formData = new FormData();
    formData.append('requestKey', newUuid());
    formData.append('note', '');

    valid.forEach((img, idx) => {
      formData.append(`photo${idx + 1}`, {
        uri: Platform.OS === 'android' ? img.uri : img.uri.replace('file://', ''),
        type: img.type || 'image/jpeg',
        name: img.name || `photo${idx + 1}.jpg`,
      } as any);
    });

    const response = await api.post(`/quotes/${quote.id}/confirm-coffee`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 45000,
    });
    eventBus.emit('balanceGuncellendi', undefined);
    eventBus.emit('unreadRefresh', undefined);
    return {
      success: true,
      message: 'İsteğiniz alındı. Kahve falı yorumunuz kısa sürede hazır olacak.',
      readingId: response.data?.readingId,
    };
  } catch (err) {
    throw friendlyError(err);
  }
};

/* ---------- History: Completed ---------- */
export const getFortuneHistory = async (page = 1, types: string[] = []): Promise<any[]> => {
  if (page > 1) return [];
  const [, histRes] = await Promise.all([
    getCatalog().catch(() => []),
    api.get('/history?limit=100'),
  ]);
  const rows = Array.isArray(histRes.data) ? histRes.data : [];
  return rows
    .filter((item: any) => matchesTypeFilter(item.kind, types))
    .map((item: any) => {
      const adv = lookupAdvisorDisplay(item.advisor);
      const kindName = KIND_META[item.kind as KindCode]?.name || item.kind;
      return {
        id: item.id,
        advisorName: adv.name,
        advisorAvatarUrl: adv.avatarUrl,
        fortuneType: kindName,
        createdAt: item.createdAt,
        summary: item.title || `${kindName} yorumun hazır`,
        isUnread: !item.readAt,
      };
    });
};

/* ---------- History: Pending ---------- */
export const getPendingFortunes = async (page = 1, types: string[] = []): Promise<any> => {
  if (page > 1) return { items: [], serverNow: new Date().toISOString() };
  const [, pendRes] = await Promise.all([
    getCatalog().catch(() => []),
    api.get('/readings/pending'),
  ]);
  const rows = Array.isArray(pendRes.data) ? pendRes.data : [];
  const items = rows
    .filter((item: any) => matchesTypeFilter(item.kind, types))
    .map((item: any) => {
      const adv = lookupAdvisorDisplay(item.advisor);
      const kindName = KIND_META[item.kind as KindCode]?.name || item.kind;
      return {
        id: item.id,
        advisorName: adv.name,
        advisorAvatarUrl: adv.avatarUrl,
        fortuneType: kindName,
        createdAt: item.createdAt,
        readyAt: item.readyAt,
      };
    });
  return { items, serverNow: new Date().toISOString() };
};

/* ---------- Daily Horoscope ---------- */
export const getDailyHoroscope = async (sign: string): Promise<any> => {
  const slug = SIGN_TO_TR[sign.trim().toLowerCase()] || sign.trim().toLowerCase();
  const res = await api.get(`/daily/${slug}?locale=tr`);
  return { success: true, data: res.data?.body ?? '' };
};

/* ---------- Tarot ---------- */
export const getTarotCards = async (): Promise<any> => {
  const res = await api.get('/catalog/decks/legacy-tarot/cards');
  const rows = Array.isArray(res.data) ? res.data : [];
  return {
    success: true,
    data: rows.map((c: any) => ({
      id: c.code,
      code: c.code,
      title: c.title,
      imageUrl: `${c.code}.png`,
    })),
  };
};

export const sendTarotFortune = async (
  cardIds: string[],
  comment: string,
  advisorId: string | number,
  _advisorPrice: number
): Promise<any> => {
  try {
    const quote = await createQuote('tarot', advisorId);
    const res = await api.post(`/quotes/${quote.id}/confirm`, {
      requestKey: newUuid(),
      note: comment.trim(),
      cards: cardIds,
    });
    eventBus.emit('balanceGuncellendi', undefined);
    eventBus.emit('unreadRefresh', undefined);
    return {
      success: true,
      message: 'İsteğiniz alındı. Tarot yorumunuz kısa sürede hazır olacak.',
      readingId: res.data?.readingId,
    };
  } catch (err) {
    throw friendlyError(err);
  }
};

/* ---------- Astroloji & Rüya Ortak Gönderim ---------- */
async function sendStarMapFortune(payload: any): Promise<any> {
  try {
    const { lat, lon } = resolveTurkeyCoords(payload.city);
    const quote = await createQuote('natal', payload.advisorId);
    const res = await api.post(`/quotes/${quote.id}/confirm`, {
      requestKey: newUuid(),
      chart: {
        date: toYmd(payload.birthDate),
        time: toHms(payload.birthTime),
        latitude: lat,
        longitude: lon,
        zone: EUROPE_ISTANBUL,
      },
    });
    eventBus.emit('balanceGuncellendi', undefined);
    return { success: true, readingId: res.data?.readingId };
  } catch (err) {
    throw friendlyError(err);
  }
}

async function sendSolarReturnFortune(payload: any): Promise<any> {
  try {
    const { lat, lon } = resolveTurkeyCoords(payload.city);
    const quote = await createQuote('solar', payload.advisorId);
    const res = await api.post(`/quotes/${quote.id}/confirm`, {
      requestKey: newUuid(),
      solarReturn: {
        birth: {
          date: toYmd(payload.birthDate),
          time: toHms(payload.birthTime),
          latitude: lat,
          longitude: lon,
          zone: EUROPE_ISTANBUL,
        },
        year: Number(payload.solarYear) || new Date().getFullYear(),
        latitude: lat,
        longitude: lon,
        zone: EUROPE_ISTANBUL,
      },
    });
    eventBus.emit('balanceGuncellendi', undefined);
    return { success: true, readingId: res.data?.readingId };
  } catch (err) {
    throw friendlyError(err);
  }
}

async function sendTransitFortune(payload: any): Promise<any> {
  try {
    const { lat, lon } = resolveTurkeyCoords(payload.city);
    const quote = await createQuote('transit', payload.advisorId);
    const res = await api.post(`/quotes/${quote.id}/confirm`, {
      requestKey: newUuid(),
      transit: {
        birth: {
          date: toYmd(payload.birthDate),
          time: toHms(payload.birthTime),
          latitude: lat,
          longitude: lon,
          zone: EUROPE_ISTANBUL,
        },
        startDate: toYmd(payload.startDate),
        endDate: toYmd(payload.endDate),
      },
    });
    eventBus.emit('balanceGuncellendi', undefined);
    return { success: true, readingId: res.data?.readingId };
  } catch (err) {
    throw friendlyError(err);
  }
}

async function sendDreamFortune(payload: any): Promise<any> {
  try {
    const quote = await createQuote('dream', payload.advisorId);
    const res = await api.post(`/quotes/${quote.id}/confirm`, {
      requestKey: newUuid(),
      note: String(payload.dreamText || '').trim(),
      cards: [],
    });
    eventBus.emit('balanceGuncellendi', undefined);
    return { success: true, readingId: res.data?.readingId };
  } catch (err) {
    throw friendlyError(err);
  }
}

/* ---------- Aşk Uyumu ---------- */
async function sendLoveCompatibility(payload: LoveCompatibilityPayload): Promise<string> {
  try {
    const coordsA = resolveTurkeyCoords(payload.partnerA?.city);
    const coordsB = resolveTurkeyCoords(payload.partnerB?.city);
    const quote = await createQuote('compatibility', payload.advisorId);
    await api.post(`/quotes/${quote.id}/confirm`, {
      requestKey: newUuid(),
      compatibility: {
        first: {
          date: toYmd(payload.partnerA.birthDate),
          time: payload.partnerA.isTimeKnown ? toHms(payload.partnerA.birthTime) : null,
          latitude: coordsA.lat,
          longitude: coordsA.lon,
          zone: EUROPE_ISTANBUL,
        },
        second: {
          date: toYmd(payload.partnerB.birthDate),
          time: payload.partnerB.isTimeKnown ? toHms(payload.partnerB.birthTime) : null,
          latitude: coordsB.lat,
          longitude: coordsB.lon,
          zone: EUROPE_ISTANBUL,
        },
        secondPersonConsent: true,
      },
    });
    eventBus.emit('balanceGuncellendi', undefined);
    return 'İsteğiniz alındı. Yorumunuz kısa sürede hazır olacak.';
  } catch (err) {
    throw friendlyError(err);
  }
}

/* ---------- ✨ Günlük Niyet ---------- */
export const getDailyIntention = async (): Promise<DailyIntentionDto> => {
  try {
    const res = await api.get('/daily/intention?locale=tr');
    const body = String(res.data?.body || '').trim();
    if (!body) throw new Error('Niyet verisi alınamadı.');
    return { id: String(res.data?.day || istanbulTodayYmd()), text: body };
  } catch (err: any) {
    const serverMessage = err?.response?.data?.message;
    if (serverMessage) throw new Error(String(serverMessage));
    throw err;
  }
};

/* ---------- Detail & Feedback ---------- */
export const getFortuneDetail = async (fortuneId: string): Promise<any> => {
  await getCatalog().catch(() => []);
  const response = await api.get(`/readings/${fortuneId}`);
  const d = response.data || {};
  const adv = lookupAdvisorDisplay(d.advisor);
  const kindName = KIND_META[d.kind as KindCode]?.name || d.kind || 'Fal';
  const rTitle = d.result?.title ? String(d.result.title).trim() : '';
  const rMsg = d.result?.message ? String(d.result.message).trim() : '';
  const combined = rTitle && rMsg ? `${rTitle}\n\n${rMsg}` : rMsg || rTitle || '';
  return {
    id: d.id,
    kind: d.kind,
    fortuneType: kindName,
    advisorName: adv.name,
    advisorAvatarUrl: adv.avatarUrl,
    createdAt: d.readyAt || new Date().toISOString(),
    resultText: combined,
    content: combined,
    message: combined,
    isLiked: d.liked ?? null,
    isUnread: !d.readAt,
    isRead: Boolean(d.readAt),
    readAt: d.readAt,
    state: d.state,
    cards: d.cards || [],
    chart: d.chart || null,
  };
};

export const submitFortuneFeedback = async (fortuneId: string, isLiked: boolean): Promise<any> => {
  await api.post(`/readings/${fortuneId}/like`, { liked: isLiked });
  return { success: true };
};

/* ---------- 🔎 Günlük Kart Durumu ---------- */
export const getDailyCardStatus = async (): Promise<DailyCardStatusDto> => {
  const today = istanbulTodayYmd();
  try {
    const saved = await AsyncStorage.getItem(DAILY_CARD_DAY_KEY);
    return {
      alreadyOpened: saved === today,
      hasCard: true,
      date: today,
    };
  } catch {
    return { alreadyOpened: false, hasCard: true, date: today };
  }
};

/* ---------- 🃏 Günlük Kart ---------- */
export const getDailyCard = async (): Promise<DailyCardDto> => {
  const res = await api.post('/daily/card');
  const d = res.data || {};
  const day = String(d.day || istanbulTodayYmd());
  await AsyncStorage.setItem(DAILY_CARD_DAY_KEY, day).catch(() => {});
  const cardCode = String(d.card || '');
  const title = String(d.title || '').trim() || formatCardPretty(cardCode) || 'Günün Kartı';
  const aiMessage = String(d.message || '').trim();
  const aiMotto = String(d.motto || '').trim();
  return {
    title,
    message:
      aiMessage ||
      `Bugünün enerjisi sana "${title}" kartını getirdi. Sezgilerine güven, karşına çıkan işaretleri dinginlikle fark et ve kalbinin yönünü dinle.`,
    motto: aiMotto || `${title} • İçsel sezgin bugünkü en güçlü pusulan.`,
    date: day,
    alreadyOpened: Boolean(d.alreadyDrawn),
  };
};

/* ---------- 📌 Unread Count & Mark Read ---------- */
export const getUnreadCount = async (): Promise<number> => {
  try {
    const res = await api.get('/notifications');
    return Number(res.data?.unreadCount ?? 0);
  } catch {
    return 0;
  }
};

export const markFortuneRead = async (fortuneId: string): Promise<boolean> => {
  try {
    await api.post(`/readings/${fortuneId}/read`);
    return true;
  } catch {
    return false;
  }
};

/* ---------- El Falı ---------- */
export const uploadPalmFortune = async (
  advisorId: string | number,
  images: { uri: string; name?: string; type?: string }[],
  _advisorPrice: number
): Promise<any> => {
  try {
    const valid = images.filter((i) => !!i?.uri).slice(0, 1);
    if (valid.length < 1) {
      throw new Error('Lütfen avuç içi fotoğrafını seçin.');
    }
    const quote = await createQuote('palm', advisorId);
    const formData = new FormData();
    formData.append('requestKey', newUuid());
    formData.append('note', '');
    valid.forEach((img, i) => {
      formData.append(`photo${i + 1}`, {
        uri: Platform.OS === 'android' ? img.uri : img.uri.replace('file://', ''),
        name: img.name || `palm_${i + 1}.jpg`,
        type: img.type || 'image/jpeg',
      } as any);
    });
    const res = await api.post(`/quotes/${quote.id}/confirm-palm`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000,
    });
    eventBus.emit('balanceGuncellendi', undefined);
    return { success: true, readingId: res.data?.readingId };
  } catch (err) {
    throw friendlyError(err);
  }
};

/* ---------- Katina / İskambil / Melek Kartları ---------- */
export const getDeckCards = async (deck: 'katina' | 'katina_v2' | 'iskambil' | 'angel') => {
  const res = await api.get<Array<{ code: string; assetKey: string; title: string }>>(`/catalog/decks/${deck}/cards`);
  return (res.data || []).map((c, idx) => ({
    id: idx + 1,
    code: c.code,
    name: c.title || formatCardPretty(c.code),
    imageUrl: 'tarot-card.png',
  }));
};

export const sendDeckFortune = async (
  kind: 'katina' | 'iskambil' | 'angel',
  payload: { advisorId: string | number; selectedCards: string[]; intention?: string; expectedAmount?: number }
): Promise<any> => {
  try {
    const quote = kind === 'katina'
      ? (await api.post('/quotes', { kind, advisor: String(payload.advisorId), cardCount: payload.selectedCards.length })).data
      : await createQuote(kind, payload.advisorId);
    if (kind === 'katina' && payload.expectedAmount !== undefined && Number(quote.amount) !== payload.expectedAmount) {
      throw new Error('Fiyat güncellendi. Güncel fiyatı görmek için yorumcu seçimine dönüp tekrar dene.');
    }
    const res = await api.post(`/quotes/${quote.id}/confirm`, {
      requestKey: newUuid(),
      note: (payload.intention || '').trim(),
      cards: payload.selectedCards,
    });
    eventBus.emit('balanceGuncellendi', undefined);
    return { success: true, readingId: res.data?.readingId };
  } catch (err) {
    throw friendlyError(err);
  }
};

/* ---------- Numeroloji ---------- */
export const sendNumerologyFortune = async (payload: {
  advisorId: string | number;
  fullName: string;
  birthDate: Date | string;
  focus?: string;
  expectedAmount?: number;
}): Promise<any> => {
  try {
    const quote = await createQuote('numerology', payload.advisorId);
    if (payload.expectedAmount !== undefined && Number(quote.amount) !== payload.expectedAmount) {
      throw new Error('Fiyat güncellendi. Güncel fiyatı görmek için yorumcu seçimine dönüp tekrar dene.');
    }
    const note = `Ad Soyad: ${payload.fullName.trim()}\nDoğum Tarihi: ${toYmd(payload.birthDate)}${
      payload.focus?.trim() ? `\nOdak / Niyet: ${payload.focus.trim()}` : ''
    }`;
    const res = await api.post(`/quotes/${quote.id}/confirm`, {
      requestKey: newUuid(),
      note,
      cards: [],
    });
    eventBus.emit('balanceGuncellendi', undefined);
    return { success: true, readingId: res.data?.readingId };
  } catch (err) {
    throw friendlyError(err);
  }
};

/* ---------- Kariyer / Lunar / Karmik Astroloji ---------- */
export const sendChartFocusFortune = async (
  kind: 'career_astro' | 'lunar' | 'karmic',
  payload: any
): Promise<any> => {
  try {
    const { lat, lon } = resolveTurkeyCoords(payload.city);
    const quote = await createQuote(kind, payload.advisorId);
    const res = await api.post(`/quotes/${quote.id}/confirm`, {
      requestKey: newUuid(),
      chart: {
        date: toYmd(payload.birthDate),
        time: payload.isTimeKnown === false ? null : toHms(payload.birthTime),
        latitude: lat,
        longitude: lon,
        zone: EUROPE_ISTANBUL,
      },
    });
    eventBus.emit('balanceGuncellendi', undefined);
    return { success: true, readingId: res.data?.readingId };
  } catch (err) {
    throw friendlyError(err);
  }
};

/* ---------- Canlı Gökyüzü, Burç Ekstra, Seri, Sarkac, Rüya Sözlüğü, Mini Uyum, Yükselen ---------- */
export const getLiveSky = async () => {
  const res = await api.get('/daily/sky');
  return res.data;
};

export const getHoroscopeExtra = async (sign: string) => {
  const trSign = SIGN_TO_TR[sign.toLowerCase()] || sign.toLowerCase();
  const res = await api.get(`/daily/horoscope-extra?sign=${encodeURIComponent(trSign)}`);
  return res.data;
};

export const getMiniCompatibility = async (signA: string, signB: string) => {
  const a = SIGN_TO_TR[signA.toLowerCase()] || signA.toLowerCase();
  const b = SIGN_TO_TR[signB.toLowerCase()] || signB.toLowerCase();
  const res = await api.get(`/daily/mini-compat?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`);
  return res.data;
};

export const getDailyCheckinStatus = async () => {
  const res = await api.get('/daily/checkin');
  return res.data;
};

export const claimDailyCheckin = async () => {
  const res = await api.post('/daily/checkin');
  eventBus.emit('balanceGuncellendi', undefined);
  return res.data;
};

export async function getPendulumFreeAvailable(): Promise<boolean> {
  const { data } = await api.get('/daily/pendulum/status');
  if (typeof data?.freeAvailable !== 'boolean') throw new Error('Sarkaç hakkı alınamadı.');
  return data.freeAvailable;
}

export const askPendulum = async (question: string, useAmethyst = false, requestId?: string) => {
  try {
    const res = await api.post('/daily/pendulum', { question, useAmethyst, requestId }, { timeout: 30000 });
    if (!res.data?.usedFree) {
      eventBus.emit('balanceGuncellendi', undefined);
    }
    return res.data;
  } catch (err: any) {
    if (err?.response?.status === 402 && err?.response?.data?.needsPayment) {
      const error: any = new Error(err.response.data.message || 'Ek sarkaç sorusu için 5 Ametist gereklidir.');
      error.needsPayment = true;
      error.insufficientBalance = Boolean(err.response.data.insufficientBalance);
      error.cost = Number(err.response.data.cost ?? 5);
      throw error;
    }
    if (err?.response?.status === 422 || err?.response?.status === 400 || err?.response?.status === 409 || err?.response?.status === 503) {
      const error: any = new Error(err.response.data?.message || 'Sarkaç yanıtı alınamadı. Lütfen tekrar dene.');
      error.definitive = err.response.status !== 503;
      throw error;
    }
    throw friendlyError(err);
  }
};

export const startConfessionSession = async () => {
  try {
    const res = await api.post('/daily/confession/start');
    eventBus.emit('balanceGuncellendi', undefined);
    return res.data as { sessionId: string; remainingMessages: number; available: number };
  } catch (err: any) {
    if (err?.response?.status === 402) {
      throw new Error(err.response?.data?.message || 'Yetersiz Ametist bakiyesi (25 Ametist gerekir).');
    }
    throw friendlyError(err);
  }
};

export const sendConfessionMessage = async (sessionId: string, message: string, context?: string) => {
  try {
    const res = await api.post('/daily/confession/message', { sessionId, message, context }, { timeout: 35000 });
    return res.data as { reply: string; remainingMessages: number };
  } catch (err: any) {
    const custom: any = friendlyError(err);
    if (err?.response?.data?.message) {
      custom.message = err.response.data.message;
    }
    if (typeof err?.response?.data?.remainingMessages === 'number') {
      custom.remainingMessages = err.response.data.remainingMessages;
    }
    throw custom;
  }
};

export const endConfessionSession = async (sessionId: string) => {
  try {
    await api.delete(`/daily/confession/${sessionId}`);
  } catch {}
};

export const searchDreamSymbols = async (q = '') => {
  const res = await api.get(`/daily/dream-symbols?q=${encodeURIComponent(q)}`);
  return res.data as Array<{ slug: string; title: string; summary: string }>;
};

export const calculateRisingSign = async (payload: {
  birthDate: Date | string;
  birthTime: Date | string | null;
  isTimeKnown: boolean;
  city: string;
}) => {
  try {
    const { lat, lon } = resolveTurkeyCoords(payload.city);
    const res = await api.post('/astrology/rising-calc', {
      date: toYmd(payload.birthDate),
      time:
        payload.isTimeKnown && payload.birthTime
          ? toHms(
              payload.birthTime instanceof Date
                ? formatLocalHM(payload.birthTime)
                : payload.birthTime
            )
          : null,
      latitude: lat,
      longitude: lon,
      zone: EUROPE_ISTANBUL,
    });
    return res.data as {
      approximate: boolean;
      sunSign: string;
      sunDegree: number;
      moonSign: string;
      moonDegree: number;
      risingSign: string | null;
      risingDegree: number | null;
    };
  } catch (err) {
    throw friendlyError(err);
  }
};

export const getAstrologyCalendarUnreadCount = async (): Promise<number> => {
  try {
    const res = await api.get<{ unreadCount?: number }>('/astrology-calendar/unread-count');
    return Number(res.data?.unreadCount || 0);
  } catch {
    return 0;
  }
};

/* ---------- Export Object ---------- */
const fortuneService = {
  getFortuneTypes: async (): Promise<any[]> => {
    const offers = await getCatalog();
    const seen = new Set<string>();
    for (const o of offers) seen.add(o.kind);
    return KIND_ORDER.filter((k) => seen.has(k)).map((k, idx) => ({
      id: idx + 1,
      code: k,
      name: KIND_META[k].name,
      description: KIND_META[k].description,
      iconUrl: KIND_META[k].iconUrl,
      pageUrl: 'Commentator',
    }));
  },
  getFortuneHistory,
  getPendingFortunes,
  getDailyHoroscope,
  getTarotCards,
  sendTarotFortune,
  sendStarMapFortune,
  sendSolarReturnFortune,
  sendTransitFortune,
  sendDreamFortune,
  sendLoveCompatibility,
  uploadPalmFortune,
  getDeckCards,
  sendDeckFortune,
  sendNumerologyFortune,
  sendChartFocusFortune,
  getLiveSky,
  getHoroscopeExtra,
  getMiniCompatibility,
  getDailyCheckinStatus,
  claimDailyCheckin,
  askPendulum,
  startConfessionSession,
  extendConfessionSession: async (id: string, pack: number) => {
    const res = await api.post(`/daily/confession/${id}/extend/${pack}`);
    eventBus.emit('balanceGuncellendi', undefined);
    return res.data as { remainingMessages: number };
  },
  sendConfessionMessage,
  endConfessionSession,
  searchDreamSymbols,
  calculateRisingSign,
  getDailyIntention,
  getFortuneDetail,
  submitFortuneFeedback,
  getDailyCardStatus,
  getDailyCard,
  getUnreadCount,
  getAstrologyCalendarUnreadCount,
  markFortuneRead,
};

export default fortuneService;
