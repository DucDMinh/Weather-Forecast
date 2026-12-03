import { useEffect, useEffectEvent, useRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import i18n from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, typography } from '@/theme/tokens';
import { useUiStore } from '@/ui/uiStore';

// Bottom sheet with a radio list (design-spec §4.23, S6a). Controlled: the parent owns `visible`.
export type SheetOption<T extends string> = { value: T; label: string };

type OptionSheetProps<T extends string> = {
  visible: boolean;
  // Sheet title = the label of the settings row that opened it.
  title: string;
  options: readonly SheetOption<T>[];
  selectedValue: T;
  // Called only when a different option is picked; the sheet then asks to close.
  onSelect: (value: T) => void;
  // Scrim tap, Android back button, or after a pick.
  onClose: () => void;
  // "Sheet open" flag for the paywall never-when rule (R-44).
  onOpenChange?: (open: boolean) => void;
  testID?: string;
};

export function OptionSheet<T extends string>({
  visible,
  title,
  options,
  selectedValue,
  onSelect,
  onClose,
  onOpenChange,
  testID = 'option-sheet',
}: OptionSheetProps<T>) {
  const theme = useTheme();
  const { t } = useTranslation('common', { i18n });
  useOpenChangeSignal(visible, onOpenChange);

  const pick = usePickOnce(visible, (value: T) => {
    if (value !== selectedValue) onSelect(value);
    onClose();
  });

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose} testID={testID}>
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.bg.scrim }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('close')}
          testID={`${testID}-scrim`}
        />
        <View style={[styles.panel, theme.elevation.sheet, { backgroundColor: theme.colors.bg.surface }]}>
          <Text style={[theme.type.titleS, styles.title, { color: theme.colors.text.primary }]} accessibilityRole="header">
            {title}
          </Text>
          <ScrollView accessibilityRole="radiogroup" accessibilityLabel={title}>
            {options.map((option) => (
              <RadioRow
                key={option.value}
                label={option.label}
                checked={option.value === selectedValue}
                onPress={() => pick(option.value)}
                testID={`${testID}-option-${option.value}`}
              />
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// Cleanup also reports `false` when the sheet unmounts while open, so a stale sheetOpen
// flag can never block the paywall forever. useEffectEvent keeps an inline parent callback
// from re-firing the effect on every render. Every sheet writes the UI store flag (G6), so the
// interstitial guard sees any open sheet without each parent wiring it up.
function useOpenChangeSignal(visible: boolean, onOpenChange?: (open: boolean) => void) {
  const emitOpenChange = useEffectEvent((open: boolean) => {
    useUiStore.getState().setSheetOpen(open);
    onOpenChange?.(open);
  });
  useEffect(() => {
    if (!visible) return;
    emitOpenChange(true);
    return () => emitOpenChange(false);
  }, [visible]);
}

// The modal stays mounted during its close fade, so a fast second tap could pick again;
// only the first pick per opening counts.
function usePickOnce<T>(visible: boolean, onPick: (value: T) => void) {
  const pickedRef = useRef(false);
  useEffect(() => {
    if (visible) pickedRef.current = false;
  }, [visible]);
  return (value: T) => {
    if (pickedRef.current) return;
    pickedRef.current = true;
    onPick(value);
  };
}

type RadioRowProps = { label: string; checked: boolean; onPress: () => void; testID: string };

function RadioRow({ label, checked, onPress, testID }: RadioRowProps) {
  const theme = useTheme();
  const ringColor = checked ? theme.colors.accent.sky : theme.colors.border.decor;
  return (
    <Pressable
      style={[styles.radioRow, { minHeight: theme.layout.rowMinHeight.radio, gap: theme.space.md }]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      testID={testID}
    >
      <View style={[styles.radio, { borderColor: ringColor }]} importantForAccessibility="no">
        {checked ? (
          <View style={[styles.radioDot, { backgroundColor: theme.colors.accent.sky }]} testID={`${testID}-dot`} />
        ) : null}
      </View>
      <Text style={[theme.type.bodyL, styles.radioLabel, { color: theme.colors.text.primary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  panel: {
    maxHeight: '80%',
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingVertical: 8,
    paddingHorizontal: 20,
  },
  // titleS defaults to 500; the sheet title is 700, which needs the 700 font family on Android.
  title: { fontWeight: '700', fontFamily: typography.sectionTitle.fontFamily, paddingVertical: 12 },
  radioRow: { flexDirection: 'row', alignItems: 'center' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  radioLabel: { flex: 1 },
});
