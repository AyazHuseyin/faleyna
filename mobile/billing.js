import {Platform} from 'react-native';
import Purchases from 'react-native-purchases';
import {providers} from './environment';

let configuredFor = null;

function getRevenueCatKey() {
  return Platform.select({
    android: providers.revenueCatAndroidKey,
    ios: providers.revenueCatIosKey,
  });
}

export function isBillingConfigured() {
  return Boolean(getRevenueCatKey());
}

export async function ensurePurchasesConfigured(accountId) {
  const apiKey = getRevenueCatKey();
  if (!apiKey) return false;
  if (!configuredFor) {
    Purchases.configure({apiKey, appUserID: accountId || undefined});
    configuredFor = accountId || 'anonymous';
  } else if (accountId && configuredFor !== accountId) {
    await Purchases.logIn(accountId);
    configuredFor = accountId;
  }
  return true;
}

export async function fetchStoreOffers(productIds, accountId) {
  const ready = await ensurePurchasesConfigured(accountId);
  if (!ready) return {};
  const map = {};
  try {
    const offerings = await Purchases.getOfferings();
    const pkgs = offerings?.current?.availablePackages || [];
    for (const pkg of pkgs) {
      if (pkg?.product?.identifier) {
        map[pkg.product.identifier] = {pkg, priceString: pkg.product.priceString};
      }
    }
    const missing = productIds.filter(id => !map[id]);
    if (missing.length > 0) {
      const products = await Purchases.getProducts(missing);
      for (const prod of products || []) {
        map[prod.identifier] = {product: prod, priceString: prod.priceString};
      }
    }
  } catch {}
  return map;
}

export async function buyStorePack(productId, accountId, storeOffer) {
  const ready = await ensurePurchasesConfigured(accountId);
  if (!ready) {
    return {ok: false, reason: 'not_configured'};
  }
  try {
    if (storeOffer?.pkg) {
      await Purchases.purchasePackage(storeOffer.pkg);
      return {ok: true};
    }
    let prod = storeOffer?.product;
    if (!prod) {
      const products = await Purchases.getProducts([productId]);
      prod = products?.find(p => p.identifier === productId);
    }
    if (!prod) {
      return {ok: false, reason: 'product_missing'};
    }
    await Purchases.purchaseStoreProduct(prod);
    return {ok: true};
  } catch (e) {
    if (e?.userCancelled) {
      return {ok: false, reason: 'cancelled'};
    }
    return {ok: false, reason: 'failed', message: e?.message};
  }
}

export async function restoreStorePurchases(accountId) {
  const ready = await ensurePurchasesConfigured(accountId);
  if (!ready) return {ok: false, reason: 'not_configured'};
  try {
    await Purchases.restorePurchases();
    return {ok: true};
  } catch (e) {
    return {ok: false, reason: 'failed', message: e?.message};
  }
}
