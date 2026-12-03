import type { LocaleBundle } from '../../languages';
import addLocation from './addLocation.json';
import astro from './astro.json';
import common from './common.json';
import daily from './daily.json';
import drawer from './drawer.json';
import errors from './errors.json';
import forecast from './forecast.json';
import home from './home.json';
import hourly from './hourly.json';
import locations from './locations.json';
import metrics from './metrics.json';
import notifications from './notifications.json';
import onboarding from './onboarding.json';
import paywall from './paywall.json';
import settings from './settings.json';
import units from './units.json';

// Machine-assisted draft (es, tuteo neutro): native-speaker review is required before release (Layer 14).
export const es: LocaleBundle = {
  complete: true,
  resources: {
    common,
    units,
    metrics,
    home,
    forecast,
    astro,
    hourly,
    daily,
    locations,
    addLocation,
    settings,
    drawer,
    notifications,
    onboarding,
    errors,
    paywall,
  },
};
