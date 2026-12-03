import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { createElement } from 'react';

import { shouldShowInterstitial, type InterstitialContext } from '@/ads/interstitialPolicy';
import i18n from '@/i18n';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { PillButton } from '@/ui/PillButton';

import PaywallRoute from '../../app/paywall';
import { PaywallScreen, type PaywallProduct } from './PaywallScreen';
import en from '@/i18n/locales/en/paywall.json';
import es from '@/i18n/locales/es/paywall.json';
import hi from '@/i18n/locales/hi/paywall.json';
import id from '@/i18n/locales/id/paywall.json';
import ja from '@/i18n/locales/ja/paywall.json';
import pt from '@/i18n/locales/pt/paywall.json';
import ru from '@/i18n/locales/ru/paywall.json';
import vi from '@/i18n/locales/vi/paywall.json';
import zh from '@/i18n/locales/zh/paywall.json';

// Spy on PillButton so the noInterstitial flag each button receives can be asserted (R-43).
jest.mock('@/ui/PillButton', () => {
  const actual = jest.requireActual('@/ui/PillButton');
  return { ...actual, PillButton: jest.fn(actual.PillButton) };
});

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageTag: 'en-US' }],
}));

// R-24 AC: banned claims, per locale. Matching is case-insensitive; hyphens count as spaces,
// so "no-ads" and "ad-free" hit "no ads" and "ad free". Equivalent phrasings are listed on purpose.
const UNIVERSAL_BANNED = ['unlimited', 'no ads', 'ad free', 'ads free', 'without ads'];
const BANNED_BY_LOCALE: Record<string, string[]> = {
  vi: ['không giới hạn', 'không quảng cáo', 'không có quảng cáo', 'miễn quảng cáo'],
  id: ['tanpa iklan', 'bebas iklan', 'tidak terbatas', 'tak terbatas'],
  hi: ['असीमित', 'बिना विज्ञापन', 'विज्ञापन रहित', 'विज्ञापन मुक्त'],
  zh: ['无广告', '没有广告', '免广告', '去广告', '零广告', '不插入广告', '无限'],
  ru: ['без рекламы', 'нет рекламы', 'безлимит', 'неограничен'],
  ja: ['広告なし', '広告非表示', '広告ゼロ', '無制限'],
  pt: ['sem anúncios', 'sem publicidade', 'livre de anúncios', 'ilimitad'],
  es: ['sin anuncios', 'sin publicidad', 'ilimitad'],
};

const COPY_BY_LOCALE: Record<string, Record<string, string>> = { en, vi, id, hi, zh, ru, ja, pt, es };

function normalise(text: string): string {
  return text.toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ');
}

describe('paywall copy (R-24)', () => {
  it.each(Object.keys(COPY_BY_LOCALE))('%s has no banned claim', (lang) => {
    const banned = [...UNIVERSAL_BANNED, ...(BANNED_BY_LOCALE[lang] ?? [])];
    const offenders = Object.entries(COPY_BY_LOCALE[lang]).filter(([, text]) =>
      banned.some((phrase) => normalise(text).includes(normalise(phrase))),
    );
    expect(offenders).toEqual([]);
  });

  it('keeps the same keys in every locale', () => {
    const enKeys = Object.keys(en).sort();
    Object.values(COPY_BY_LOCALE).forEach((copy) => expect(Object.keys(copy).sort()).toEqual(enKeys));
  });

  it.each(Object.keys(COPY_BY_LOCALE))('%s price keys carry the {{price}} placeholder', (lang) => {
    const copy = COPY_BY_LOCALE[lang];
    ['priceYearly', 'priceWeekly', 'priceMonthly'].forEach((key) => expect(copy[key]).toContain('{{price}}'));
  });
});

describe('paywall never opens an interstitial (policy level)', () => {
  const ready: InterstitialContext = {
    route: '/',
    adsEnabled: true,
    vipStatus: 'non-vip',
    startupPaywallComplete: true,
    paywallOpen: false,
    consentOpen: false,
    fullScreenAdOpen: false,
    sheetOpen: false,
    externalActivity: false,
    paywallDismissalsWithoutPurchase: 0,
    lastShownAtMs: null,
    nowMs: 120_000,
  };

  it.each(['/paywall', 'paywall'])('blocks navigation triggers on route %s', (route) => {
    expect(shouldShowInterstitial({ kind: 'navigation' }, { ...ready, route })).toBe(false);
  });
});

const mockRouterBack = jest.fn();
const mockNotifyDismissed = jest.fn();
const mockLoadPlaySubscriptions = jest.fn();
const mockPurchaseSubscription = jest.fn();
const mockRestoreHeldPurchases = jest.fn();
let mockBillingOn = true;

