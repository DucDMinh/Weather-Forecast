import { Check, X } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { PlaySubscription } from '@/billing/billingSdk';
import { useTheme } from '@/theme/ThemeProvider';
import { IconButton } from '@/ui/IconButton';
import { PillButton } from '@/ui/PillButton';

import { PlanCard } from './PlanCard';

// Display order from design-spec S7: yearly (pre-selected), weekly, monthly.
export type PlanKey = 'yearly' | 'weekly' | 'monthly';
const PLAN_ORDER: PlanKey[] = ['yearly', 'weekly', 'monthly'];

// Only what the screen needs from a Play product, so tests do not depend on react-native-iap.
export type PaywallProduct = { id: string; displayPrice: string; hasFreeTrial: boolean };
export type PaywallStatus = 'idle' | 'busy' | 'pending' | 'failed';
// Env-driven product ids. A missing plan id means that plan is not sold (monthly, R-24).
export type PlanProductIds = Partial<Record<PlanKey, string>>;

type PaywallScreenProps = {
  products: PaywallProduct[];
  subscriptionIds: PlanProductIds;
  status?: PaywallStatus;
  // Set when the Play price query failed; shows the error with a retry instead of an empty screen.
  priceLoadFailed?: boolean;
  onRetryPrices?: () => void;
  onPurchase: (productId: string) => void;
  onRestore: () => void;
  onClose: () => void;
};

/** Maps Play subscriptions to the view model. A trial exists when some offer has a free (0-micros) phase. */
export function toPaywallProducts(subscriptions: PlaySubscription[]): PaywallProduct[] {
  return subscriptions.map((subscription) => ({
    id: subscription.id,
    displayPrice: subscription.displayPrice,
    hasFreeTrial: subscription.subscriptionOffers.some(
      (offer) => offer.pricingPhasesAndroid?.pricingPhaseList.some((phase) => phase.priceAmountMicros === '0') ?? false,
    ),
  }));
}

function defaultPlan(visiblePlans: PlanKey[]): PlanKey | undefined {
  return visiblePlans.includes('yearly') ? 'yearly' : visiblePlans[0];
}

export function PaywallScreen({
  products,
  subscriptionIds,
  status = 'idle',
  priceLoadFailed = false,
  onRetryPrices,
  onPurchase,
  onRestore,
  onClose,
}: PaywallScreenProps) {
  const theme = useTheme();
  const { t } = useTranslation('paywall');
  const { t: tCommon } = useTranslation('common');
  const visiblePlans = PLAN_ORDER.filter((plan) => subscriptionIds[plan] !== undefined);
  const [selected, setSelected] = useState<PlanKey | undefined>(defaultPlan(visiblePlans));

  const productFor = (plan: PlanKey): PaywallProduct | undefined =>
    products.find((product) => product.id === subscriptionIds[plan]);
  const selectedProduct = selected ? productFor(selected) : undefined;
  const choosePlan = (plan: PlanKey) => {
    if (status !== 'busy') setSelected(plan);
  };

  const ctaLabels: Record<PlanKey, string> = {
    yearly: t('ctaYearly'),
    weekly: t('ctaWeekly'),
    monthly: t('ctaMonthly'),
  };
  const titles: Record<PlanKey, string> = {
    yearly: t('planYearly'),
    weekly: t('planWeekly'),
    monthly: t('planMonthly'),
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.bg.app }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topRow}>
          <Text style={[theme.type.overline, { color: theme.colors.accent.sky }]}>{t('overline')}</Text>
          <IconButton
            icon={X}
            accessibilityLabel={t('close')}
            onPress={onClose}
            disabled={status === 'busy'}
            testID="paywall-close"
          />
        </View>
        <Text accessibilityRole="header" style={[theme.type.headlineL, { color: theme.colors.text.primary }]}>
          {t('titleLine1')}
          {'\n'}
          {t('titleLine2')}
        </Text>
        <Text style={[theme.type.bodyS, { color: theme.colors.text.secondary }]}>{t('subtitle')}</Text>

        <View style={[styles.benefits, { backgroundColor: theme.colors.bg.surface, borderRadius: theme.radius.card }]}>
          <Benefit label={t('benefitNoBanners')} />
          <Benefit label={t('benefitSupportDev')} />
        </View>

        <View accessibilityRole="radiogroup" style={styles.plans}>
          {visiblePlans.map((plan) => {
            const product = productFor(plan);
            return (
              <PlanCard
                key={plan}
                testID={`paywall-plan-${plan}`}
                title={titles[plan]}
                priceLabel={product ? t(priceKey(plan), { price: product.displayPrice }) : undefined}
                note={planNote(plan, product?.hasFreeTrial ?? false, t)}
                badge={plan === 'yearly' ? t('badgeBestValue') : undefined}
                selected={selected === plan}
                chooseLabel={t('choose')}
                onSelect={() => choosePlan(plan)}
              />
            );
          })}
        </View>

        {priceLoadFailed && products.length === 0 ? (
          <View style={styles.priceError}>
            <Text style={[theme.type.caption, { color: theme.colors.status.danger }]}>{t('priceError')}</Text>
            <PillButton
              testID="paywall-retry-prices"
              variant="tonal"
              label={tCommon('retry')}
              onPress={() => onRetryPrices?.()}
              noInterstitial
            />
          </View>
        ) : null}
        {selected ? (
          <PillButton
            testID="paywall-cta"
            label={ctaLabels[selected]}
            onPress={() => {
              if (selectedProduct) onPurchase(selectedProduct.id);
            }}
            loading={status === 'busy'}
            disabled={!selectedProduct || status === 'busy'}
            noInterstitial
          />
        ) : null}
        {status === 'pending' ? <Text style={[theme.type.caption, { color: theme.colors.text.secondary }]}>{t('pending')}</Text> : null}
        {status === 'failed' ? <Text style={[theme.type.caption, { color: theme.colors.status.danger }]}>{t('failed')}</Text> : null}

        <PillButton
          testID="paywall-restore"
          variant="tonal"
          label={t('restore')}
          onPress={onRestore}
          disabled={status === 'busy'}
          noInterstitial
        />
        <Text style={[theme.type.micro, styles.legal, { color: theme.colors.text.tertiary }]}>{t('legalNote')}</Text>
      </ScrollView>
    </View>
  );
}

function priceKey(plan: PlanKey): 'priceYearly' | 'priceWeekly' | 'priceMonthly' {
  if (plan === 'yearly') return 'priceYearly';
  return plan === 'weekly' ? 'priceWeekly' : 'priceMonthly';
}

// Trial copy only when Play actually returns a free phase; the price itself is never hardcoded (OQ#5).
function planNote(plan: PlanKey, hasFreeTrial: boolean, t: (key: string) => string): string {
  if (plan === 'yearly') return t('noteYearly');
  return hasFreeTrial ? t('noteTrial') : t('noteWeekly');
}

function Benefit({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.benefitRow}>
      <Check size={20} color={theme.colors.status.success} />
      <Text style={[theme.type.bodyS, styles.benefitText, { color: theme.colors.text.primary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  benefits: { padding: 16, gap: 12 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  benefitText: { flex: 1 },
  plans: { gap: 12 },
  priceError: { gap: 8, alignItems: 'flex-start' },
  legal: { textAlign: 'center' },
});
