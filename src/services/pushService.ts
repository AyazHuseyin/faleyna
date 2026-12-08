// src/services/pushService.ts
import { Linking, NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getToken as getAccessToken } from '../utils/storage';
import api from './api';

const DEVICE_ID_KEY = 'faleyna.deviceId';
const RESUME_THROTTLE_MS = 30_000;

let inFlight = false;
let lastResumeAttempt = 0;

export async function getNotificationPermissionStatus(): Promise<boolean> {
  try {
    const status = await NativeModules.FaleynaDevice?.getNotificationStatus?.();
    return status === 'granted';
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const status = await NativeModules.FaleynaDevice?.requestNotificationPermission?.();
    return status === 'granted';
  } catch {
    return false;
  }
}

export async function openNotificationSettings(): Promise<void> {
  try {
    await Linking.openSettings();
  } catch {}
}

export async function registerDeviceToken(): Promise<string | null> {
  if (inFlight) return null;
  inFlight = true;
  try {
    const accessToken = await getAccessToken();
    if (!accessToken) return null;

    const deviceInfo = await NativeModules.FaleynaDevice?.getDeviceInfo?.();
    const deviceId: string | undefined = deviceInfo?.deviceId;
    if (!deviceId) return null;

    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    const pushToken: string | null = deviceInfo?.pushToken ?? null;

    await api.post('/devices', {
      deviceId,
      platform,
      pushToken,
    });

    await AsyncStorage.setItem(DEVICE_ID_KEY, deviceId);
    return pushToken || deviceId;
  } catch {
    return null;
  } finally {
    inFlight = false;
  }
}

export async function unregisterDevice(): Promise<void> {
  try {
    const deviceId = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (!deviceId) return;
    await api.delete(`/devices/${deviceId}`);
  } catch {}
}

export function attachOnTokenRefresh(): () => void {
  return () => {};
}

export async function ensurePushRegistrationOnResume(): Promise<void> {
  const now = Date.now();
  if (now - lastResumeAttempt < RESUME_THROTTLE_MS) return;
  lastResumeAttempt = now;
  await registerDeviceToken();
}
