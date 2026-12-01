import { getBannerPresentation, type BannerContext } from './bannerPolicy';

const loaded: BannerContext = {
  adsEnabled: true,
  vipStatus: 'non-vip',
  onboarding: false,
  paywallOpen: false,
  consentOpen: false,
  keyboardOpen: false,
  fullScreenAdOpen: false,
  loadedAdHeight: 50,
};

const hidden = { state: 'hidden', mounted: false, height: 0, autoRefresh: false };
const collapsed = { state: 'collapsed', mounted: true, height: 0, autoRefresh: false };
const visible = { state: 'visible', mounted: true, height: 50, autoRefresh: true };

it('reserves zero height and keeps the view mounted until the first load', () => {
  expect(getBannerPresentation({ ...loaded, loadedAdHeight: null })).toEqual(collapsed);
});

it('uses the loaded banner height and enables auto-refresh', () => {
  expect(getBannerPresentation(loaded)).toEqual(visible);
  expect(getBannerPresentation({ ...loaded, loadedAdHeight: 60 })).toEqual({ ...visible, height: 60 });
});

it.each(['paywallOpen', 'consentOpen', 'keyboardOpen', 'fullScreenAdOpen'] as const)(
  'collapses during %s while keeping the loaded banner mounted',
  (flag) => {
    expect(getBannerPresentation({ ...loaded, [flag]: true })).toEqual(collapsed);
  },
);

it('restores the already loaded banner after a temporary collapse', () => {
  expect(getBannerPresentation({ ...loaded, keyboardOpen: true })).toEqual(collapsed);
  expect(getBannerPresentation(loaded)).toEqual(visible);
});

it('does not show unknown VIP status outside onboarding', () => {
  expect(getBannerPresentation({ ...loaded, vipStatus: 'unknown' })).toEqual(collapsed);
});

it('allows an unknown VIP banner in onboarding after it loads', () => {
  const onboarding = { ...loaded, vipStatus: 'unknown', onboarding: true } as const;
  expect(getBannerPresentation(onboarding)).toEqual(visible);
  expect(getBannerPresentation({ ...onboarding, loadedAdHeight: null })).toEqual(collapsed);
  expect(getBannerPresentation({ ...onboarding, consentOpen: true })).toEqual(collapsed);
});

it('unmounts for VIP or disabled ads even during a collapse condition', () => {
  expect(getBannerPresentation({ ...loaded, vipStatus: 'vip', onboarding: true, keyboardOpen: true })).toEqual(hidden);
  expect(getBannerPresentation({ ...loaded, adsEnabled: false, paywallOpen: true })).toEqual(hidden);
});
