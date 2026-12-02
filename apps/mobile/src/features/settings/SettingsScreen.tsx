// Settings (S6, R-23/R-28/R-31), demo scope: Basics (auto refresh, language, appearance) + Units.
// Notifications (Phase 5), Remove ads / Restore / Ad privacy (Phase 3-4) and Terms & Privacy (OQ#6)
// are hidden, not disabled; later tasks add those rows. The ad banner lives at the app root.
import type { TFunction } from 'i18next';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { openMediationDebugger } from '@/ads/adsService';
import i18n, { getDeviceLanguage } from '@/i18n';
import { LANGUAGE_NAMES } from '@/i18n/languages';
import type { UnitSettings } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { OptionSheet, type SheetOption } from '@/ui/OptionSheet';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { SectionHeader } from '@/ui/SectionHeader';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { SettingRow } from '@/ui/SettingRow';
import { formatTime } from '@/weather/format';

import {
  UNIT_ROW_KEYS,
  autoRefreshOptions,
  languageOptions,
  languageValueLabel,
  themeOptions,
  unitOptions,
  unitValueLabel,
  type UnitKey,
} from './settingsOptions';

export function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation('settings', { i18n });
  const version = Constants.expoConfig?.version;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.colors.bg.app }]} edges={['top']} testID="settings-screen">
      <ScreenHeader title={t('title')} onBack={router.back} />
      <ScrollView contentContainerStyle={[styles.content, { gap: theme.space.xl }]}>
        <View>
          <SectionHeader title={t('section.basics')} variant="overline" />
          <Card padding="list">
            <AutoRefreshRow />
            <LanguageRow />
            <AppearanceRow />
          </Card>
        </View>
        <View>
          <SectionHeader title={t('section.units')} variant="overline" />
          <Card padding="list">
            {UNIT_ROW_KEYS.map((unitKey, index) => (
              <UnitRow key={unitKey} unitKey={unitKey} divider={index < UNIT_ROW_KEYS.length - 1} />
            ))}
          </Card>
        </View>
        {__DEV__ && Platform.OS === 'android' && !isRunningInExpoGo() ? <MediationDebuggerRow /> : null}
        {version ? (
          <Text style={[theme.type.caption, styles.version, { color: theme.colors.text.tertiary }]}>
            {t('version', { version })}
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function MediationDebuggerRow() {
  const { t } = useTranslation('errors', { i18n });
  const [opening, setOpening] = useState(false);
  const label = 'MAX Mediation Debugger';

  const open = async () => {
    if (opening) return;
    setOpening(true);
    try {
      if (!(await openMediationDebugger())) Alert.alert(label, t('generic.body'));
    } finally {
      setOpening(false);
    }
  };

  return (
    <Card padding="list">
      <SettingRow label={label} onPress={open} accessibilityState={{ busy: opening }} divider={false} />
    </Card>
  );
}

type OptionSettingRowProps<T extends string> = {
  label: string;
  subtitle?: string;
  valueLabel: string;
  options: readonly SheetOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
  tall?: boolean;
  divider?: boolean;
  testID: string;
};

// A row that opens its own OptionSheet (S6a). Each row owns its sheet, so closing always flips
// `visible` back to false and the next opening starts fresh (OptionSheet picks once per opening).
function OptionSettingRow<T extends string>({
  label,
  subtitle,
  valueLabel,
  options,
  selected,
  onSelect,
  tall,
  divider,
  testID,
}: OptionSettingRowProps<T>) {
  const [sheetVisible, setSheetVisible] = useState(false);
  return (
    <>
      <SettingRow
        label={label}
        subtitle={subtitle}
        value={valueLabel}
        onPress={() => setSheetVisible(true)}
        tall={tall}
        divider={divider}
        testID={testID}
      />
      <OptionSheet
        visible={sheetVisible}
        title={label}
        options={options}
        selectedValue={selected}
        onSelect={onSelect}
        onClose={() => setSheetVisible(false)}
        testID={`${testID}-sheet`}
      />
    </>
  );
}

function AutoRefreshRow() {
  const { t } = useTranslation('settings', { i18n });
  const autoRefresh = useSettingsStore((state) => state.autoRefresh);
  const setAutoRefresh = useSettingsStore((state) => state.setAutoRefresh);
  return (
    <OptionSettingRow
      label={t('autoRefresh.label')}
      subtitle={t('autoRefresh.subtitle')}
      valueLabel={t(`autoRefresh.option.${autoRefresh}`)}
      options={autoRefreshOptions(t)}
      selected={autoRefresh}
      onSelect={setAutoRefresh}
      tall
      testID="settings-auto-refresh"
    />
  );
}

function LanguageRow() {
  const { t } = useTranslation('settings', { i18n });
  const language = useSettingsStore((state) => state.language);
  const setLanguage = useSettingsStore((state) => state.setLanguage);
  return (
    <OptionSettingRow
      label={t('language.label')}
      subtitle={t('language.autoSubtitle', { name: LANGUAGE_NAMES[getDeviceLanguage()] })}
      valueLabel={languageValueLabel(language, t)}
      options={languageOptions(t)}
      selected={language}
      // The root layout applies the stored language to i18n at once (no restart, R-23).
      onSelect={setLanguage}
      tall
      testID="settings-language"
    />
  );
}

// Vertical row (label above a full-width control, design-spec S6 item 5); last row of its card.
function AppearanceRow() {
  const theme = useTheme();
  const { t } = useTranslation('settings', { i18n });
  const mode = useSettingsStore((state) => state.theme);
  const setTheme = useSettingsStore((state) => state.setTheme);
  return (
    <View style={styles.appearance}>
      <Text style={[theme.type.bodyL, { color: theme.colors.text.primary }]}>{t('theme.label')}</Text>
      <SegmentedControl
        options={themeOptions(t)}
        value={mode}
        onChange={setTheme}
        accessibilityLabel={t('theme.label')}
        testID="settings-theme"
      />
    </View>
  );
}

// Subtitle lists the choices; Time format instead previews the current time in the chosen format.
function unitSubtitle<K extends UnitKey>(
  unitKey: K,
  units: UnitSettings,
  options: readonly SheetOption<string>[],
  t: TFunction,
): string {
  if (unitKey !== 'timeFormat') return options.map((option) => option.label).join(' · ');
  const nowSeconds = Math.floor(Date.now() / 1000);
  const deviceOffsetSeconds = -new Date().getTimezoneOffset() * 60;
  return formatTime(nowSeconds, deviceOffsetSeconds, units.timeFormat, t);
}

function UnitRow<K extends UnitKey>({ unitKey, divider }: { unitKey: K; divider: boolean }) {
  const { t } = useTranslation('settings', { i18n });
  const units = useSettingsStore((state) => state.units);
  const setUnit = useSettingsStore((state) => state.setUnit);
  const options = unitOptions(unitKey, t);
  const labelKey: string = `unitRow.${unitKey}`;
  return (
    <OptionSettingRow
      label={t(labelKey)}
      subtitle={unitSubtitle(unitKey, units, options, t)}
      valueLabel={unitValueLabel(unitKey, units[unitKey], t)}
      options={options}
      selected={units[unitKey]}
      onSelect={(value) => setUnit(unitKey, value)}
      divider={divider}
      testID={`settings-unit-${unitKey}`}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingTop: 4, paddingHorizontal: 20, paddingBottom: 24 },
  appearance: { paddingVertical: 14, gap: 10 },
  version: { paddingStart: 4 },
});
