import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';

import i18n from '@/i18n';
import { darkTheme } from '@/theme/tokens';

import { BannerSlot } from './BannerSlot';
import { Skeleton, SkeletonBlock } from './Skeleton';
import { StateView } from './StateView';
import { StatusBanner } from './StatusBanner';

// Stand-in for a lucide icon: lucide-react-native ships .mjs that this jest config does not transform.
function CloudOff() {
  return <View />;
}

// Lets the pending isReduceMotionEnabled() promise resolve and its state update commit.
async function flushReduceMotionQuery() {
  await act(async () => {});
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('BannerSlot (R-41)', () => {
  it('takes 0 dp and draws no divider while no ad has loaded', async () => {
    await render(<BannerSlot />);

    // Full style object = style snapshot: any added padding/margin/border would shift the layout.
    expect(StyleSheet.flatten(screen.getByTestId('banner-slot').props.style)).toEqual({
      overflow: 'hidden',
      height: 0,
      borderTopWidth: 0,
      backgroundColor: darkTheme.colors.bg.banner,
      borderTopColor: darkTheme.colors.border.divider,
    });
  });

  it('collapses to 0 dp but keeps the ad view mounted', async () => {
    await render(
      <BannerSlot adHeight={50} collapsed>
        <Text>ad</Text>
      </BannerSlot>,
    );

    expect(screen.getByTestId('banner-slot')).toHaveStyle({ height: 0, borderTopWidth: 0 });
    expect(screen.getByText('ad')).toBeTruthy();
  });

  it('reserves the ad height plus the 1 dp divider once an ad has loaded', async () => {
    await render(<BannerSlot adHeight={50} />);

    expect(screen.getByTestId('banner-slot')).toHaveStyle({ height: 51, borderTopWidth: 1 });
  });
});

describe('StatusBanner (R-30)', () => {
  it('shows the exact R-30 copy with the given time (vi)', async () => {
    await i18n.changeLanguage('vi');
    await render(<StatusBanner updatedTime="10:24" />);

    expect(screen.getByText('Ngoại tuyến — cập nhật lúc 10:24')).toBeTruthy();
  });

  it('shows the en copy with the given time', async () => {
    await render(<StatusBanner updatedTime="22:05" />);

    expect(screen.getByText('Offline — updated 22:05')).toBeTruthy();
  });

  it('is a polite live region', async () => {
    await render(<StatusBanner updatedTime="10:24" />);

    expect(screen.getByRole('alert')).toHaveProp('accessibilityLiveRegion', 'polite');
  });
});

describe('StateView', () => {
  it('calls onRetry when "Thử lại" is pressed', async () => {
    await i18n.changeLanguage('vi');
    const onRetry = jest.fn();
    await render(
      <StateView
        icon={CloudOff}
        title="Không có kết nối mạng"
        description="Kết nối internet rồi thử lại."
        onRetry={onRetry}
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders title, description and no retry button without onRetry', async () => {
    await render(<StateView icon={CloudOff} title="Nothing here" description="Add a location." />);

    expect(screen.getByRole('header', { name: 'Nothing here' })).toBeTruthy();
    expect(screen.getByText('Add a location.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Skeleton', () => {
  function mockPulseLoop() {
    const pulse = { start: jest.fn(), stop: jest.fn(), reset: jest.fn() };
    const loop = jest.spyOn(Animated, 'loop').mockReturnValue(pulse);
    return { loop, pulse };
  }

  it('does not animate when reduce motion is enabled', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const { loop } = mockPulseLoop();

    await render(
      <Skeleton>
        <SkeletonBlock height={20} />
      </Skeleton>,
    );
    await flushReduceMotionQuery();

    expect(AccessibilityInfo.isReduceMotionEnabled).toHaveBeenCalled();
    expect(loop).not.toHaveBeenCalled();
  });

  it('pulses when reduce motion is disabled and stops on unmount', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const { loop, pulse } = mockPulseLoop();

    const { unmount } = await render(
      <Skeleton>
        <SkeletonBlock height={20} />
      </Skeleton>,
    );
    await flushReduceMotionQuery();

    expect(loop).toHaveBeenCalledTimes(1);
    expect(pulse.start).toHaveBeenCalledTimes(1);

    await unmount();
    expect(pulse.stop).toHaveBeenCalled();
  });

  it('announces loading as busy with the default label', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

    await render(
      <Skeleton>
        <SkeletonBlock height={20} />
      </Skeleton>,
    );
    await flushReduceMotionQuery();

    expect(screen.getByLabelText('Loading weather')).toBeBusy();
  });
});
