// Onboarding S1 → S1b → S1c (R-20): language, location permission, temperature unit. Router-free:
// the route (app/onboarding.tsx) supplies navigation, so tests drive the screen with plain callbacks.
// No interstitial or paywall here; the single BannerSlot is the root one in app/_layout.tsx (R-41).
import { MapPin } from 'lucide-react-native';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { getDeviceLanguage } from '@/i18n';
import { LANGUAGE_NAMES } from '@/i18n/languages';
import { refreshGpsLocation } from '@/locations/gps';
import { selectNeedsLocation, useLocationsStore } from '@/locations/store';
import { SUPPORTED_LANGS, UNIT_OPTIONS, type LanguageSetting, type TemperatureUnit } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { PillButton } from '@/ui/PillButton';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { StateView } from '@/ui/StateView';

import { ProgressSteps } from './ProgressSteps';

// The mockup's 56 dp top padding includes its 24 dp status bar; the real inset replaces that part.
const TOP_PADDING_BELOW_STATUS_BAR = 32;
const CTA_BOTTOM_GAP = 24;
const RADIO_SIZE = 20;
const LINK_HIT_SLOP = { left: 12, right: 12 };

type Step = 1 | 2 | 3;

type OnboardingScreenProps = {
  // Opens city selection (S5); S5 returns here with router.back() after a city is added.
  onChooseCity: () => void;
  // Called after onboarding is marked done; the route then goes to Home.
  onFinish: () => void;
  // ISO region of the device locale: `US` pre-selects °F.
  deviceRegion?: string | null;
  topInset?: number;
  // False while another screen (S5) is on top: that screen's Android Back must not step onboarding back.
  isFocused?: boolean;
};

export function OnboardingScreen({
  onChooseCity,
  onFinish,
  deviceRegion,
  topInset = 0,
  isFocused = true,
}: OnboardingScreenProps) {
  const theme = useTheme();
  const [step, setStep] = useState<Step>(1);
  const [awaitingCity, setAwaitingCity] = useState(false);
  const hasLocation = useLocationsStore((state) => !selectNeedsLocation(state));
  // Coming back from S5 with a city moves on to units. This relies on S5 leaving with router.back(), so this
  // screen stays mounted with its step; the step is derived from the store, so no effect is needed.
  const currentStep: Step = step === 2 && awaitingCity && hasLocation ? 3 : step;

  // Clearing awaitingCity matters when step 3 was derived from a city added on S5.
  const goToPreviousStep = useCallback(() => {
    setAwaitingCity(false);
    setStep(currentStep === 3 ? 2 : 1);
  }, [currentStep]);
  useBackToPreviousStep(isFocused && currentStep > 1, goToPreviousStep);

  const chooseCity = () => {
    setAwaitingCity(true);
    onChooseCity();
  };

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: theme.colors.bg.app,
          paddingTop: topInset + TOP_PADDING_BELOW_STATUS_BAR,
          paddingHorizontal: theme.layout.screenMargin,
          gap: 18,
        },
      ]}
    >
      <ProgressSteps step={currentStep} />
      {currentStep === 1 ? <LanguageStep onContinue={() => setStep(2)} /> : null}
      {currentStep === 2 ? <LocationStep onLocated={() => setStep(3)} onChooseCity={chooseCity} /> : null}
      {currentStep === 3 ? <UnitsStep deviceRegion={deviceRegion} onFinish={onFinish} /> : null}
    </View>
  );
}

// Android Back on steps 2-3 returns to the previous step instead of leaving the app; on step 1 the
// default behaviour stays.
function useBackToPreviousStep(enabled: boolean, goToPreviousStep: () => void) {
  useEffect(() => {
    if (!enabled) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goToPreviousStep();
      return true;
    });
    return () => subscription.remove();
  }, [enabled, goToPreviousStep]);
}