// The real useRouter returns a stable object; a fresh object per render would re-run the route effects forever.
const mockRouter = { back: mockRouterBack };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
}));
jest.mock('@/ads/useInterstitialTriggers', () => ({
  notifyPaywallDismissedWithoutPurchase: () => mockNotifyDismissed(),
}));
jest.mock('@/config/env', () => ({
  appEnv: { subscriptions: { weeklyId: 'weekly_id', yearlyId: 'yearly_id', monthlyId: undefined } },
  isBillingConfigured: () => mockBillingOn,
}));
jest.mock('@/billing/purchasePort', () => ({
  createPurchasePort: () => ({}),
  loadPlaySubscriptions: () => mockLoadPlaySubscriptions(),
}));
jest.mock('@/billing/purchase', () => ({
  purchaseSubscription: (...args: unknown[]) => mockPurchaseSubscription(...args),
  restoreHeldPurchases: (...args: unknown[]) => mockRestoreHeldPurchases(...args),
}));

const PRODUCTS: PaywallProduct[] = [
  { id: 'weekly_id', displayPrice: '$1.99', hasFreeTrial: true },
  { id: 'yearly_id', displayPrice: '$19.99', hasFreeTrial: false },
];

// RNTL 14 render is async: await it, or `screen` stays unset.
async function renderPaywall(overrides: Partial<Parameters<typeof PaywallScreen>[0]> = {}) {
  const props = {
    products: PRODUCTS,
    subscriptionIds: { weekly: 'weekly_id', yearly: 'yearly_id' },
    onPurchase: jest.fn(),
    onRestore: jest.fn(),
    onClose: jest.fn(),
    ...overrides,
  };
  const view = await render(createElement(ThemeProvider, { mode: 'dark' }, createElement(PaywallScreen, props)));
  return { props, view };
}

// Props of the most recent PillButton render with this testID (the mock accumulates across renders).
function lastPillProps(testID: string): Record<string, unknown> | undefined {
  const calls = (PillButton as unknown as jest.Mock).mock.calls.filter(([props]) => props.testID === testID);
  return calls.at(-1)?.[0];
}

describe('PaywallScreen', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    (PillButton as unknown as jest.Mock).mockClear();
  });

  it('pre-selects the yearly plan', async () => {
    await renderPaywall();
    expect(screen.getByRole('radio', { name: /yearly/i }).props.accessibilityState).toEqual(
      expect.objectContaining({ checked: true }),
    );
    expect(screen.getByRole('radio', { name: /weekly/i }).props.accessibilityState).toEqual(
      expect.objectContaining({ checked: false }),
    );
  });

  it('hides the monthly plan when its env id is empty', async () => {
    await renderPaywall({ products: [...PRODUCTS, { id: 'monthly_id', displayPrice: '$3.99', hasFreeTrial: false }] });
    expect(screen.queryByRole('radio', { name: /monthly/i })).toBeNull();
  });

  it('shows the monthly plan when its env id is set', async () => {
    await renderPaywall({
      products: [...PRODUCTS, { id: 'monthly_id', displayPrice: '$3.99', hasFreeTrial: false }],
      subscriptionIds: { weekly: 'weekly_id', yearly: 'yearly_id', monthly: 'monthly_id' },
    });
    expect(screen.getByRole('radio', { name: /monthly/i })).toBeTruthy();
  });

  it('buys the selected plan through the onPurchase prop', async () => {
    const { props } = await renderPaywall();
    fireEvent.press(screen.getByRole('button', { name: /continue with yearly/i }));
    expect(props.onPurchase).toHaveBeenCalledWith('yearly_id');
  });

  it('marks the purchase CTA and the restore button as noInterstitial', async () => {
    await renderPaywall();
    expect(lastPillProps('paywall-cta')?.noInterstitial).toBe(true);
    expect(lastPillProps('paywall-restore')?.noInterstitial).toBe(true);
  });

  it('calls onRestore from the restore link', async () => {
    const { props } = await renderPaywall();
    fireEvent.press(screen.getByRole('button', { name: /restore purchases/i }));
    expect(props.onRestore).toHaveBeenCalledTimes(1);
  });

  it('shows no price and never purchases while Play prices are missing', async () => {
    const { props } = await renderPaywall({ products: [] });
    expect(screen.getByRole('radio', { name: 'Yearly' })).toBeTruthy();
    expect(screen.queryByText(/\$/)).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: /continue with yearly/i }));
    expect(props.onPurchase).not.toHaveBeenCalled();
  });

  it.each([
    { hasFreeTrial: true, note: /A trial is available through Google Play/ },
    { hasFreeTrial: false, note: /Trial if Google Play offers one/ },
  ])('weekly note follows hasFreeTrial=$hasFreeTrial', async ({ hasFreeTrial, note }) => {
    await renderPaywall({ products: [{ id: 'weekly_id', displayPrice: '$1.99', hasFreeTrial }, PRODUCTS[1]] });
    expect(screen.getByRole('radio', { name: note })).toBeTruthy();
  });

  it('keeps the plan locked while a purchase is busy', async () => {
    await renderPaywall({ status: 'busy' });
    fireEvent.press(screen.getByRole('radio', { name: /weekly/i }));
    expect(screen.getByRole('radio', { name: /yearly/i }).props.accessibilityState).toEqual(
      expect.objectContaining({ checked: true }),
    );
  });
});

