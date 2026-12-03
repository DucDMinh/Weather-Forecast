// Notifications group of Settings (R-23, S6): master switch, daily summary with its time, rain and
// severe-weather alerts, and a warning row when the OS has denied notification permission.
// Turning the master switch on is the explicit user action that may open the OS dialog (Decision 63);
// sending the choices to the backend is done by usePushSync, which never opens the dialog.
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import type { TFunction } from 'i18next';
import { isRunningInExpoGo } from 'expo';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Linking, StyleSheet, View } from 'react-native';

import i18n from '@/i18n';
import { runExternal } from '@/lib/externalActivity';
import { requestPushPermission } from '@/push/push';
import { requestPushSync } from '@/push/usePushSync';
import type { NotificationKind, TimeFormat } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { PillButton } from '@/ui/PillButton';
import { SegmentedControl, type SegmentOption } from '@/ui/SegmentedControl';
import { SettingRow } from '@/ui/SettingRow';
import { useSheetOpenSignal } from '@/ui/useSheetOpenSignal';
import { formatTime } from '@/weather/format';

const FALLBACK_SUMMARY_HOUR = 7;
const FALLBACK_SUMMARY_MINUTE = 0;

export function NotificationSettings() {
  const { t } = useTranslation('notifications', { i18n });
  const enabled = useSettingsStore((state) => state.notificationsEnabled);
  const setEnabled = useSettingsStore((state) => state.setNotificationsEnabled);
  const summaryOn = useSettingsStore((state) => state.notificationKinds.includes('summary'));
  const permissionDenied = useSystemPermissionDenied();
  const onMasterSwitchChange = useMasterSwitchChange(setEnabled);

  return (
    <>
      <SettingRow
        label={t('label')}
        subtitle={t('subtitle')}
        trailing={
          <OnOffControl
            on={enabled}
            onChange={onMasterSwitchChange}
            accessibilityLabel={t('label')}
            testID="settings-notifications-enabled"
          />
        }
        testID="settings-notifications-master"
      />
      {permissionDenied ? <PermissionRow /> : null}
      {/* Dimmed and non-touchable while the master switch is off; the saved values stay visible. */}
      <View style={{ opacity: enabled ? 1 : 0.38 }} pointerEvents={enabled ? 'auto' : 'none'}>
        <KindRow
          kind="summary"
          label={t('dailySummary')}
          subtitle={t('dailySummarySubtitle')}
          divider={false}
        />
        <View style={styles.nestedTime}>
          <SummaryTimeButton enabled={enabled && summaryOn} />
        </View>
        <KindRow kind="rain" label={t('rainAlert')} subtitle={t('rainAlertSubtitle')} />
        <KindRow kind="severe" label={t('severeAlert')} subtitle={t('severeAlertSubtitle')} />
      </View>
    </>
  );
}

// Switch on = explicit request: store the choice, then ask the OS (a refusal keeps the switch on, and the
// warning row explains it). The user's own tap is the consent, so an OS permission that was already granted
// counts too and no extra dialog is shown. Either grant re-syncs at once, since the payload alone would not
// trigger a registration.
function useMasterSwitchChange(setEnabled: (enabled: boolean) => void): (enabled: boolean) => void {
  return useCallback(
    (enabled: boolean) => {
      setEnabled(enabled);
      if (!enabled) return;
      void requestPushPermission(() => useSettingsStore.getState().setNotificationPromptAsked(true))
        .then((answer) => {
          if (answer === 'granted' || answer === 'already-granted') requestPushSync();
        })
        .catch((error) => console.warn('[settings] push permission request failed', error));
    },
    [setEnabled],
  );
}

// Reads the OS permission on mount and on every return to the foreground: the user may have changed
// it in the system settings screen meanwhile (L13-f). Only an explicit `denied` shows the warning:
// `undetermined` means the app has not asked yet. Expo Go and builds without the native module report false.
function useSystemPermissionDenied(): boolean {
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    let active = true;
    const readPermission = () => {
      void isSystemPermissionDenied().then((value) => {
        if (active) setDenied(value);
      });
    };
    readPermission();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') readPermission();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return denied;
}

async function isSystemPermissionDenied(): Promise<boolean> {
  if (isRunningInExpoGo()) return false;
  try {
    // Lazy require, same guard as push.ts: expo-notifications needs native code.
    /* eslint-disable @typescript-eslint/no-require-imports -- Load the native module only after the Expo Go check. */
    const notifications: typeof import('expo-notifications') = require('expo-notifications');
    /* eslint-enable @typescript-eslint/no-require-imports */
    const current = await notifications.getPermissionsAsync();
    return current.status === 'denied';
  } catch (error) {
    console.warn('[settings] notification permission read failed', error);
    return false;
  }
}

// Android 13+ and iOS only let the user re-enable notifications in the system settings screen.
function openSystemNotificationSettings() {
  void runExternal('permission', () => Linking.openSettings()).catch((error) =>
    console.warn('[settings] open system settings failed', error),
  );
}

