// src/services/api.ts
import axios, { AxiosRequestConfig, AxiosError, AxiosHeaders } from 'axios';
import {
  getToken,
  getRefreshToken,
  saveToken,
  saveRefreshToken,
  removeToken,
  removeRefreshToken,
} from '../utils/storage';
import { Platform } from 'react-native';
import { API_BASE } from '../configs/env';

// Axios örneği (canlı Faleyna API v1)
const api = axios.create({
  baseURL: API_BASE,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
    'X-Platform': Platform.OS,
  },
});

// 🔓 Token eklenmeyecek endpoint'ler (path kısmı)
const EXCLUDED_ENDPOINTS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/oauth',
  '/auth/verify-email',
  '/auth/resend-verification',
  '/auth/forgot-password',
  '/auth/reset-password',
];

interface CustomAxiosRequestConfig extends AxiosRequestConfig {
  _retry?: boolean;
}

function setAuthHeader(headers: any, token: string) {
  if (headers && typeof (headers as AxiosHeaders).set === 'function') {
    (headers as AxiosHeaders).set('Authorization', `Bearer ${token}`);
  } else if (headers) {
    headers['Authorization'] = `Bearer ${token}`;
  }
}

api.interceptors.request.use(async (config) => {
  const path = config.url || '';
  const shouldSkip = EXCLUDED_ENDPOINTS.some((endpoint) => path.endsWith(endpoint));
  if (!shouldSkip) {
    const token = await getToken();
    if (token) setAuthHeader(config.headers, token);
  }
  return config;
});

// 🔁 Refresh mekanizması
let isRefreshing = false;
let failedQueue: {
  resolve: (token: string) => void;
  reject: (error: any) => void;
}[] = [];

const processQueue = (error: any, token: string | null) => {
  failedQueue.forEach((p) => {
    if (error) p.reject(error);
    else p.resolve(token!);
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as CustomAxiosRequestConfig | undefined;
    const reqUrl = originalRequest?.url || '';

    if (
      originalRequest &&
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !EXCLUDED_ENDPOINTS.some((endpoint) => reqUrl.endsWith(endpoint))
    ) {
      originalRequest._retry = true;

      if (isRefreshing) {
        return new Promise<string>((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          setAuthHeader(originalRequest.headers, token);
          return api(originalRequest);
        });
      }

      isRefreshing = true;

      try {
        const refreshToken = await getRefreshToken();
        if (!refreshToken) throw new Error('no_refresh_token');
        const res = await api.post('/auth/refresh', { refreshToken });

        const newAccessToken: string = (res.data as any).accessToken;
        const newRefreshToken: string = (res.data as any).refreshToken;

        await saveToken(newAccessToken);
        await saveRefreshToken(newRefreshToken);

        processQueue(null, newAccessToken);

        setAuthHeader(originalRequest.headers, newAccessToken);
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        await removeToken();
        await removeRefreshToken();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

/** Sunucunun döndürdüğü makine kodunu (ör. insufficient_balance) çıkarır. */
export function apiErrorCode(err: any): string {
  return String(err?.response?.data?.code || err?.code || '');
}

export default api;
