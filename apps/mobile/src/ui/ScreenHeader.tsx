import { ArrowLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { IconButton } from './IconButton';

type ScreenHeaderProps = {
  title: string;
  // Omit on root screens: no back button is rendered.
  onBack?: () => void;
  // Up to 2 IconButtons on the right (design-spec §4.1).
  actions?: ReactNode;
  // Hourly/Daily detail (S8, S9) sit on a weather gradient and use onWeather.* roles.
  onWeather?: boolean;
  testID?: string;
};

export function ScreenHeader({ title, onBack, actions, onWeather = false, testID }: ScreenHeaderProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  // Header padding is 8 so the 48 dp icon aligns with the 20 dp screen margin; without a back
  // button the title needs the remaining 12 dp to sit on that margin.
  const titleInset = onBack ? 0 : theme.space.md;

  return (
    <View
      testID={testID}
      style={[
        styles.row,
        { paddingVertical: theme.space.md, paddingHorizontal: theme.space.sm, gap: theme.space.xs },
      ]}
    >
      {onBack ? (
        <IconButton icon={ArrowLeft} accessibilityLabel={t('back')} onPress={onBack} onWeather={onWeather} />
      ) : null}
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={[
          theme.type.screenTitle,
          styles.title,
          {
            marginStart: titleInset,
            color: onWeather ? theme.colors.onWeather.primary : theme.colors.text.primary,
          },
        ]}
      >
        {title}
      </Text>
      {actions ? <View style={[styles.row, { gap: theme.space.xs }]}>{actions}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1 },
});