function PermissionRow() {
  const { t } = useTranslation('notifications', { i18n });
  return (
    <SettingRow
      label={t('permissionDenied')}
      trailing={
        <PillButton
          label={t('openSystem')}
          variant="tonal"
          size="card"
          onPress={openSystemNotificationSettings}
          testID="settings-notifications-open-system"
        />
      }
      testID="settings-notifications-permission"
    />
  );
}

// Two-state switch (TẮT / BẬT); the success tone marks the "on" state (design-spec S6).
function OnOffControl({
  on,
  onChange,
  accessibilityLabel,
  testID,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  accessibilityLabel: string;
  testID: string;
}) {
  const { t } = useTranslation('notifications', { i18n });
  const options: SegmentOption<'off' | 'on'>[] = [
    { value: 'off', label: t('off') },
    { value: 'on', label: t('on') },
  ];
  return (
    <SegmentedControl
      options={options}
      value={on ? 'on' : 'off'}
      onChange={(value) => onChange(value === 'on')}
      tone={on ? 'success' : 'accent'}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    />
  );
}

function KindRow({
  kind,
  label,
  subtitle,
  divider = true,
}: {
  kind: NotificationKind;
  label: string;
  subtitle: string;
  divider?: boolean;
}) {
  const on = useSettingsStore((state) => state.notificationKinds.includes(kind));
  const setKind = useSettingsStore((state) => state.setNotificationKind);
  return (
    <SettingRow
      label={label}
      subtitle={subtitle}
      divider={divider}
      trailing={
        <OnOffControl
          on={on}
          onChange={(value) => setKind(kind, value)}
          accessibilityLabel={label}
          testID={`settings-notifications-${kind}`}
        />
      }
      testID={`settings-notifications-row-${kind}`}
    />
  );
}

// Shows the saved time even when disabled (OQ-D7); tapping opens the Android time picker (design-spec S6a).
function SummaryTimeButton({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation('notifications', { i18n });
  const timeFormat = useSettingsStore((state) => state.units.timeFormat);
  const summaryTime = useSettingsStore((state) => state.summaryTime);
  const setSummaryTime = useSettingsStore((state) => state.setSummaryTime);
  const [pickerVisible, setPickerVisible] = useState(false);
  // Keep pickerValue stable while the dialog is open so Android DateTimePicker does not re-open on re-renders.
  const [pickerValue, setPickerValue] = useState(() => hhmmToDate(summaryTime));
  const title = t('summaryTime');

  useSheetOpenSignal(enabled && pickerVisible);

  // Close cleanly if the row becomes disabled while open, without calling setState inside an effect.
  if (!enabled && pickerVisible) {
    setPickerVisible(false);
  }

  const openPicker = useCallback(() => {
    setPickerValue(hhmmToDate(summaryTime));
    setPickerVisible(true);
  }, [summaryTime]);

  const handlePickerChange = useCallback(
    (event: DateTimePickerEvent, selectedDate?: Date) => {
      setPickerVisible(false);
      if (event.type === 'set' && selectedDate) {
        setSummaryTime(dateToHhmm(selectedDate));
      }
    },
    [setSummaryTime],
  );

  const handlePickerError = useCallback((error: Error) => {
    console.warn('[settings] summary time picker failed', error);
    setPickerVisible(false);
  }, []);

  return (
    <>
      <PillButton
        label={formatClock(summaryTime, timeFormat, t)}
        variant="tonal"
        size="card"
        disabled={!enabled}
        onPress={openPicker}
        accessibilityLabel={title}
        testID="settings-summary-time"
      />
      {pickerVisible ? (
        <DateTimePicker
          mode="time"
          value={pickerValue}
          is24Hour={timeFormat === '24h'}
          onChange={handlePickerChange}
          onError={handlePickerError}
          testID="settings-summary-time-picker"
        />
      ) : null}
    </>
  );
}

export function formatClock(hhmm: string, timeFormat: TimeFormat, t: TFunction): string {
  return formatTime(hhmmToSeconds(hhmm), 0, timeFormat, t);
}

function parseHhmm(hhmm: string): [number, number] {
  const [rawHours, rawMinutes] = hhmm.split(':').map(Number);
  const valid =
    Number.isInteger(rawHours) &&
    Number.isInteger(rawMinutes) &&
    rawHours >= 0 &&
    rawHours < 24 &&
    rawMinutes >= 0 &&
    rawMinutes < 60;
  return valid ? [rawHours, rawMinutes] : [FALLBACK_SUMMARY_HOUR, FALLBACK_SUMMARY_MINUTE];
}

function hhmmToDate(hhmm: string): Date {
  const [hours, minutes] = parseHhmm(hhmm);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date;
}

function dateToHhmm(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

// formatTime takes seconds since midnight when the offset is 0.
function hhmmToSeconds(hhmm: string): number {
  const [hours, minutes] = parseHhmm(hhmm);
  return (hours * 60 + minutes) * 60;
}

const styles = StyleSheet.create({
  nestedTime: { paddingStart: 16, paddingBottom: 12, alignItems: 'flex-start' },
});
