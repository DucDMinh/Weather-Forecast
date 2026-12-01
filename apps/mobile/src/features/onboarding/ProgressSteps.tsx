import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

const BAR_WIDTH = 28;
const BAR_HEIGHT = 4;
const BAR_GAP = 6;

type ProgressStepsProps = {
  step: number;
  total?: number;
};

// Onboarding progress (design-spec §4.25): the current and past steps are lit, the rest stay raised.
export function ProgressSteps({ step, total = 3 }: ProgressStepsProps) {
  const { colors, type, radius } = useTheme();
  const { t, i18n } = useTranslation('onboarding');
  const label = t('progress', { step });

  return (
    <View style={styles.root} accessible accessibilityLabel={label} testID="onboarding-progress">
      <View style={styles.bars} importantForAccessibility="no-hide-descendants">
        {Array.from({ length: total }, (_unused, index) => (
          <View
            key={index}
            testID={`onboarding-progress-bar-${index + 1}`}
            style={[
              styles.bar,
              { borderRadius: radius.bar, backgroundColor: index < step ? colors.accent.sky : colors.bg.raised },
            ]}
          />
        ))}
      </View>
      <Text style={[type.caption, { color: colors.text.secondary }, i18n.resolvedLanguage === 'hi' && styles.hindiLabel]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  bars: { flexDirection: 'row', gap: BAR_GAP },
  bar: { width: BAR_WIDTH, height: BAR_HEIGHT },
  hindiLabel: { lineHeight: 17 },
});
