import { MapPin, Menu, Plus } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import type { DateFormat, TimeFormat } from '@/settings/schema';
import { useTheme } from '@/theme/ThemeProvider';
import type { GlassBlurTarget } from '@/ui/BackdropBlurTarget';
import { GlassSurface } from '@/ui/GlassSurface';
import { IconButton } from '@/ui/IconButton';
import { formatDate, formatTime } from '@/weather/format';

// Indexed by Date.getUTCDay() of the location-shifted timestamp (0 = Sunday).
const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

type HomeHeaderProps = {
  locationName: string;
  // GPS location shows the pin (design-spec §4.2 ĐX: pin distinguishes GPS from saved places).
  isGps: boolean;
  // 0-based page of this location in the Home pager, and the number of pages.
  pageIndex: number;
  pageCount: number;
  // Unix seconds for the date/time shown; passed in (not read from the clock) so rendering stays pure.
  nowSeconds: number;
  // `fetched_at` of the payload: for stale data this is the data time, not the request time (S2).
  // Both undefined while there is no payload yet (S2a skeleton, S10b): the location's time zone is
  // unknown then, so the date line is hidden rather than shown in the device's zone.
  updatedAtSeconds?: number;
  timezoneOffsetSeconds?: number;
  timeFormat: TimeFormat;
  dateFormat: DateFormat;
  onOpenMenu: () => void;
  onAddLocation: () => void;
  // Android blur target override; defaults to the enclosing WeatherBackdrop's BlurTargetView (CR-014 F1).
  blurTarget?: GlassBlurTarget;
};

// Home header (design-spec §4.2, R-21): menu · location name + date line (+ page dots) · add.
export function HomeHeader(props: HomeHeaderProps) {
  const { t } = useTranslation();
  const { colors, type, icon } = useTheme();
  const dateParts = useHeaderDateLine(props);
  // "i of n" only means something when there is a pager to swipe (≥ 2 locations).
  const nameLabel =
    props.pageCount >= 2
      ? t('home:headerA11y', { name: props.locationName, index: props.pageIndex + 1, total: props.pageCount })
      : props.locationName;
  // Screen readers get the whole line in reading order, not the visual clusters.
  const dateLineA11y = dateParts === undefined ? undefined : [dateParts.day, dateParts.time, dateParts.updated].join(' · ');

  return (
    <GlassSurface
      radius={24}
      padding={{ vertical: 4, horizontal: 8 }}
      blurTarget={props.blurTarget}
      style={styles.glass}
      testID="home-header-glass"
    >
      <View style={styles.row}>
        <IconButton icon={Menu} accessibilityLabel={t('home:openMenu')} onPress={props.onOpenMenu} onWeather noInterstitial />
        <View
          accessible
          accessibilityLabel={dateLineA11y === undefined ? nameLabel : `${nameLabel}, ${dateLineA11y}`}
          style={styles.center}
        >
          <View style={styles.titleRow}>
            {props.isGps ? (
              <MapPin testID="home-header-gps-pin" size={icon.inline} color={colors.onWeather.link} />
            ) : null}
            <Text numberOfLines={1} ellipsizeMode="tail" style={[type.locationTitle, styles.shrink, { color: colors.onWeather.primary }]}>
              {props.locationName}
            </Text>
          </View>
          {dateParts === undefined ? null : <DateLineClusters parts={dateParts} />}
          {props.pageCount >= 2 ? <PageDots index={props.pageIndex} count={props.pageCount} /> : null}
        </View>
        <IconButton
          icon={Plus}
          iconSize={icon.action}
          accessibilityLabel={t('home:addLocation')}
          onPress={props.onAddLocation}
          onWeather
        />
      </View>
    </GlassSurface>
  );
}

type DateLineParts = { day: string; time: string; updated: string };

// "{weekday}, {date} · {time} · Updated {HH:MM}", every part in the location's time zone (R-21).
// Returned as three clusters: each translated cluster stays whole ("Cập nhật lúc 3:02 CH", "午後3:02に更新").
function useHeaderDateLine(props: HomeHeaderProps): DateLineParts | undefined {
  const { t } = useTranslation();
  const { nowSeconds, updatedAtSeconds, timezoneOffsetSeconds: offset, timeFormat, dateFormat } = props;
  if (updatedAtSeconds === undefined || offset === undefined) return undefined;
  const weekdayIndex = new Date((nowSeconds + offset) * 1000).getUTCDay();
  return {
    day: t('home:headerDay', {
      weekday: t(`home:weekday.${WEEKDAY_KEYS[weekdayIndex]}`),
      date: formatDate(nowSeconds, offset, dateFormat),
    }),
    time: formatTime(nowSeconds, offset, timeFormat, t),
    updated: t('home:headerUpdated', { updated: formatTime(updatedAtSeconds, offset, timeFormat, t) }),
  };
}

// Each cluster is its own Text that never breaks inside itself; the row wraps only between clusters,
// so a 12h line that is too long moves whole clusters to the next line instead of splitting "更新" or "Cập nhật lúc".
function DateLineClusters({ parts }: { parts: DateLineParts }) {
  const { colors, type } = useTheme();
  const textStyle = [type.caption, { color: colors.onWeather.secondary }, styles.cluster];
  return (
    <View testID="home-header-date-line" importantForAccessibility="no" style={styles.dateLine}>
      <Text numberOfLines={1} style={textStyle}>{`${parts.day} · `}</Text>
      <Text numberOfLines={1} style={textStyle}>{`${parts.time} · `}</Text>
      <Text numberOfLines={1} style={textStyle}>{parts.updated}</Text>
    </View>
  );
}

// Non-interactive pager indicator (OQ-D5); hidden from TalkBack, the header label already says "i of n".
function PageDots({ index, count }: { index: number; count: number }) {
  const { colors } = useTheme();
  return (
    <View testID="home-header-page-dots" importantForAccessibility="no-hide-descendants" style={styles.dots}>
      {Array.from({ length: count }, (_, dot) => {
        const size = dot === index ? 8 : 6;
        return (
          <View
            key={dot}
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: dot === index ? colors.onWeather.primary : colors.onWeather.secondary,
              opacity: dot === index ? 1 : 0.5,
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  glass: { marginHorizontal: 12 },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  center: { flex: 1, minWidth: 0, paddingTop: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shrink: { flexShrink: 1 },
  dateLine: { flexDirection: 'row', flexWrap: 'wrap' },
  cluster: { flexShrink: 1 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
});
