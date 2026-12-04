// Bundled backdrop photos (design-spec §3.0). Metro requires static require calls, so each variant maps
// to one first-party asset under assets/backdrops/; the gradient in WeatherBackdrop stays the fallback.

import type { ImageSourcePropType } from 'react-native';

import type { Backdrop } from './backdrop';

export const BACKDROP_IMAGES: Record<Backdrop, ImageSourcePropType> = {
  sun: require('../../assets/backdrops/sun.jpg'),
  rain: require('../../assets/backdrops/rain.jpg'),
  overcast: require('../../assets/backdrops/overcast.jpg'),
  night: require('../../assets/backdrops/night.jpg'),
};
