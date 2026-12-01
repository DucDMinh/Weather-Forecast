// One Home pager page = one location (design-spec S2, R-21): header + blocks in R-21 order over
// the weather backdrop, pull-to-refresh, and the S2a / S10 / S10b states of that location.
import { useRouter } from 'expo-router';
import { CloudOff, WifiOff } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { HomeLocation } from '@/locations/store';
import type { UnitSettings } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { PillButton } from '@/ui/PillButton';
import { Skeleton, SkeletonBlock } from '@/ui/Skeleton';
import { StateView } from '@/ui/StateView';
import { StatusBanner } from '@/ui/StatusBanner';
import { WeatherBackdrop } from '@/ui/WeatherBackdrop';
import { backdropFor, type Backdrop } from '@/weather/backdrop';
import { formatTime } from '@/weather/format';
import { useWeatherStore, weatherKey, type WeatherEntry, type WeatherErrorCode } from '@/weather/store';
import type { WeatherResponse } from '@/weather/types';

import { AlertCard } from './AlertCard';
import { AqiGauge } from './AqiGauge';
import { DailyList } from './DailyList';
import { DetailList } from './DetailList';
import { HeroCurrent } from './HeroCurrent';
import { HomeHeader } from './HomeHeader';
import { HourlyStrip } from './HourlyStrip';
import { RainNowcast } from './RainNowcast';
import { SunMoonCard } from './SunMoonCard';
import { WindCompass } from './WindCompass';

// design-spec S2: content ends 24 above the root BannerSlot. The slot sits below the navigator in
// the root layout (not over it), so its height never needs to be added here (R-41).
const BOTTOM_PADDING = 24;
const DAY_START_HOUR = 6;
const NIGHT_START_HOUR = 18;

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

// S2a without data: device clock decides day or night (design-spec S2a, ĐX).
function clockBackdrop(): Backdrop {
  const hour = new Date().getHours();
  return hour >= DAY_START_HOUR && hour < NIGHT_START_HOUR ? 'sun' : 'night';
}

type LocationPageProps = {
  location: HomeLocation;
  pageIndex: number;
  pageCount: number;
  topInset: number;
  onOpenMenu: () => void;
  onAddLocation: () => void;
};

export function LocationPage(props: LocationPageProps) {
  const theme = useTheme();
  const entry = useWeatherStore((state) => state.entries[weatherKey(props.location)]);
  const load = useWeatherStore((state) => state.load);
  const units = useSettingsStore((state) => state.units);
  const data = entry?.cached?.data;
  const retry = () => void load(props.location, { force: true });
  const page = (content: ReactNode) => (
    <PageScroll {...props} data={data} units={units}>
      {content}
    </PageScroll>
  );

  if (data) {
    const condition = data.current.weather?.[0];
    return (
      <WeatherBackdrop variant={backdropFor(condition?.id, condition?.icon)} kind="home">
        {page(
          <HomeBlocks data={data} units={units}>
            <RefreshNotice status={entry.status} data={data} units={units} onRetry={retry} />
          </HomeBlocks>,
        )}
      </WeatherBackdrop>
    );
  }
  if (entry?.status === 'error') {
    // S10b: no saved data at all, plain app background (design-spec S10b).
    return (
      <View style={[styles.fill, { backgroundColor: theme.colors.bg.app }]}>
        {page(<NoDataError errorCode={entry.errorCode} onRetry={retry} />)}
      </View>
    );
  }
  return (
    <WeatherBackdrop variant={clockBackdrop()} kind="home">
      {page(<HomeSkeleton />)}
    </WeatherBackdrop>
  );
}

type PageScrollProps = LocationPageProps & {
  data: WeatherResponse | undefined;
  units: UnitSettings;
  children: ReactNode;
};

// Vertical scroll of one page: header first, pull-to-refresh forces a reload of this location.
function PageScroll({ location, pageIndex, pageCount, topInset, onOpenMenu, onAddLocation, data, units, children }: PageScrollProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const load = useWeatherStore((state) => state.load);
  // Spinner only for a user pull; auto-refresh just updates the "Updated" time (S2b).
  const [pulling, setPulling] = useState(false);
  const pullToRefresh = async () => {
    setPulling(true);
    await load(location, { force: true });
    setPulling(false);
  };

  return (
    // marginTop, not content padding: the backdrop runs under the transparent status bar, and
    // scrolled content must be clipped at the inset so it never passes under the system icons.
    <ScrollView
      testID="home-page-scroll"
      style={{ marginTop: topInset }}
      contentContainerStyle={{ paddingBottom: BOTTOM_PADDING }}
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          onRefresh={pullToRefresh}
          colors={[theme.colors.accent.sky]}
          tintColor={theme.colors.accent.sky}
          progressBackgroundColor={theme.colors.bg.surface}
        />
      }
    >
      <HomeHeader
        locationName={location.name ?? t('locations:currentLocation')}
        isGps={location.isGps}
        pageIndex={pageIndex}
        pageCount={pageCount}
        nowSeconds={nowSeconds()}
        updatedAtSeconds={data?.fetched_at}
        timezoneOffsetSeconds={data?.timezone_offset}
        timeFormat={units.timeFormat}
        dateFormat={units.dateFormat}
        onOpenMenu={onOpenMenu}
        onAddLocation={onAddLocation}
      />
      {children}
    </ScrollView>
  );
}

type HomeBlocksProps = { data: WeatherResponse; units: UnitSettings; children: ReactNode };

