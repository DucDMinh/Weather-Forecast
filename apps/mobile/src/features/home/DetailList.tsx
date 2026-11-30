// Home block 8 "Details" (R-21, design-spec S2 + §4.7): SectionHeader + list card of DetailRows.
// A field missing from the payload hides its row (never "--"); values follow the Settings units (R-23).
import { Cloud, Droplets, Eye, Sun, Thermometer, type LucideIcon } from 'lucide-react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import type { UnitSettings } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { SectionHeader } from '@/ui/SectionHeader';
import type { Current } from '@/weather/types';
import { convertTemperature, convertVisibility, roundForDisplay } from '@/weather/units';

export type UvLevel = 'low' | 'moderate' | 'high' | 'veryHigh' | 'extreme';

// WHO UV index categories on the displayed (whole-number) index: 0-2, 3-5, 6-7, 8-10, 11+.
// Classifying the rounded value keeps "3 · Moderate" consistent with the number shown.
export function uvLevel(uvi: number): UvLevel {
  const index = roundForDisplay(uvi, 0);
  if (index <= 2) return 'low';
  if (index <= 5) return 'moderate';
  if (index <= 7) return 'high';
  if (index <= 10) return 'veryHigh';
  return 'extreme';
}

type DetailRowData = { id: string; Icon: LucideIcon; label: string; value: string };

function DetailRow({ Icon, label, value, showDivider }: DetailRowData & { showDivider: boolean }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={[
        styles.row,
        { minHeight: theme.layout.rowMinHeight.detail, gap: theme.space.md },
        showDivider && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border.divider },
      ]}
    >
      <View importantForAccessibility="no" accessibilityElementsHidden style={[styles.iconSlot, { width: theme.icon.md }]}>
        <Icon size={theme.icon.md} color={theme.colors.text.secondary} strokeWidth={theme.icon.strokeWidth} />
      </View>
      <Text numberOfLines={2} style={[theme.type.body, styles.label, { color: theme.colors.text.secondaryStrong }]}>
        {label}
      </Text>
      <Text style={[theme.type.bodyL, styles.value, { color: theme.colors.text.primary }]}>{value}</Text>
    </View>
  );
}

// Fixed order (design-spec S2 block 8); a field absent from the payload contributes no row.
function buildDetailRows(current: Current, units: UnitSettings, t: TFunction): DetailRowData[] {
  const rows: DetailRowData[] = [];
  if (current.humidity !== undefined) {
    const value = t('units:percent', { value: roundForDisplay(current.humidity, 0) });
    rows.push({ id: 'humidity', Icon: Droplets, label: t('metrics:humidity'), value });
  }
  if (current.uvi !== undefined) {
    const level = t(`metrics:uvLevel.${uvLevel(current.uvi)}`);
    const value = t('metrics:uvValue', { index: roundForDisplay(current.uvi, 0), level });
    rows.push({ id: 'uvi', Icon: Sun, label: t('metrics:uvIndex'), value });
  }
  if (current.visibility !== undefined) {
    const value = `${convertVisibility(current.visibility, units.visibility)} ${t(`units:visibility.${units.visibility}`)}`;
    rows.push({ id: 'visibility', Icon: Eye, label: t('metrics:visibility'), value });
  }
  if (current.dew_point !== undefined) {
    const value = t('units:degrees', { value: convertTemperature(current.dew_point, units.temperature) });
    rows.push({ id: 'dewPoint', Icon: Thermometer, label: t('metrics:dewPoint'), value });
  }
  if (current.clouds !== undefined) {
    const value = t('units:percent', { value: roundForDisplay(current.clouds, 0) });
    rows.push({ id: 'clouds', Icon: Cloud, label: t('metrics:cloudCover'), value });
  }
  return rows;
}

type DetailListProps = { current: Current };

export function DetailList({ current }: DetailListProps) {
  const { t } = useTranslation(['metrics', 'units', 'home']);
  const units = useSettingsStore((state) => state.units);
  const rows = buildDetailRows(current, units, t);
  if (rows.length === 0) return null;

  return (
    <View testID="details-block">
      <SectionHeader title={t('home:section.details')} onWeather />
      <Card padding="list">
        {rows.map((row, index) => (
          <DetailRow key={row.id} {...row} showDivider={index < rows.length - 1} />
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  iconSlot: { alignItems: 'center' },
  label: { flex: 1 },
  // Value never shrinks; long translated labels wrap to 2 lines instead (design-spec §0.8).
  value: { flexShrink: 0, fontWeight: '500' },
});
