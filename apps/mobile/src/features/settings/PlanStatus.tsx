// "Gói của bạn" / "Gỡ quảng cáo" entry shared by Settings and the drawer (S12, R-24). The entry is
// hidden when billing is off (nothing to sell or manage), shows the plan for a VIP install and the
// paywall link otherwise.
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Alert, Linking } from 'react-native';

import { runExternal } from '@/lib/externalActivity';
import i18n from '@/i18n';
import { appEnv, isBillingConfigured } from '@/config/env';
import { selectVipStatus, useVipStore } from '@/premium/vipStore';
import { useSettingsStore } from '@/settings/store';
import { formatDate } from '@/weather/format';
import type { UnitSettings } from '@/settings/schema';
import { SettingRow } from '@/ui/SettingRow';
import type { VipInfo } from '@/api/me';

export type BillingEntry = 'hidden' | 'plan' | 'removeAds';

// Billing off → hidden. A VIP install (cached status counts) → plan. Anything else → paywall link.
export function useBillingEntry(): BillingEntry {
  const status = useVipStore((state) => selectVipStatus(state));
  if (!isBillingConfigured(appEnv)) return 'hidden';
  return status === 'vip' ? 'plan' : 'removeAds';
}

// Which subscription the install holds, by the product id the server reported.
export function planNameKey(productId: string | undefined): string | undefined {
  if (productId === undefined) return undefined;
  if (productId === appEnv.subscriptions.weeklyId) return 'paywall:planWeekly';
  if (productId === appEnv.subscriptions.yearlyId) return 'paywall:planYearly';
  if (productId === appEnv.subscriptions.monthlyId) return 'paywall:planMonthly';
  return undefined;
}

// Google Play's subscription-management deep link (assumed; see task report). Without a product id
// it opens the general subscriptions list.
export function playManageUrl(productId: string | undefined): string {
  const base = 'https://play.google.com/store/account/subscriptions';
  const packageId = Constants.expoConfig?.android?.package;
  const params = [
    productId ? `sku=${encodeURIComponent(productId)}` : undefined,
    packageId ? `package=${encodeURIComponent(packageId)}` : undefined,
  ].filter((part) => part !== undefined);
  return params.length > 0 ? `${base}?${params.join('&')}` : base;
}

// Plan name · renew/expiry date, e.g. "Yearly · Renews 2027-01-05". Parts without data are left out.
export function planSubtitle(
  vip: VipInfo | null,
  units: UnitSettings,
  t: TFunction,
): string | undefined {
  const nameKey = planNameKey(vip?.productId);
  const name = nameKey ? t(nameKey) : undefined;
  const dateLine =
    vip?.expiresAt === undefined
      ? undefined
      : t(vip.willRenew ? 'settings:other.renewsOn' : 'settings:other.expiresOn', {
          date: formatDate(vip.expiresAt, -new Date().getTimezoneOffset() * 60, units.dateFormat),
        });
  const parts = [name, dateLine].filter((part) => part !== undefined);
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

// Settings row for the entry: "Gỡ quảng cáo" → paywall, "Gói của bạn" → Google Play management.
export function PlanRow({ divider }: { divider: boolean }) {
  const { t } = useTranslation(['settings', 'errors'], { i18n });
  const router = useRouter();
  const entry = useBillingEntry();
  const vip = useVipStore((state) => state.vip);
  const units = useSettingsStore((state) => state.units);
  if (entry === 'hidden') return null;

  if (entry === 'removeAds') {
    return (
      <SettingRow
        label={t('other.removeAds')}
        subtitle={t('other.removeAdsSubtitle')}
        onPress={() => router.push('/paywall')}
        divider={divider}
        testID="settings-remove-ads"
      />
    );
  }

  const openManage = () =>
    void runExternal('legal', () => Linking.openURL(playManageUrl(vip?.productId))).catch(() =>
      Alert.alert(t('other.yourPlan'), t('errors:generic.body')),
    );
  return (
    <SettingRow
      label={t('other.yourPlan')}
      subtitle={planSubtitle(vip, units, t)}
      onPress={openManage}
      divider={divider}
      testID="settings-your-plan"
    />
  );
}
