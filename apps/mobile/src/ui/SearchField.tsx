import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type ViewStyle } from 'react-native';
import { Search, X } from 'lucide-react-native';

import { useTheme } from '../theme/ThemeProvider';
import type { Theme } from '../theme/tokens';

// S5: search fires 300 ms after the user stops typing.
export const DEFAULT_SEARCH_DEBOUNCE_MS = 300;

type SearchFieldProps = {
  placeholder: string;
  clearLabel: string;
  // Called with the latest text once typing pauses for `debounceMs`, and immediately with '' on clear.
  onDebouncedChange: (text: string) => void;
  debounceMs?: number;
  // S5 opened from the S4 search field starts with the keyboard up (design-spec S4).
  autoFocus?: boolean;
  testID?: string;
};

export function SearchField({
  placeholder,
  clearLabel,
  onDebouncedChange,
  debounceMs = DEFAULT_SEARCH_DEBOUNCE_MS,
  autoFocus = false,
  testID,
}: SearchFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const { text, change, clear } = useDebouncedText(onDebouncedChange, debounceMs);

  return (
    <View testID={testID} style={[styles.field, fieldFrameStyle(theme, focused)]}>
      <View importantForAccessibility="no-hide-descendants">
        <Search size={theme.icon.sm} color={theme.colors.text.secondary} strokeWidth={theme.icon.strokeWidth} />
      </View>
      <TextInput
        value={text}
        onChangeText={change}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.text.secondary}
        accessibilityLabel={placeholder}
        autoCorrect={false}
        autoFocus={autoFocus}
        returnKeyType="search"
        style={[styles.input, theme.type.body, { color: theme.colors.text.primary }]}
      />
      {text.length > 0 ? <ClearButton label={clearLabel} onPress={clear} /> : null}
    </View>
  );
}

// Focus thickens the border to 2; padding shrinks by the same amount so the content does not shift.
function fieldFrameStyle(theme: Theme, focused: boolean): ViewStyle {
  const borderWidth = focused ? 2 : 1;
  return {
    borderRadius: theme.radius.input,
    borderWidth,
    borderColor: focused ? theme.colors.focus.ring : theme.colors.border.input,
    paddingLeft: theme.space.lg + 1 - borderWidth,
    paddingRight: theme.space.xs + 1 - borderWidth,
  };
}

function ClearButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.clearButton, { width: theme.minTouch, height: theme.minTouch }]}
    >
      <X size={theme.icon.sm} color={theme.colors.text.secondary} strokeWidth={theme.icon.strokeWidth} />
    </Pressable>
  );
}

// Holds the typed text and reports it once typing pauses for `debounceMs`.
function useDebouncedText(onDebouncedChange: (text: string) => void, debounceMs: number) {
  const [text, setText] = useState('');
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelPending = () => {
    if (pendingTimer.current !== null) clearTimeout(pendingTimer.current);
    pendingTimer.current = null;
  };

  // A search scheduled before unmount must not fire into a screen that is gone.
  useEffect(() => () => cancelPending(), []);

  const change = (next: string) => {
    setText(next);
    cancelPending();
    pendingTimer.current = setTimeout(() => onDebouncedChange(next), debounceMs);
  };

  // Clearing cancels the pending search too, otherwise the old query would land after the reset.
  const clear = () => {
    cancelPending();
    setText('');
    onDebouncedChange('');
  };

  return { text, change, clear };
}

const styles = StyleSheet.create({
  field: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, paddingVertical: 0 },
  clearButton: { alignItems: 'center', justifyContent: 'center' },
});
