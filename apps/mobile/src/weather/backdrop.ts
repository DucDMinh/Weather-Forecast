// Map an OWM condition (`weather[0].id` + `weather[0].icon`) to one of the 4 weather backdrops (R-28).
// Rules and their order come from .context/design-spec.md §3.1: first matching row wins.

export type Backdrop = 'sun' | 'rain' | 'overcast' | 'night';

/** 2xx thunderstorm, 3xx drizzle, 5xx rain, 6xx snow. */
function isPrecipitation(id: number): boolean {
  const group = Math.floor(id / 100);
  return group === 2 || group === 3 || group === 5 || group === 6;
}

/** 7xx atmosphere (mist, smoke, dust…), 803 broken clouds, 804 overcast. */
function isGreySky(id: number): boolean {
  return (id >= 700 && id <= 799) || id === 803 || id === 804;
}

export function backdropFor(id: number | undefined, icon: string | undefined): Backdrop {
  // Precipitation is checked before night on purpose: rain at night shows the rain backdrop (design-spec §3.1 note).
  if (id !== undefined && isPrecipitation(id)) return 'rain';
  if (icon?.endsWith('n')) return 'night';
  if (id === 800 || id === 801 || id === 802) return 'sun';
  if (id !== undefined && isGreySky(id)) return 'overcast';
  // Unknown or missing code: night was already handled above, so daytime falls back to sun — never undefined.
  return 'sun';
}
