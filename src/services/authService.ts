// src/services/authService.ts
import api, { apiErrorCode } from './api';
import { removeToken, removeRefreshToken, getToken } from '../utils/storage';
import { registerDeviceToken, unregisterDevice } from './pushService';
import { ALL_POLICIES, PRIVACY_URL } from '../configs/env';
import { clearProfileExtras } from './userService';

// Kullanıcı modeli
export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

interface RegisterParams {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  privacyConsent: boolean;
}

interface GoogleLoginParams {
  idToken: string;
  deviceInfo?: string;
  appVersion?: string;
  ipAddress?: string | null;
  displayName?: string | null;
  privacyConsent?: boolean;
  privacyPolicyVersion?: string;
}

interface ResetCodeParams {
  email: string;
  code: string;
}

interface ResetPasswordParams {
  email: string;
  resetToken: string;
  newPassword: string;
}

/** E-posta doğrulanmadan giriş denenirse fırlatılır. */
export class EmailNotVerifiedError extends Error {
  code = 'email_not_verified';
  constructor() {
    super('E-posta adresi doğrulanmadı.');
  }
}

// 🔐 Login  (axios yanıtı: data.accessToken / data.refreshToken)
export const login = async (
  email: string,
  password: string,
  _appVersion?: string,
  _deviceInfo?: string,
  _ipAddress?: string | null
) => {
  try {
    return await api.post('/auth/login', { email, password });
  } catch (err: any) {
    if (err?.response?.status === 403 && apiErrorCode(err) === 'email_not_verified') {
      throw new EmailNotVerifiedError();
    }
    throw err;
  }
};

// 🧾 Register → e-postaya 6 haneli doğrulama kodu gider
export const register = async ({
  firstName,
  lastName,
  email,
  password,
  privacyConsent,
}: RegisterParams): Promise<{ success: boolean; message?: string; verificationRequired?: boolean }> => {
  try {
    const displayName = `${firstName} ${lastName}`.trim().slice(0, 100);
    const res = await api.post('/auth/register', {
      email: email.trim().toLowerCase(),
      password,
      displayName,
      policies: privacyConsent ? ALL_POLICIES : [],
    });
    return { success: true, verificationRequired: !!res.data?.verificationRequired };
  } catch (err: any) {
    const status = err?.response?.status;
    const code = apiErrorCode(err);
    if (status === 409 || code === 'email_exists') {
      return { success: false, message: 'Bu e-posta adresiyle zaten bir hesap var. Giriş yapmayı deneyin.' };
    }
    if (status === 422 || status === 400) {
      return {
        success: false,
        message: 'Bilgileri kontrol edin. Şifre en az 8 karakter olmalı ve gizlilik onayı verilmelidir.',
      };
    }
    throw err;
  }
};

export const verifyEmail = async (email: string, code: string) => {
  await api.post('/auth/verify-email', { email: email.trim().toLowerCase(), code: code.trim() });
};

export const resendVerification = async (email: string) => {
  await api.post('/auth/resend-verification', { email: email.trim().toLowerCase() });
};

// 🙋‍♂️ Me
export async function getCurrentUser(): Promise<User | null> {
  try {
    const res = await api.get('/profile');
    const d = res.data || {};
    const full = String(d.displayName || '').trim();
    const [first, ...rest] = full.split(/\s+/);
    return {
      id: String(d.accountId || ''),
      firstName: first || '',
      lastName: rest.join(' '),
      email: String(d.email || ''),
    };
  } catch {
    return null;
  }
}

// 🔑 Google login (yeni kullanıcıda gizlilik onayı gerekir → 428 biçiminde bildirilir)
export const loginWithGoogle = async ({
  idToken,
  displayName,
  privacyConsent,
}: GoogleLoginParams) => {
  try {
    return await api.post('/auth/oauth', {
      provider: 'google',
      idToken,
      displayName: displayName || null,
      policies: privacyConsent ? ALL_POLICIES : [],
    });
  } catch (err: any) {
    // Yeni hesap + onay verilmemiş → sunucu 422 döner; ekrana "onay gerekli" penceresi göster.
    if (!privacyConsent && err?.response?.status === 422) {
      err.response.status = 428;
      err.response.data = {
        code: 'PRIVACY_CONSENT_REQUIRED',
        policyUrl: PRIVACY_URL,
        policyVersion: '1',
      };
    }
    throw err;
  }
};

// 🍎 Apple login (iOS Sign in with Apple)
export const loginWithApple = async ({
  idToken,
  displayName,
  privacyConsent,
}: GoogleLoginParams) => {
  try {
    return await api.post('/auth/oauth', {
      provider: 'apple',
      idToken,
      displayName: displayName || null,
      policies: privacyConsent ? ALL_POLICIES : [],
    });
  } catch (err: any) {
    if (!privacyConsent && err?.response?.status === 422) {
      err.response.status = 428;
      err.response.data = {
        code: 'PRIVACY_CONSENT_REQUIRED',
        policyUrl: PRIVACY_URL,
        policyVersion: '1',
      };
    }
    throw err;
  }
};

// ---------------------------------------------
// Şifre sıfırlama işlemleri
// ---------------------------------------------

// 1. Mail gönder (reset kodu)
export const requestPasswordReset = (email: string) => {
  return api.post('/auth/forgot-password', { email: email.trim().toLowerCase() });
};

// 2. Kod doğrulama: sunucu kodu yeni şifreyle birlikte tek adımda doğrular.
//    Bu yüzden burada kod yalnızca biçim olarak kontrol edilip bir sonraki ekrana taşınır.
export const vResetCode = async ({ email, code }: ResetCodeParams) => {
  const cleaned = code.trim();
  if (!/^\d{6}$/.test(cleaned)) throw new Error('invalid_code');
  return { data: { resetToken: cleaned, email } };
};

// 3. Yeni şifreyi kaydet
export const resetPassword = async ({ email, resetToken, newPassword }: ResetPasswordParams) => {
  const res = await api.post('/auth/reset-password', {
    email: email.trim().toLowerCase(),
    code: resetToken,
    newPassword,
  });
  return res;
};

// 🚪 Logout
export const logout = async () => {
  try {
    try {
      await unregisterDevice();
    } catch {}
    try {
      if (await getToken()) await api.post('/auth/logout');
    } catch {}
    await removeToken();
    await removeRefreshToken();
    await clearProfileExtras();
    return true;
  } catch {
    return false;
  }
};

// ❌ Hesap silme
export const deleteAccount = async () => {
  try {
    await api.delete('/profile');
    await removeToken();
    await removeRefreshToken();
    await clearProfileExtras();
    return true;
  } catch {
    return false;
  }
};

// ♻️ Hesap yeniden aktifleştirme (yeni sistemde silinen hesap yeniden kayıt olabilir)
export const reactivateAccount = async (_email: string) => {
  return { success: false, message: 'Silinen hesap yeniden etkinleştirilemez. Aynı e-posta ile yeniden kayıt olabilirsiniz.' };
};

// ✅ Login başarıdan sonra tek sefer push senkronu (tokenler kaydedildikten SONRA çağır)
export async function syncPushAfterLogin(): Promise<void> {
  await registerDeviceToken();
}
