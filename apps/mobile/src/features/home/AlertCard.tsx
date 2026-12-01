import { TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { TimeFormat } from '@/settings/schema';
import { useTheme } from '@/theme/ThemeProvider';
import { formatTime } from '@/weather/format';
import type { Alert } from '@/weather/types';

type NamedAlert = Alert & { event: string };

type AlertCardProps = {
  /** Absent and `[]` both render nothing. */
  alerts: Alert[] | undefined;
  timezoneOffsetSeconds: number;
  timeFormat: TimeFormat;
};

// "{sender} · {start} to {end}", dropping whichever part the payload lacks.
function usePeriodLine(alert: NamedAlert, timezoneOffsetSeconds: number, timeFormat: TimeFormat): string | null {
  const { t } = useTranslation();
  const sender = alert.sender_name;
  if (alert.start === undefined || alert.end === undefined) return sender ?? null;
  const start = formatTime(alert.start, timezoneOffsetSeconds, timeFormat, t);
  const end = formatTime(alert.end, timezoneOffsetSeconds, timeFormat, t);
  return sender ? t('home:alerts.period', { sender, start, end }) : t('home:alerts.timeRange', { start, end });
}

// Hazard alert (design-spec §4.22, R-21): first alert + "+n more"; tap expands the source description in place.
export function AlertCard({ alerts, timezoneOffsetSeconds, timeFormat }: AlertCardProps) {
  // Alerts without `event` have nothing to title them with, so the app skips them (types.ts).
  const named = (alerts ?? []).filter((alert): alert is NamedAlert => Boolean(alert.event));
  if (named.length === 0) return null;
  return (
    <AlertCardBody
      first={named[0]}
      moreCount={named.length - 1}
      timezoneOffsetSeconds={timezoneOffsetSeconds}
      timeFormat={timeFormat}
    />
  );
}

type AlertCardBodyProps = {
  first: NamedAlert;
  moreCount: number;
  timezoneOffsetSeconds: number;
  timeFormat: TimeFormat;
};

function AlertCardBody({ first, moreCount, timezoneOffsetSeconds, timeFormat }: AlertCardBodyProps) {
  const { t } = useTranslation();
  const { colors, type, icon, radius } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const period = usePeriodLine(first, timezoneOffsetSeconds, timeFormat);
  const captionStyle = [type.caption, { color: colors.text.secondaryStrong }];

  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" testID="alert-card">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((open) => !open)}
        style={[styles.card, { backgroundColor: colors.status.dangerContainer, borderRadius: radius.card }]}
      >
        <View style={styles.titleRow}>
          <TriangleAlert size={icon.md} color={colors.status.danger} />
          <Text style={[type.bodyL, styles.title, { fontFamily: type.label.fontFamily, color: colors.text.primary }]}>{first.event}</Text>
        </View>
        {period ? <Text style={captionStyle}>{period}</Text> : null}
        {moreCount > 0 ? <Text style={captionStyle}>{t('home:alerts.moreAlerts', { count: moreCount })}</Text> : null}
        {expanded && first.description ? (
          <Text style={[type.bodyS, { color: colors.text.primary }]}>{first.description}</Text>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // bodyL at weight 500 (§4.22): borrow the 500 family from `label`, as PillButton/Tabs do.
  title: { flexShrink: 1, fontWeight: '500' },
});