// R-21 block order; each block hides itself (header included) when its data is missing.
// `children` = refresh notice, placed under the header and above the alert (design-spec S10).
function HomeBlocks({ data, units, children }: HomeBlocksProps) {
  const offset = data.timezone_offset;
  const today = data.daily[0];
  return (
    <View style={styles.blocks}>
      {children}
      <AlertCard alerts={data.alerts} timezoneOffsetSeconds={offset} timeFormat={units.timeFormat} />
      <RainNowcast
        minutely={data.minutely}
        timezoneOffsetSeconds={offset}
        timeFormat={units.timeFormat}
        precipitationUnit={units.precipitation}
      />
      <HeroCurrent current={data.current} today={today} temperatureUnit={units.temperature} />
      <HourlyStrip hourly={data.hourly} timezoneOffset={offset} />
      <DailyList daily={data.daily} timezoneOffset={offset} />
      <AqiGauge air={data.air} />
      <DetailList current={data.current} />
      <SunMoonCard today={today} now={nowSeconds()} timezoneOffset={offset} />
      <WindCompass current={data.current} />
    </View>
  );
}

type RefreshNoticeProps = {
  status: WeatherEntry['status'];
  data: WeatherResponse;
  units: UnitSettings;
  onRetry: () => void;
};

// Last refresh failed but cached data is shown (R-30, decision #16). The time is the server
// `fetched_at` of the cached payload, in the location's time zone like the header.
function RefreshNotice({ status, data, units, onRetry }: RefreshNoticeProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const time = formatTime(data.fetched_at, data.timezone_offset, units.timeFormat, t);
  if (status === 'error') return <StatusBanner kind="updateFailed" updatedTime={time} />;
  if (status !== 'offline') return null;
  return (
    <View style={styles.notice}>
      <StatusBanner kind="offline" updatedTime={time} />
      <Card style={styles.noticeCard}>
        <Text style={[theme.type.bodyL, styles.medium, { color: theme.colors.text.primary }]}>
          {t('home:offline.title')}
        </Text>
        <Text style={[theme.type.bodyS, { color: theme.colors.text.secondary }]}>{t('home:offline.body')}</Text>
        <PillButton label={t('common:retry')} size="card" onPress={onRetry} style={styles.startAligned} />
      </Card>
    </View>
  );
}

// R-10 error code → S10b copy (design-spec S10b table).
function errorCopyKey(code: WeatherErrorCode | null): string {
  switch (code) {
    case 'offline':
      return 'noConnection';
    case 'upstream_unavailable':
    case 'quota_exceeded':
      return 'upstreamUnavailable';
    case 'rate_limited':
      return 'rateLimited';
    default:
      return 'generic';
  }
}

type NoDataErrorProps = { errorCode: WeatherErrorCode | null; onRetry: () => void };

// S10b. The "Connection status: Not connected" card is only shown when the network is really
// down: for a server error the device is online and the card would be wrong.
function NoDataError({ errorCode, onRetry }: NoDataErrorProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const copy = errorCopyKey(errorCode);
  return (
    <View testID="home-error">
      <StateView
        icon={errorCode === 'offline' ? WifiOff : CloudOff}
        overline={t('errors:noSavedDataOverline')}
        title={t(`errors:${copy}.title`)}
        description={t(`errors:${copy}.body`)}
        onRetry={onRetry}
      >
        {errorCode === 'offline' ? <ConnectionStatusCard /> : null}
      </StateView>
      <Pressable accessibilityRole="link" onPress={() => router.push('/locations')} style={styles.hintLink}>
        <Text style={[theme.type.caption, styles.centered, { color: theme.colors.text.secondary }]}>
          {t('errors:savedLocationsHint')}
        </Text>
      </Pressable>
    </View>
  );
}

function ConnectionStatusCard() {
  const { t } = useTranslation();
  const theme = useTheme();
  const label = t('errors:connectionStatus');
  const value = t('errors:connectionOffline');
  return (
    <Card style={styles.stretch}>
      <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.statusRow}>
        <Text style={[theme.type.bodyS, styles.shrink, { color: theme.colors.text.primary }]}>{label}</Text>
        <Text style={[theme.type.bodyS, { color: theme.colors.status.warning }]}>{value}</Text>
      </View>
    </Card>
  );
}

// S2a: same sizes as the real blocks so nothing jumps when data arrives.
function HomeSkeleton() {
  const { radius, layout } = useTheme();
  return (
    <Skeleton style={styles.blocks}>
      <View style={styles.heroSkeleton}>
        <SkeletonBlock width={72} height={72} radius={36} />
        <SkeletonBlock width={120} height={80} radius={radius.input} />
        <SkeletonBlock width={180} height={16} radius={radius.bar} />
        <SkeletonBlock width={120} height={16} radius={radius.bar} />
      </View>
      <SkeletonBlock height={132} radius={radius.card} />
      <SkeletonBlock height={8 * layout.rowMinHeight.daily} radius={radius.card} />
      <SkeletonBlock height={152} radius={radius.card} />
      <SkeletonBlock height={5 * layout.rowMinHeight.detail} radius={radius.card} />
    </Skeleton>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  blocks: { paddingHorizontal: 20, gap: 20 },
  notice: { gap: 12 },
  noticeCard: { gap: 12 },
  medium: { fontWeight: '500' },
  startAligned: { alignSelf: 'flex-start' },
  hintLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 20 },
  centered: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch' },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  shrink: { flexShrink: 1 },
  heroSkeleton: { alignItems: 'center', gap: 12, paddingTop: 8, paddingBottom: 12 },
});
