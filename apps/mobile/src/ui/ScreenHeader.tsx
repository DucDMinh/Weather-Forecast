import { ArrowLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import type { GlassBlurTarget } from './BackdropBlurTarget';
import { GlassSurface } from './GlassSurface';
import { IconButton } from './IconButton';

type ScreenHeaderProps = {
  title: string;
  // Omit on root screens: no back button is rendered.
  onBack?: () => void;
  // Up to 2 IconButtons on the right (design-spec §4.1).
  actions?: ReactNode;
  // Hourly/Daily detail (S8, S9) sit on a weather gradient and use onWeather.* roles.
  onWeather?: boolean;
  // CR-014: S8/S9 use the glass bar (blur + tint + bottom border); every other screen keeps the flat header.
  glass?: boolean;
  // Android blur target override; defaults to the enclosing WeatherBackdrop's BlurTargetView (CR-014 F1).
  blurTarget?: GlassBlurTarget;
  testID?: string;
};

export function ScreenHeader({ title, onBack, actions, onWeather = false, glass = false, blurTarget, testID }: ScreenHeaderProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  // Header padding is 8 so the 48 dp icon aligns with the 20 dp screen margin; without a back
  // button the title needs the remaining 12 dp to sit on that margin.
  const titleInset = onBack ? 0 : theme.space.md;
  const content = (
    <>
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
    </>
  );

  if (glass) {
    return (
      <GlassSurface
        radius={0}
        padding={{ vertical: theme.space.md, horizontal: theme.space.sm }}
        blurTarget={blurTarget}
        style={styles.glassBar}
        testID={testID}
      >
        <View style={[styles.row, { gap: theme.space.xs }]}>{content}</View>
      </GlassSurface>
    );
  }

  return (
    <View
      testID={testID}
      style={[
        styles.row,
        { paddingVertical: theme.space.md, paddingHorizontal: theme.space.sm, gap: theme.space.xs },
      ]}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1 },
  // Full-bleed bar: keep only the bottom hairline from GlassSurface's border.
  glassBar: { borderTopWidth: 0, borderLeftWidth: 0, borderRightWidth: 0, borderBottomWidth: 1 },
});

