// src/services/purchaseService.ts
import api from './api';

export type ServiceResponse<T = any> = {
  success: boolean;
  message?: string;
  data?: T;
};

export type PurchaseResultDto = {
  newBalance: number;
  message: string;
};

export type ConfirmPurchasePayload = {
  productId: string;
  transactionId: string;
  provider?: 'google_play' | 'app_store' | 'revenuecat';
  rawPayload?: string | null;
  amount?: string | number | null;
  price?: string | number | null;
  previousBalance?: number;
};

const REASON_TR: Record<string, string> = {
  'purchase:google_play': 'Google Play Ametist',
  'purchase:app_store': 'App Store Ametist',
  ad_reward: 'Reklam Ödülü',
};

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * RevenueCat webhook'u (/api/v1/webhooks/revenuecat) cüzdanı otomatik günceller.
 * İstemci tarafında cüzdan bakiyesinin güncellenmesini kısa aralıkla kontrol eder.
 */
export async function confirmPurchase(
  payload: ConfirmPurchasePayload
): Promise<ServiceResponse<PurchaseResultDto>> {
  let latestBalance = Number(payload.previousBalance ?? 0);
  for (let i = 0; i < 5; i++) {
    try {
      const { data } = await api.get('/wallet');
      latestBalance = Number(data?.available ?? latestBalance);
      if (payload.previousBalance == null || latestBalance > payload.previousBalance) {
        break;
      }
    } catch {}
    await delay(1200);
  }
  return {
    success: true,
    message: 'Satın alma alındı. Ametist bakiyeniz güncellendi.',
    data: {
      newBalance: latestBalance,
      message: 'Satın alma alındı! Ametist bakiyeniz güncellendi.',
    },
  };
}

/** Satın alma geçmişi (/wallet ledger'dan türetilir) */
export async function getPurchaseHistory(skip: number, take: number): Promise<ServiceResponse<any[]>> {
  const { data } = await api.get('/wallet');
  const ledger = Array.isArray(data?.ledger) ? data.ledger : [];
  const purchases = ledger
    .filter(
      (x: any) =>
        typeof x?.reason === 'string' &&
        (x.reason.startsWith('purchase:') || x.reason === 'ad_reward')
    )
    .map((x: any) => ({
      createdAt: x.createdAt,
      productName: `${x.availableDelta > 0 ? `+${x.availableDelta}` : x.availableDelta} Ametist (${
        REASON_TR[x.reason] || x.reason
      })`,
      price: null,
    }));

  return {
    success: true,
    data: purchases.slice(skip, skip + take),
  };
}