// Route wiring (R-24, G-01, G-06): purchase/restore status, single close path, Back and × while busy.
describe('paywall route', () => {
  let warnSpy: jest.SpyInstance;
  const PLAY_PRODUCTS = [
    { id: 'yearly_id', displayPrice: '9.99', subscriptionOffers: [], hasFreeTrial: false },
  ];
  const deferred = <T,>() => {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  };

  const closeButton = () => screen.getByTestId('paywall-close');

  async function renderRoute() {
    const view = await render(createElement(ThemeProvider, { mode: 'dark' }, createElement(PaywallRoute)));
    return view;
  }

  beforeEach(async () => {
    jest.clearAllMocks();
    mockBillingOn = true;
    await i18n.changeLanguage('en');
    mockLoadPlaySubscriptions.mockResolvedValue(PLAY_PRODUCTS);
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it('a verified purchase closes the modal and does not count as a dismissal', async () => {
    await renderRoute();
    await screen.findByRole('radio', { name: /yearly/i });
    mockPurchaseSubscription.mockResolvedValueOnce({ status: 'verified' });

    fireEvent.press(screen.getByRole('button', { name: /continue with yearly/i }));

    await waitFor(() => expect(mockRouterBack).toHaveBeenCalledTimes(1));
    expect(mockPurchaseSubscription).toHaveBeenCalledWith({ productId: 'yearly_id' }, expect.anything());
    expect(mockNotifyDismissed).not.toHaveBeenCalled();
  });

  it('a failed purchase shows the failed state and keeps the modal open', async () => {
    await renderRoute();
    await screen.findByRole('radio', { name: /yearly/i });
    mockPurchaseSubscription.mockResolvedValueOnce({ status: 'retry-later' });

    fireEvent.press(screen.getByRole('button', { name: /continue with yearly/i }));

    expect(await screen.findByText('Purchase failed. Please try again.')).toBeTruthy();
    expect(mockRouterBack).not.toHaveBeenCalled();
  });

  it('while a purchase is busy, Back and the × are blocked', async () => {
    const addSpy = jest.spyOn(BackHandler, 'addEventListener');
    await renderRoute();
    await screen.findByRole('radio', { name: /yearly/i });
    const pending = deferred<{ status: string }>();
    mockPurchaseSubscription.mockReturnValueOnce(pending.promise);

    fireEvent.press(screen.getByRole('button', { name: /continue with yearly/i }));
    await waitFor(() => expect(screen.getByTestId('paywall-close').props.accessibilityState).toEqual(expect.objectContaining({ disabled: true })));

    // The handler of the latest registration is the one the hardware Back reaches.
    const backHandler = () => addSpy.mock.calls.at(-1)?.[1] as () => boolean;
    expect(backHandler()()).toBe(true);
    expect(mockRouterBack).not.toHaveBeenCalled();
    expect(mockNotifyDismissed).not.toHaveBeenCalled();

    pending.resolve({ status: 'cancelled' });
    await waitFor(() => expect(closeButton().props.accessibilityState).toEqual(expect.objectContaining({ disabled: false })));

    // Settled to idle: Back now closes the modal once, and that is a dismissal (not a purchase).
    expect(backHandler()()).toBe(true);
    expect(mockRouterBack).toHaveBeenCalledTimes(1);
    expect(mockNotifyDismissed).toHaveBeenCalledTimes(1);
    addSpy.mockRestore();
  });

  it('closing without a purchase notifies exactly once, even if × and Back both fire', async () => {
    const addSpy = jest.spyOn(BackHandler, 'addEventListener');
    await renderRoute();
    await screen.findByRole('radio', { name: /yearly/i });

    fireEvent.press(screen.getByTestId('paywall-close'));
    const backHandler = addSpy.mock.calls.at(-1)?.[1] as () => boolean;
    backHandler();

    expect(mockNotifyDismissed).toHaveBeenCalledTimes(1);
    expect(mockRouterBack).toHaveBeenCalledTimes(1);
  });

  it('a failed price load shows an error and a retry that loads the prices again', async () => {
    mockLoadPlaySubscriptions.mockRejectedValueOnce(new Error('play down'));
    await renderRoute();

    expect(await screen.findByText('Prices could not be loaded from Google Play.')).toBeTruthy();
    fireEvent.press(screen.getByTestId('paywall-retry-prices'));

    expect(await screen.findByRole('radio', { name: /yearly/i })).toBeTruthy();
    expect(mockLoadPlaySubscriptions).toHaveBeenCalledTimes(2);
  });

  it('with billing off the route leaves at once and does not count as a dismissal', async () => {
    mockBillingOn = false;
    await renderRoute();

    await waitFor(() => expect(mockRouterBack).toHaveBeenCalledTimes(1));
    expect(mockNotifyDismissed).not.toHaveBeenCalled();
    expect(mockLoadPlaySubscriptions).not.toHaveBeenCalled();
  });
});
