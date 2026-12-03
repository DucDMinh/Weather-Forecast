import { logAdImpression, trackAdRevenue } from '@/analytics/analytics';

import { dispatchAdEvent } from './adEvents';
import { startAdRevenueTracking } from './revenue';

jest.mock('@/analytics/analytics', () => ({
  logAdImpression: jest.fn(() => Promise.resolve()),
  trackAdRevenue: jest.fn(),
}));

const paidEvent = (adUnitId: string, revenue: number) => ({
  type: 'revenuePaid' as const,
  adUnitId,
  revenue,
  adFormat: 'INTER',
  networkName: 'Meta',
  placement: 'home',
});

const expectedImpression = (adUnitId: string, revenue: number) => ({
  revenue,
  adUnitId,
  adFormat: 'INTER',
  networkName: 'Meta',
  placement: 'home',
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('startAdRevenueTracking', () => {
  it('sends the paid impression to Firebase and Adjust when revenue is above zero', () => {
    startAdRevenueTracking('unit-paid');

    dispatchAdEvent(paidEvent('unit-paid', 0.012));

    expect(logAdImpression).toHaveBeenCalledTimes(1);
    expect(logAdImpression).toHaveBeenCalledWith(expectedImpression('unit-paid', 0.012));
    expect(trackAdRevenue).toHaveBeenCalledTimes(1);
    expect(trackAdRevenue).toHaveBeenCalledWith(expectedImpression('unit-paid', 0.012));
  });

  it('sends nothing when revenue is zero', () => {
    startAdRevenueTracking('unit-zero');

    dispatchAdEvent(paidEvent('unit-zero', 0));

    expect(logAdImpression).not.toHaveBeenCalled();
    expect(trackAdRevenue).not.toHaveBeenCalled();
  });

  it('sends nothing when revenue is missing or not finite', () => {
    startAdRevenueTracking('unit-missing');

    dispatchAdEvent({ ...paidEvent('unit-missing', 0), revenue: undefined as unknown as number });
    dispatchAdEvent(paidEvent('unit-missing', Number.NaN));

    expect(logAdImpression).not.toHaveBeenCalled();
    expect(trackAdRevenue).not.toHaveBeenCalled();
  });

  it('ignores non-revenue events', () => {
    startAdRevenueTracking('unit-loaded');

    dispatchAdEvent({ type: 'loaded', adUnitId: 'unit-loaded' });

    expect(logAdImpression).not.toHaveBeenCalled();
    expect(trackAdRevenue).not.toHaveBeenCalled();
  });

  it('registers one listener per ad unit so a repeated call does not double-send', () => {
    startAdRevenueTracking('unit-once');
    startAdRevenueTracking('unit-once');

    dispatchAdEvent(paidEvent('unit-once', 0.5));

    expect(logAdImpression).toHaveBeenCalledTimes(1);
    expect(trackAdRevenue).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when revenue is negative', () => {
    startAdRevenueTracking('unit-negative');

    dispatchAdEvent(paidEvent('unit-negative', -0.01));

    expect(logAdImpression).not.toHaveBeenCalled();
    expect(trackAdRevenue).not.toHaveBeenCalled();
  });

  it('still sends to Adjust when the Firebase impression log rejects', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.mocked(logAdImpression).mockRejectedValueOnce(new Error('firebase down'));
    startAdRevenueTracking('unit-firebase-down');

    dispatchAdEvent(paidEvent('unit-firebase-down', 0.2));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(trackAdRevenue).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('An ad impression could not be logged.');
    warn.mockRestore();
  });
});
