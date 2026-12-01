const MIN_BACKGROUND_MS = 10_000;

export type PaywallTrigger =
  | { kind: 'startup' }
  | { kind: 'foreground'; backgroundDurationMs: number };

export type PaywallContext = {
  launchState: 'onboarding' | 'awaiting-home' | 'ready';
  billingEnabled: boolean;
  vipStatus: 'non-vip' | 'vip' | 'unknown';
  externalActivity: boolean;
  fullScreenAdOpen: boolean;
  sheetOpen: boolean;
};

/** Evaluates startup step 3 or a return to foreground. On first launch, `ready` starts at Home. */
export function shouldOpenPaywall(trigger: PaywallTrigger, context: PaywallContext): boolean {
  if (
    context.launchState !== 'ready' ||
    !context.billingEnabled ||
    context.vipStatus !== 'non-vip' ||
    context.externalActivity ||
    context.fullScreenAdOpen ||
    context.sheetOpen
  ) {
    return false;
  }

  return trigger.kind === 'startup' || trigger.backgroundDurationMs >= MIN_BACKGROUND_MS;
}
