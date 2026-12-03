import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';

import { purchaseSubscription, restoreHeldPurchases, type PurchaseOutcome, type PurchaseStartOutcome } from '@/billing/purchase';
import { createPurchasePort, loadPlaySubscriptions } from '@/billing/purchasePort';
import { notifyPaywallDismissedWithoutPurchase } from '@/ads/useInterstitialTriggers';
import { appEnv, isBillingConfigured } from '@/config/env';
import { PaywallScreen, toPaywallProducts, type PaywallProduct, type PaywallStatus } from '@/premium/PaywallScreen';

const purchasePort = createPurchasePort();

// Full-screen modal (R-24). Every way out goes through `leave`: × , hardware Back and a finished purchase.
// While a purchase or restore is busy, both × and Back are blocked, so a dismissal cannot race the Play sheet.
export default function PaywallRoute() {
  const router = useRouter();
  const billingOn = isBillingConfigured(appEnv);
  const [products, setProducts] = useState<PaywallProduct[]>([]);
  const [priceLoadFailed, setPriceLoadFailed] = useState(false);
  const [status, setStatus] = useState<PaywallStatus>('idle');
  const leftRef = useRef(false);

  // Runs once. `dismissedWithoutPurchase` feeds the interstitial policy; a purchase must not count.
  const leave = useCallback(
    (dismissedWithoutPurchase: boolean) => {
      if (leftRef.current) return;
      leftRef.current = true;
      if (dismissedWithoutPurchase) notifyPaywallDismissedWithoutPurchase();
      router.back();
    },
    [router],
  );

  // Retry bumps the attempt counter, which re-runs the load effect below.
  const [priceAttempt, setPriceAttempt] = useState(0);
  useEffect(() => {
    if (!billingOn) {
      leave(false);
      return;
    }
    let active = true;
    loadPlaySubscriptions()
      .then((subscriptions) => {
        const next = toPaywallProducts(subscriptions);
        // An empty list is a failure too: without it Expo Go would show the empty screen forever.
        if (next.length === 0) throw new Error('Play returned no paywall products');
        if (active) {
          setProducts(next);
          setPriceLoadFailed(false);
        }
      })
      .catch((error: unknown) => {
        console.warn('[paywall] could not load Play prices', error);
        if (active) setPriceLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, [billingOn, leave, priceAttempt]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (status !== 'busy') leave(true);
      // The route owns Back: it closes through `leave`, or stays open while busy.
      return true;
    });
    return () => subscription.remove();
  }, [status, leave]);

  const settleRestore = (outcomes: PurchaseOutcome[]) => {
    if (outcomes.some((outcome) => outcome.status === 'verified')) {
      leave(false);
      return;
    }
    if (outcomes.length === 0) {
      setStatus('idle');
      return;
    }
    const transientOrRejected = outcomes.some((outcome) => outcome.status === 'retry-later' || outcome.status === 'invalid');
    setStatus(transientOrRejected ? 'failed' : 'pending');
  };

  const buyPlan = async (productId: string) => {
    setStatus('busy');
    try {
      const outcome: PurchaseStartOutcome = await purchaseSubscription({ productId }, purchasePort);      if (outcome.status === 'verified') leave(false);
      else if (outcome.status === 'blocked-already-held') settleRestore(await restoreHeldPurchases(purchasePort));
      else setStatus(statusForStart(outcome.status));
    } catch (error) {
      console.warn('[paywall] purchase failed', error);
      setStatus('failed');
    }
  };

  const restorePurchases = async () => {
    setStatus('busy');
    try {
      settleRestore(await restoreHeldPurchases(purchasePort));
    } catch (error) {
      console.warn('[paywall] restore failed', error);
      setStatus('failed');
    }
  };

  // Billing off: nothing to sell, so the route leaves at once and does not count as a dismissal.
  if (!billingOn) return null;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <PaywallScreen
        products={products}
        subscriptionIds={{
          weekly: appEnv.subscriptions.weeklyId,
          yearly: appEnv.subscriptions.yearlyId,
          monthly: appEnv.subscriptions.monthlyId,
        }}
        status={status}
        priceLoadFailed={priceLoadFailed}
        onRetryPrices={() => setPriceAttempt((attempt) => attempt + 1)}
        onPurchase={(productId) => void buyPlan(productId)}
        onRestore={() => void restorePurchases()}
        onClose={() => {
          if (status !== 'busy') leave(true);
        }}
      />
    </>
  );
}

// `cancelled` returns to the plan list silently; a Play-side pending state reuses the pending copy.
function statusForStart(status: Exclude<PurchaseStartOutcome['status'], 'verified' | 'blocked-already-held'>): PaywallStatus {
  if (status === 'cancelled') return 'idle';
  if (status === 'not-active' || status === 'awaiting-price') return 'pending';
  return 'failed';
}
