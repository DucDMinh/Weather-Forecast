export type BannerContext = {
  adsEnabled: boolean;
  vipStatus: 'non-vip' | 'vip' | 'unknown';
  onboarding: boolean;
  paywallOpen: boolean;
  consentOpen: boolean;
  keyboardOpen: boolean;
  fullScreenAdOpen: boolean;
  loadedAdHeight: number | null;
};

export type BannerPresentation =
  | { state: 'hidden'; mounted: false; height: 0; autoRefresh: false }
  | { state: 'collapsed'; mounted: true; height: 0; autoRefresh: false }
  | { state: 'visible'; mounted: true; height: number; autoRefresh: true };

export function getBannerPresentation(context: BannerContext): BannerPresentation {
  if (!context.adsEnabled || context.vipStatus === 'vip') {
    return { state: 'hidden', mounted: false, height: 0, autoRefresh: false };
  }

  const height = context.loadedAdHeight;
  if (
    height === null || height <= 0 || (context.vipStatus === 'unknown' && !context.onboarding) ||
    context.paywallOpen || context.consentOpen || context.keyboardOpen || context.fullScreenAdOpen
  ) {
    return { state: 'collapsed', mounted: true, height: 0, autoRefresh: false };
  }

  return { state: 'visible', mounted: true, height, autoRefresh: true };
}