function StepHeading({ title, subtitle, titleStyle }: { title: string; subtitle: string; titleStyle?: TextStyle }) {
  const { colors, type } = useTheme();
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={[type.headline, { color: colors.text.primary }, titleStyle]}>
        {title}
      </Text>
      <Text style={[type.bodyS, { color: colors.text.secondary }]}>{subtitle}</Text>
    </View>
  );
}

// Scrollable body with the CTA pinned below it, CTA_BOTTOM_GAP above the root BannerSlot.
function StepLayout({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <View style={styles.stepLayout}>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {children}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

// S1: "Auto (<language the resolver picks>)" first and pre-selected, then the 9 endonyms (R-20).
// Only the setting is saved; the root useAppLanguage applies it, so this screen re-renders in place (#26).
function LanguageStep({ onContinue }: { onContinue: () => void }) {
  const { t, i18n } = useTranslation('onboarding');
  const isHindi = i18n.resolvedLanguage === 'hi';
  const language = useSettingsStore((state) => state.language);
  const setLanguage = useSettingsStore((state) => state.setLanguage);
  const options: { value: LanguageSetting; label: string }[] = [
    { value: 'auto', label: t('language.auto', { name: LANGUAGE_NAMES[getDeviceLanguage()] }) },
    ...SUPPORTED_LANGS.map((lang) => ({ value: lang, label: LANGUAGE_NAMES[lang] })),
  ];

  return (
    <StepLayout
      footer={(
        <PillButton
          label={t('continue')}
          labelStyle={isHindi ? styles.hindiCtaLabel : undefined}
          onPress={onContinue}
          noInterstitial
          testID="onboarding-continue"
        />
      )}
    >
      <StepHeading
        title={t('language.title')}
        subtitle={t('language.subtitle')}
        titleStyle={isHindi ? styles.hindiHeading : undefined}
      />
      <Card padding="list">
        <View accessibilityRole="radiogroup" accessibilityLabel={t('language.title')}>
          {options.map((option, index) => (
            <LanguageRow
              key={option.value}
              label={option.label}
              checked={option.value === language}
              divided={index > 0}
              onPress={() => setLanguage(option.value)}
              testID={`onboarding-language-${option.value}`}
            />
          ))}
        </View>
      </Card>
    </StepLayout>
  );
}

type LanguageRowProps = { label: string; checked: boolean; divided: boolean; onPress: () => void; testID: string };

// The whole 48 dp row takes the tap; the 20 dp radio on the right is only a marker (design-spec §5).
function LanguageRow({ label, checked, divided, onPress, testID }: LanguageRowProps) {
  const { colors, type, layout } = useTheme();
  return (
    <Pressable
      style={[
        styles.languageRow,
        { minHeight: layout.rowMinHeight.radio },
        divided && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.divider },
      ]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      testID={testID}
    >
      <Text
        style={[
          type.bodyL,
          styles.languageLabel,
          { color: colors.text.primary },
          checked && { fontWeight: '500', fontFamily: type.label.fontFamily },
        ]}
      >
        {label}
      </Text>
      <View
        style={[styles.radio, { borderColor: checked ? colors.accent.sky : colors.border.decor }]}
        importantForAccessibility="no"
      >
        {checked ? <View style={[styles.radioDot, { backgroundColor: colors.accent.sky }]} /> : null}
      </View>
    </Pressable>
  );
}

type LocationStepProps = { onLocated: () => void; onChooseCity: () => void };

// S1b: a foreground-only GPS request. Anything short of a fix (refused, services off, no fix in time)
// falls back to choosing a city, so the user is never stuck on this step.
function LocationStep({ onLocated, onChooseCity }: LocationStepProps) {
  const { t } = useTranslation('onboarding');
  const [locating, setLocating] = useState(false);

  const allowLocation = async () => {
    setLocating(true);
    const result = await refreshGpsLocation({ askPermission: true });
    setLocating(false);
    if (result.status === 'ok') onLocated();
    else onChooseCity();
  };

  return (
    <StepLayout>
      <StateView icon={MapPin} title={t('location.title')} description={t('location.subtitle')}>
        <LocationCard locating={locating} onAllow={allowLocation} onChooseCity={onChooseCity} />
      </StateView>
    </StepLayout>
  );
}

type LocationCardProps = { locating: boolean; onAllow: () => void; onChooseCity: () => void };

function LocationCard({ locating, onAllow, onChooseCity }: LocationCardProps) {
  const { t } = useTranslation('onboarding');
  const { colors, type, radius, minTouch } = useTheme();
  return (
    <Card style={styles.locationCard}>
      <Text style={[type.titleS, styles.bold, { color: colors.text.primary, fontFamily: type.sectionTitle.fontFamily }]}>
        {t('location.cardTitle')}
      </Text>
      <Text style={[type.caption, { color: colors.text.secondary }]}>{t('location.cardBody')}</Text>
      <PillButton
        label={t('location.allow')}
        onPress={onAllow}
        size="card"
        loading={locating}
        noInterstitial
        testID="onboarding-allow-location"
      />
      <Pressable
        style={[styles.link, { minHeight: minTouch }]}
        hitSlop={LINK_HIT_SLOP}
        onPress={onChooseCity}
        disabled={locating}
        accessibilityRole="button"
        testID="onboarding-choose-city"
      >
        <Text style={[type.bodyS, { color: colors.accent.sky }]}>{t('location.chooseManually')}</Text>
      </Pressable>
      <Text style={[type.micro, styles.tag, { color: colors.accent.sky, backgroundColor: colors.bg.raised, borderRadius: radius.pill }]}>
        {t('location.foregroundOnlyTag')}
      </Text>
    </Card>
  );
}

type UnitsStepProps = { deviceRegion?: string | null; onFinish: () => void };

// S1c: °F pre-selected on US devices, °C elsewhere. The choice is written on "Get started" even when
// untouched, because the stored default is °C. Other units keep their R-23 defaults (Settings).
function UnitsStep({ deviceRegion, onFinish }: UnitsStepProps) {
  const { t } = useTranslation('onboarding');
  const { colors, type } = useTheme();
  const setUnit = useSettingsStore((state) => state.setUnit);
  const setOnboardingDone = useSettingsStore((state) => state.setOnboardingDone);
  const [temperature, setTemperature] = useState<TemperatureUnit>(deviceRegion?.toUpperCase() === 'US' ? 'F' : 'C');
  const options = UNIT_OPTIONS.temperature.map((value) => ({ value, label: t(`units:temperature.${value}`) }));

  const start = () => {
    setUnit('temperature', temperature);
    setOnboardingDone(true);
    onFinish();
  };

  return (
    <StepLayout footer={<PillButton label={t('units.start')} onPress={start} noInterstitial testID="onboarding-start" />}>
      <StepHeading title={t('units.title')} subtitle={t('units.subtitle')} />
      <Card style={styles.unitCard}>
        <Text style={[type.titleS, styles.bold, { color: colors.text.primary, fontFamily: type.sectionTitle.fontFamily }]}>
          {t('units.temperature')}
        </Text>
        <SegmentedControl
          options={options}
          value={temperature}
          onChange={setTemperature}
          accessibilityLabel={t('units.temperature')}
          testID="onboarding-temperature"
        />
      </Card>
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  heading: { gap: 6 },
  hindiHeading: { lineHeight: 36 },
  hindiCtaLabel: { lineHeight: 23 },
  stepLayout: { flex: 1 },
  body: { flex: 1 },
  bodyContent: { gap: 18, paddingBottom: 18 },
  footer: { paddingTop: 12, paddingBottom: CTA_BOTTOM_GAP },
  languageRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  languageLabel: { flex: 1 },
  radio: {
    width: RADIO_SIZE,
    height: RADIO_SIZE,
    borderRadius: RADIO_SIZE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  locationCard: { alignSelf: 'stretch', gap: 12 },
  bold: { fontWeight: '700' },
  link: { alignItems: 'center', justifyContent: 'center' },
  tag: { alignSelf: 'center', paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  unitCard: { gap: 16 },
});
