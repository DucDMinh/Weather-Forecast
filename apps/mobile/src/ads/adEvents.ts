type AdUnitEvent = { adUnitId: string };

export type AdEvent =
  | (AdUnitEvent & { type: 'loaded' | 'clicked' | 'displayed' | 'hidden' })
  | (AdUnitEvent & { type: 'loadFailed' | 'displayFailed'; code: number })
  | (AdUnitEvent & {
      type: 'revenuePaid';
      revenue: number;
      adFormat: string;
      networkName: string;
      placement?: string | null;
    });

type Subscriber = (event: AdEvent) => void;
const subscriptions = new Map<string, Set<Subscriber>>();

export function subscribeAdEvents(adUnitId: string, subscriber: Subscriber): () => void {
  const listeners = subscriptions.get(adUnitId) ?? new Set<Subscriber>();
  const subscription: Subscriber = (event) => subscriber(event);
  listeners.add(subscription);
  subscriptions.set(adUnitId, listeners);

  return () => {
    if (!listeners.delete(subscription)) return;
    if (listeners.size === 0) subscriptions.delete(adUnitId);
  };
}

export function dispatchAdEvent(event: AdEvent): void {
  const listeners = subscriptions.get(event.adUnitId);
  if (!listeners) return;

  for (const subscriber of [...listeners]) {
    try {
      subscriber(event);
    } catch {
      console.warn('An ad event subscriber failed.');
    }
  }
}
