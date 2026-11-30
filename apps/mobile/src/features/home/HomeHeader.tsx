import { MapPin, Menu, Plus } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import type { DateFormat, TimeFormat } from '@/settings/schema';
import { useTheme } from '@/theme/ThemeProvider';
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
};

// Home header (design-spec §4.2, R-21): menu · location name + date line (+ page dots) · add.
export function HomeHeader(props: HomeHeaderProps) {
  const { t } = useTranslation();
  const { colors, type, icon } = useTheme();
  const dateLine = useHeaderDateLine(props);
  // "i of n" only means something when there is a pager to swipe (≥ 2 locations).
  const nameLabel =
    props.pageCount >= 2
      ? t('home:headerA11y', { name: props.locationName, index: props.pageIndex + 1, total: props.pageCount })
      : props.locationName;

  return (
    <View style={styles.row}>
      <IconButton icon={Menu} accessibilityLabel={t('home:openMenu')} onPress={props.onOpenMenu} onWeather />
      <View
        accessible
        accessibilityLabel={dateLine === undefined ? nameLabel : `${nameLabel}, ${dateLine}`}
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
        {dateLine === undefined ? null : (
          <Text style={[type.caption, { color: colors.onWeather.secondary }]}>{dateLine}</Text>
        )}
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
  );
}

// "{weekday}, {date} · {time} · Updated {HH:MM}", every part in the location's time zone (R-21).
function useHeaderDateLine(props: HomeHeaderProps): string | undefined {
  const { t } = useTranslation();
  const { nowSeconds, updatedAtSeconds, timezoneOffsetSeconds: offset, timeFormat, dateFormat } = props;
  if (updatedAtSeconds === undefined || offset === undefined) return undefined;
  const weekdayIndex = new Date((nowSeconds + offset) * 1000).getUTCDay();
  const day = t('home:headerDay', {
    weekday: t(`home:weekday.${WEEKDAY_KEYS[weekdayIndex]}`),
    date: formatDate(nowSeconds, offset, dateFormat),
  });
  return t('home:headerDateLine', {
    date: day,
    time: formatTime(nowSeconds, offset, timeFormat),
    updated: formatTime(updatedAtSeconds, offset, timeFormat),
  });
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
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: 12, paddingHorizontal: 8, paddingBottom: 8 },
  center: { flex: 1, minWidth: 0, paddingTop: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shrink: { flexShrink: 1 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
});
