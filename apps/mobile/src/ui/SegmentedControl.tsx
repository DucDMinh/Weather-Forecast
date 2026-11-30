import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { radius, type Theme } from '@/theme/tokens';

// Segmented control (design-spec §4.9): Appearance (3 cells, accent) and Notifications (TẮT/MỞ, success).
export type SegmentOption<T extends string> = { value: T; label: string };
type Tone = 'accent' | 'success';

type SegmentedControlProps<T extends string> = {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  // 'success' = Notifications ON style; 'accent' = Appearance.
  tone?: Tone;
  // Visible height: 36 (Appearance) or 32 (Notifications).
  height?: 32 | 36;
  accessibilityLabel?: string;
  testID?: string;
};

const TRACK_PADDING = 3;

function selectedColors(theme: Theme, tone: Tone) {
  return tone === 'success'
    ? { bg: theme.colors.status.success, fg: theme.colors.text.onSuccess }
    : { bg: theme.colors.accent.sky, fg: theme.colors.text.onAccent };
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  tone = 'accent',
  height = 36,
  accessibilityLabel,
  testID,
}: SegmentedControlProps<T>) {
  const theme = useTheme();
  // hitSlop cannot reach past the parent's bounds (RN docs), so each cell is MIN_TOUCH tall and
  // the visible track is drawn behind it; the negative margin keeps the layout footprint at `height`.
  const overflow = (theme.minTouch - height) / 2;

  return (
    <View
      style={[styles.root, { height: theme.minTouch, marginVertical: -overflow }]}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      <View
        style={[styles.track, { top: overflow, height, backgroundColor: theme.colors.bg.raised }]}
        importantForAccessibility="no"
      />
      {options.map((option) => (
        <Segment
          key={option.value}
          label={option.label}
          checked={option.value === value}
          onPress={() => onChange(option.value)}
          pillHeight={height - TRACK_PADDING * 2}
          tone={tone}
          testID={testID ? `${testID}-${option.value}` : undefined}
        />
      ))}
    </View>
  );
}

type SegmentProps = {
  label: string;
  checked: boolean;
  onPress: () => void;
  pillHeight: number;
  tone: Tone;
  testID?: string;
};

function Segment({ label, checked, onPress, pillHeight, tone, testID }: SegmentProps) {
  const theme = useTheme();
  const selected = selectedColors(theme, tone);
  return (
    <Pressable
      style={[styles.cell, { height: theme.minTouch, minWidth: theme.minTouch }]}
      onPress={() => {
        if (!checked) onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      testID={testID}
    >
      <View
        style={[styles.pill, { height: pillHeight }, checked && { backgroundColor: selected.bg }]}
        testID={testID ? `${testID}-pill` : undefined}
      >
        <Text
          style={[theme.type.label, { color: checked ? selected.fg : theme.colors.text.secondaryStrong }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: TRACK_PADDING },
  track: { position: 'absolute', left: 0, right: 0, borderRadius: radius.pill },
  // Content-sized cells that grow to fill a wide parent. `flex: 1` (basis 0) would give the control
  // no intrinsic width, so as a SettingRow trailing control it would collapse or squeeze the label.
  cell: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', justifyContent: 'center' },
  pill: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
