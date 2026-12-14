// src/configs/env.ts
// Tek yerden ortam ayarları. Canlı sunucu: https://api.faleyna.com
export const API_ORIGIN = 'https://api.faleyna.com';
export const API_BASE = `${API_ORIGIN}/api/v1`;
export const HUB_URL = `${API_ORIGIN}/hubs/readings`;

export const PRIVACY_URL = 'https://faleyna.com/privacy.html';
export const TERMS_URL = 'https://faleyna.com/terms.html';
export const SUPPORT_URL = 'https://faleyna.com/support.html';
export const ACCOUNT_DELETION_URL = 'https://faleyna.com/account-deletion.html';

export const GOOGLE_WEB_CLIENT_ID =
  '840865810261-sv09ra3k8fpatftap8r3gv6g0ta39bf8.apps.googleusercontent.com';
export const GOOGLE_IOS_CLIENT_ID =
  '840865810261-l30ata1juqj19uk9th06t1pcn1pg1gsj.apps.googleusercontent.com';

export const REVENUECAT_ANDROID_KEY = 'goog_YEXomWGcMHiRxnQFVrQBOWrkPby';
export const REVENUECAT_IOS_KEY = 'appl_GpwSIgLzJAzviVwWJWPIWUhRMbD';

export const STORE_URL_ANDROID = 'https://play.google.com/store/apps/details?id=com.faleyna';
export const STORE_URL_IOS = 'https://apps.apple.com/app/id6761538206';

/** Sunucunun sorduğu rıza kodları (db: app.policy). */
export const ALL_POLICIES = ['age_18', 'terms', 'privacy'];
