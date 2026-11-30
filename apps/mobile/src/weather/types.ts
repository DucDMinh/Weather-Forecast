// Normalised `GET /v1/weather` payload — mirrors docs/API_SPEC.md §3.5–§3.6 field-for-field (snake_case as OWM).
// Optional fields are ABSENT when there is no data (never null / 0 / "--"); `air` is the only field that may be null.
// Units are metric (§3.4); the app converts at render time according to Settings.

/** One entry of OWM `weather[]`; the app only reads `[0]`. */
export type Condition = {
  /** OWM condition code (e.g. 800, 501) — drives the backdrop variant (R-28). */
  id?: number;
  main?: string;
  /** Localised by `lang`. */
  description?: string;
  /** OWM icon code (e.g. `01d`, `10n`); suffix `d`/`n` = day/night. */
  icon?: string;
};

/** Hourly precipitation volume in mm — object shape used by `current` and `hourly`. */
export type PrecipitationLastHour = {
  '1h'?: number;
};

export type Current = {
  /** Unix seconds (UTC) of the observation. */
  dt: number;
  sunrise?: number;
  sunset?: number;
  temp?: number;
  feels_like?: number;
  dew_point?: number;
  pressure?: number;
  humidity?: number;
  clouds?: number;
  uvi?: number;
  visibility?: number;
  wind_speed?: number;
  wind_gust?: number;
  wind_deg?: number;
  rain?: PrecipitationLastHour;
  snow?: PrecipitationLastHour;
  weather?: Condition[];
};

// §3.5 only guarantees `current.dt`; unlike Hourly/Daily, the Minutely table does not mark `dt` as always present.
export type Minutely = {
  dt?: number;
  /** mm/h */
  precipitation?: number;
};

export type Hourly = {
  dt: number;
  temp?: number;
  feels_like?: number;
  dew_point?: number;
  pressure?: number;
  humidity?: number;
  clouds?: number;
  uvi?: number;
  visibility?: number;
  wind_speed?: number;
  wind_gust?: number;
  wind_deg?: number;
  /** Probability of precipitation, fraction 0–1 (not %). */
  pop?: number;
  rain?: PrecipitationLastHour;
  snow?: PrecipitationLastHour;
  weather?: Condition[];
};

export type DailyTemp = {
  morn?: number;
  day?: number;
  eve?: number;
  night?: number;
  min?: number;
  max?: number;
};

export type DailyFeelsLike = {
  morn?: number;
  day?: number;
  eve?: number;
  night?: number;
};

export type Daily = {
  /** Unix seconds, 12:00 local time of that day. */
  dt: number;
  sunrise?: number;
  sunset?: number;
  moonrise?: number;
  moonset?: number;
  /** 0–1: 0/1 new moon, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
  moon_phase?: number;
  /** May not be translated by `lang` — shown only when app language is `en` (R-27). */
  summary?: string;
  temp?: DailyTemp;
  feels_like?: DailyFeelsLike;
  pressure?: number;
  humidity?: number;
  clouds?: number;
  dew_point?: number;
  wind_speed?: number;
  wind_gust?: number;
  wind_deg?: number;
  pop?: number;
  /** Daily total in mm — a plain number, unlike `current`/`hourly`. */
  rain?: number;
  snow?: number;
  /** Max UV of the day. */
  uvi?: number;
  weather?: Condition[];
};

/** Every field optional; the app skips alerts without `event`. */
export type Alert = {
  sender_name?: string;
  event?: string;
  start?: number;
  end?: number;
  description?: string;
  tags?: string[];
};

/** Flattened OWM Air Pollution `list[0]`. */
export type Air = {
  dt?: number;
  /** 1 (good) … 5 (very poor). */
  aqi?: number;
  pm2_5?: number;
  pm10?: number;
  o3?: number;
  no2?: number;
};

export type WeatherResponse = {
  /** Rounded to 2 decimals (cache key). */
  lat: number;
  lon: number;
  /** IANA timezone of the location, e.g. `Asia/Ho_Chi_Minh`. */
  timezone: string;
  /** Offset from UTC in seconds. */
  timezone_offset: number;
  /** Unix seconds when the backend received the data; kept as-is for stale payloads ("Updated at"). */
  fetched_at: number;
  /** true = old payload served because OWM failed / quota exhausted (R-03). */
  stale: boolean;
  current: Current;
  /** Absent and `[]` mean the same thing: no minute precipitation data. */
  minutely?: Minutely[];
  /** ≤ 48 entries, may be fewer. */
  hourly: Hourly[];
  /** ≤ 8 entries, `daily[0]` = today in the location's timezone. */
  daily: Daily[];
  /** Absent and `[]` mean the same thing: no alerts. */
  alerts?: Alert[];
  /** null = Air Pollution failed → hide the whole AQI block. */
  air: Air | null;
};
