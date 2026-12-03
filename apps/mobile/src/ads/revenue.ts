import { logAdImpression, trackAdRevenue } from '@/analytics/analytics';

import { subscribeAdEvents, type AdEvent } from './adEvents';

type RevenuePaidEvent = Extract<AdEvent, { type: 'revenuePaid' }>;

// Subscribers are keyed per ad unit, so one listener per unit is enough; repeat calls must not double-send.
const trackedAdUnitIds = new Set<string>();

function reportPaidImpression(event: RevenuePaidEvent): void {
  // `!(x > 0)` also rejects NaN and a missing value, which a plain `<= 0` check would let through.
  if (!(event.revenue > 0)) return;

  const impression = {
    revenue: event.revenue,
    adUnitId: event.adUnitId,
    adFormat: event.adFormat,
    networkName: event.networkName,
    placement: event.placement,
  };
  void logAdImpression(impression).catch(() => console.warn('An ad impression could not be logged.'));
  trackAdRevenue(impression);
}

/** Forwards paid MAX impressions of one ad unit to Firebase and Adjust. Safe to call more than once per unit. */
export function startAdRevenueTracking(adUnitId: string): void {
  if (trackedAdUnitIds.has(adUnitId)) return;
  trackedAdUnitIds.add(adUnitId);

  subscribeAdEvents(adUnitId, (event) => {
    if (event.type === 'revenuePaid') reportPaidImpression(event);
  });
}
