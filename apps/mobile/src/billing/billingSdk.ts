import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';
import type { ProductSubscriptionAndroid, PurchaseAndroid } from 'react-native-iap';

import { appEnv, isBillingConfigured } from '@/config/env';

export type PlaySubscription = ProductSubscriptionAndroid;
export type PlayPurchase = PurchaseAndroid;

async function connectToPlay() {
  if (Platform.OS !== 'android' || isRunningInExpoGo() || !isBillingConfigured(appEnv)) {
    return null;
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Defer native loading until after the Expo Go guard.
  const sdk: typeof import('react-native-iap') = require('react-native-iap');
  if (!(await sdk.initConnection())) {
    throw new Error('Could not connect to Google Play Billing.');
  }
  return sdk;
}

/** Connects to Play. Returns false when Play Billing is disabled for this build. */
export async function connectBilling(): Promise<boolean> {
  return (await connectToPlay()) !== null;
}

/** Loads the configured subscriptions with Play's localized prices and eligible offers. */
export async function fetchSubscriptions(): Promise<PlaySubscription[]> {
  const sdk = await connectToPlay();
  if (!sdk) return [];

  const { weeklyId, yearlyId, monthlyId } = appEnv.subscriptions;
  const skus = [...new Set([weeklyId, yearlyId, monthlyId].filter((id) => id !== undefined))];
  const products = await sdk.fetchProducts({ skus, type: 'subs' });
  return (products ?? []).filter(
    (product): product is PlaySubscription =>
      product.platform === 'android' && product.type === 'subs' && skus.includes(product.id),
  );
}

/** Reads held Play purchases for reconciliation and the already-owned check. */
export async function getHeldPurchases(): Promise<PlayPurchase[]> {
  const sdk = await connectToPlay();
  if (!sdk) return [];

  const purchases = await sdk.getAvailablePurchases({ includeSuspendedAndroid: true });
  return purchases.filter((purchase): purchase is PlayPurchase => purchase.store === 'google');
}
