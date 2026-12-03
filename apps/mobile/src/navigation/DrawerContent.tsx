import Constants from 'expo-constants';
import { useRouter, type Href } from 'expo-router';
import type { DrawerContentComponentProps } from 'expo-router/drawer';
import { CloudSun, Crown, MapPin, Settings, Share2, Star, type LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import i18n from '@/i18n';
import { useBillingEntry } from '@/features/settings/PlanStatus';
import { rateApp, shareApp } from '@/lib/rateShare';
import { selectSelectedLocation, useLocationsStore } from '@/locations/store';
import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';
import { useWeatherStore, weatherKey } from '@/weather/store';
import { convertTemperature } from '@/weather/units';

export function DrawerContent({ navigation }: DrawerContentComponentProps) {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation(['drawer', 'common', 'errors'], { i18n });
  const appName = Constants.expoConfig?.name;
  const version = Constants.expoConfig?.version;
  const packageId = Constants.expoConfig?.android?.package;
  const billingEntry = useBillingEntry();

  // Close first, then navigate (design-spec S3), so the drawer is not left open under the pushed screen.
  const openRoute = (href: Href) => {
    navigation.closeDrawer();
    router.push(href);
  };

  // Rate and Share use a direct press handler to bypass the interstitial tap gate (R-43).
  const openExternal = (action: (packageName: string) => Promise<void>, label: string) => {
    if (!packageId) return;
    navigation.closeDrawer();
    void action(packageId).catch(() => Alert.alert(label, t('errors:generic.body')));
  };

  return (
    <View style={styles.root} accessibilityViewIsModal testID="drawer-content">
      <View style={[styles.header, { borderBottomColor: theme.colors.border.divider }]}>
        <View style={[styles.appIcon, { backgroundColor: theme.colors.bg.raised }]}>
          <CloudSun size={34} color={theme.colors.glyph.sun} />
        </View>
        {appName ? (
          <Text style={[theme.type.screenTitle, { color: theme.colors.text.primary }]}>{appName}</Text>
        ) : null}
        <CurrentPlaceLine />
      </View>
      <View style={styles.list}>
        <DrawerItem
          icon={MapPin}
          label={t('drawer:locations')}
          onPress={() => openRoute('/locations')}
          testID="drawer-item-locations"
        />
        <DrawerItem
          icon={Settings}
          label={t('drawer:settings')}
          onPress={() => openRoute('/settings')}
          testID="drawer-item-settings"
        />
        {billingEntry !== 'hidden' ? (
          <DrawerItem
            icon={Crown}
            label={billingEntry === 'plan' ? t('drawer:yourPlan') : t('drawer:removeAds')}
            onPress={() => openRoute(billingEntry === 'plan' ? '/settings' : '/paywall')}
            testID={billingEntry === 'plan' ? 'drawer-item-plan' : 'drawer-item-remove-ads'}
          />
        ) : null}
        {packageId ? (
          <>
            <View style={[styles.divider, { backgroundColor: theme.colors.border.divider }]} />
            <DrawerItem
              icon={Star}
              emphasis="rating"
              label={t('drawer:rateApp')}
              onPress={() => openExternal(rateApp, t('drawer:rateApp'))}
              testID="drawer-item-rate"
            />
            <DrawerItem
              icon={Share2}
              label={t('drawer:share')}
              onPress={() => openExternal(shareApp, t('drawer:share'))}
              testID="drawer-item-share"
            />
          </>
        ) : null}
      </View>
      {version ? (
        <Text style={[theme.type.caption, styles.footer, { color: theme.colors.text.tertiary }]}>
          {t('common:version', { version })}
        </Text>
      ) : null}
    </View>
  );
}

// "{location being viewed} · {temperature} {description}" (design-spec S3); parts without data are
// left out, and the line is hidden when there is no location at all (S11).
function CurrentPlaceLine() {
  const theme = useTheme();
  const { t } = useTranslation(['drawer', 'common'], { i18n });
  const location = useLocationsStore(selectSelectedLocation);
  const current = useWeatherStore((state) =>
    location ? state.entries[weatherKey(location)]?.cached?.data.current : undefined,
  );
  const temperatureUnit = useSettingsStore((state) => state.units.temperature);
  if (location === null) return null;

  const name = location.name ?? t('locations:currentLocation');
  const temperature =
    current?.temp === undefined
      ? undefined
      : t('units:degrees', { value: convertTemperature(current.temp, temperatureUnit) });
  const weather = [temperature, current?.weather?.[0]?.description].filter((part) => part !== undefined).join(' ');
  return (
    <Text testID="drawer-current-place" style={[theme.type.label, { color: theme.colors.text.secondary }]}>
      {weather ? `${name} · ${weather}` : name}
    </Text>
  );
}

type DrawerItemProps = {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  emphasis?: 'rating';
  testID: string;
};

// design-spec §4.29: min 56, padding 12, gap 18, radius 16, icon 22 + bodyL; pressed → bg.raised.
function DrawerItem({ icon: Icon, label, onPress, emphasis, testID }: DrawerItemProps) {
  const theme = useTheme();
  const iconColor = emphasis === 'rating' ? theme.colors.glyph.sun : theme.colors.accent.sky;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [
        styles.item,
        { borderRadius: theme.radius.tile, backgroundColor: pressed ? theme.colors.bg.raised : 'transparent' },
      ]}
    >
      <Icon size={22} color={iconColor} fill={emphasis === 'rating' ? iconColor : 'none'} />
      <Text style={[theme.type.bodyL, { color: theme.colors.text.primary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingTop: 48, paddingHorizontal: 24, paddingBottom: 24, gap: 14, borderBottomWidth: 1 },
  appIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  list: { flex: 1, padding: 12 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 8, marginHorizontal: 12 },
  item: { minHeight: 56, paddingHorizontal: 12, gap: 18, flexDirection: 'row', alignItems: 'center' },
  footer: { paddingVertical: 20, paddingHorizontal: 24 },
});
