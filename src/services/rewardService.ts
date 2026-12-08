// src/services/rewardService.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from './api';
import { EUROPE_ISTANBUL } from '../utils/turkeyCoords';

const DAILY_CAP = 10;
const REWARD_PER_AD = 5;
const STORAGE_KEY = 'faleyna.adReward.daily.v1';

function todayYmd(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: EUROPE_ISTANBUL }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function newUuid(): string {
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function readTodayCount(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return parsed?.day === todayYmd() ? Number(parsed.count || 0) : 0;
  } catch {
    return 0;
  }
}

async function writeTodayCount(count: number): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ day: todayYmd(), count }));
  } catch {}
}

export const getRewardStatus = async () => {
  const count = await readTodayCount();
  const remainingQuota = Math.max(0, DAILY_CAP - count);
  return {
    canWatch: remainingQuota > 0,
    canWatchAd: remainingQuota > 0,
    remainingQuota,
    remaining: remainingQuota,
    dailyCap: DAILY_CAP,
    rewardPerAd: REWARD_PER_AD,
  };
};

/** 🟢 Reklam izleme karşılığında ödül kazan */
export const watchAdReward = async () => {
  try {
    const count = await readTodayCount();
    if (count >= DAILY_CAP) {
      return { success: false, message: 'Bugünkü reklam izleme limitine ulaştınız.' };
    }
    const res = await api.post('/wallet/ad-reward', {
      network: 'admob',
      eventId: newUuid(),
      amount: REWARD_PER_AD,
    });
    const nextCount = res.data?.credited ? count + 1 : count;
    await writeTodayCount(nextCount);
    const walletRes = await api.get('/wallet');
    const newBalance = Number(walletRes.data?.available ?? 0);
    return {
      success: true,
      data: {
        newBalance,
        remainingQuota: Math.max(0, DAILY_CAP - nextCount),
        message: `${REWARD_PER_AD} Ametist kazandınız!`,
      },
    };
  } catch {
    throw new Error('Reklam izlenemedi.');
  }
};

/** 🟢 Daily Card için reklam izleme */
export const watchAdForDailyCard = async () => {
  return { success: true, data: true };
};
