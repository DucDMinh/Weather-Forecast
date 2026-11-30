import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import type { TemperatureUnit } from '@/settings/schema';
import { useTheme } from '@/theme/ThemeProvider';
import { HERO_MAX_FONT_SIZE_MULTIPLIER, TABULAR_NUMS } from '@/theme/tokens';
import { WeatherGlyph } from '@/ui/WeatherGlyph';
import type { Current, Daily } from '@/weather/types';
import { convertTemperature } from '@/weather/units';

type HeroCurrentProps = {
  current: Current;
  // `daily[0]` = today in the location's time zone; source of today's high/low.
  today: Daily | undefined;
  temperatureUnit: TemperatureUnit;
};

function capitalizeFirst(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

// Current-conditions hero (S2 block 4). Every part whose payload field is absent is hidden, never "--".
export function HeroCurrent({ current, today, temperatureUnit }: HeroCurrentProps) {
  const { t } = useTranslation();
  const { colors, type, icon } = useTheme();
  const degrees = (celsius: number) => t('units:degrees', { value: convertTemperature(celsius, temperatureUnit) });
  const condition = current.weather?.[0];
  const high = today?.temp?.max;
  const low = today?.temp?.min;
  const secondaryText = [type.body, { color: colors.onWeather.secondary }];

  return (
    <View style={styles.hero}>
      <View style={styles.mainRow}>
        <WeatherGlyph id={condition?.id} icon={condition?.icon} size={icon.hero} />
        {current.temp !== undefined ? (
          <Text
            maxFontSizeMultiplier={HERO_MAX_FONT_SIZE_MULTIPLIER}
            style={[type.displayXL, { color: colors.onWeather.primary, fontVariant: [...TABULAR_NUMS] }]}
          >
            {degrees(current.temp)}
          </Text>
        ) : null}
      </View>
      <View style={styles.secondaryRow}>
        {high !== undefined && low !== undefined ? (
          // One TalkBack stop reading "High 27°, low 19°" instead of the raw ↑ ↓ characters.
          <View
            accessible
            accessibilityLabel={t('home:hero.highLowA11y', { high: degrees(high), low: degrees(low) })}
            style={styles.highLow}
          >
            <Text style={secondaryText}>{t('home:hero.high', { temp: degrees(high) })}</Text>
            <Text style={secondaryText}>{t('home:hero.low', { temp: degrees(low) })}</Text>
          </View>
        ) : null}
        {current.feels_like !== undefined ? (
          <Text style={secondaryText}>{t('home:hero.feelsLike', { temp: degrees(current.feels_like) })}</Text>
        ) : null}
      </View>
      {condition?.description ? (
        <Text style={[type.conditionHero, styles.description, { color: colors.onWeather.primary }]}>
          {capitalizeFirst(condition.description)}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingTop: 8, paddingBottom: 12 },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  secondaryRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14 },
  highLow: { flexDirection: 'row', gap: 14 },
  description: { textAlign: 'center' },
});
