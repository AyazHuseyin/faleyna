// src/services/userService.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from './api';
import { zodiacSlugFromDate } from '../utils/zodiacFromDate';

export interface BalanceWithVersions {
  balance: number;
  androidVersion?: string | null;
  iosVersion?: string | null;
}

/** Cüzdan: kullanılabilir Ametist bakiyesi. (Sürüm kontrolü App.tsx'te /app/version ile yapılır.) */
export const getMyBalanceWithVersions = async (): Promise<BalanceWithVersions> => {
  const response = await api.get('/wallet');
  return {
    balance: Number(response.data?.available ?? 0),
    androidVersion: null,
    iosVersion: null,
  };
};

export const getMyBalance = async (): Promise<number> => {
  const { balance } = await getMyBalanceWithVersions();
  return balance;
};

// ===== PROFİL =====

export interface UserProfile {
  id: number;
  fullName: string;
  name: string;
  surname: string;
  email: string;
  birthDate?: string;
  birthCity?: string;
  gender?: string;
  relationshipStatus?: string;
  jobStatus?: string;
  phone?: string;
}

type ProfileExtras = Pick<UserProfile, 'birthDate' | 'birthCity' | 'gender' | 'relationshipStatus' | 'jobStatus' | 'phone'>;

const EXTRAS_KEY = 'faleyna.profile.extras.v1';

async function loadExtras(): Promise<ProfileExtras> {
  try {
    const raw = await AsyncStorage.getItem(EXTRAS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export async function clearProfileExtras() {
  try {
    await AsyncStorage.removeItem(EXTRAS_KEY);
  } catch {}
}

/** Ekranlar doğum tarihi/cinsiyet gibi bilgileri cihazdan okur (sunucuya yalnızca ad gider). */
export async function getStoredProfileExtras(): Promise<ProfileExtras> {
  return loadExtras();
}

export const getProfile = async (): Promise<UserProfile> => {
  const response = await api.get('/profile');
  const d = response.data || {};
  const fullName = String(d.displayName || '').trim();
  const [name, ...rest] = fullName.split(/\s+/);
  const extras = await loadExtras();
  return {
    id: 0,
    fullName,
    name: name || '',
    surname: rest.join(' '),
    email: String(d.email || ''),
    ...extras,
  };
};

export type UpdateProfileInput = Partial<UserProfile>;

interface UpdateProfileResponse {
  success: boolean;
  message: string;
}

export const updateProfile = async (
  profileData: UpdateProfileInput
): Promise<UpdateProfileResponse> => {
  try {
    const current = await loadExtras();
    const next: ProfileExtras = {
      ...current,
      ...(profileData.birthDate !== undefined ? { birthDate: profileData.birthDate } : {}),
      ...(profileData.birthCity !== undefined ? { birthCity: profileData.birthCity } : {}),
      ...(profileData.gender !== undefined ? { gender: profileData.gender } : {}),
      ...(profileData.relationshipStatus !== undefined ? { relationshipStatus: profileData.relationshipStatus } : {}),
      ...(profileData.jobStatus !== undefined ? { jobStatus: profileData.jobStatus } : {}),
      ...(profileData.phone !== undefined ? { phone: profileData.phone } : {}),
    };
    await AsyncStorage.setItem(EXTRAS_KEY, JSON.stringify(next));

    const display =
      profileData.fullName ?? [profileData.name, profileData.surname].filter(Boolean).join(' ');
    if (display && display.trim()) {
      await api.patch('/profile', { displayName: display.trim().slice(0, 100) });
    }
    if (next.birthDate) {
      const slug = zodiacSlugFromDate(next.birthDate);
      if (slug) {
        api.put('/notifications/preferences', { sunSign: slug }).catch(() => {});
      }
    }
    return { success: true, message: 'Profil güncellendi.' };
  } catch {
    return { success: false, message: 'Güncelleme başarısız' };
  }
};

export const getNotificationPreferences = async (): Promise<{ proactiveEnabled: boolean; sunSign: string | null }> => {
  const res = await api.get('/notifications/preferences');
  return {
    proactiveEnabled: res.data?.proactiveEnabled !== false,
    sunSign: res.data?.sunSign ?? null,
  };
};

export const updateNotificationPreferences = async (payload: { proactiveEnabled?: boolean; sunSign?: string | null }) => {
  await api.put('/notifications/preferences', payload);
};
