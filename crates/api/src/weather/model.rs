//! Weather payloads: raw OWM shapes (input) and the normalized `/v1/weather` response (output).
//!
//! Contract: `docs/API_SPEC.md` §3.4–§3.6. The section types (`Current`, `Hourly`, `Daily`, …) are
//! shared by input and output because the contract keeps OWM's snake_case shape 1:1; the
//! normalizer only fixes OWM quirks (zero sentinels, Air Pollution nesting).
//!
//! Presence rule (§3.5): every `Option` field is omitted from JSON when `None` (never `null`,
//! never a fake `0`), except `WeatherResponse::air`, which is serialized as `null`.

use serde::{Deserialize, Serialize};

// ---------- Raw OWM input ----------

/// Raw OWM One Call 3.0 response (`units=metric`). Unknown fields are ignored.
#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct OneCallRaw {
    pub lat: f64,
    pub lon: f64,
    pub timezone: String,
    pub timezone_offset: i64,
    pub current: Current,
    pub minutely: Option<Vec<Minutely>>,
    #[serde(default)]
    pub hourly: Vec<Hourly>,
    #[serde(default)]
    pub daily: Vec<Daily>,
    pub alerts: Option<Vec<Alert>>,
}

/// Raw OWM Air Pollution response; only `list[0]` is used.
#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct AirPollutionRaw {
    #[serde(default)]
    pub list: Vec<AirSampleRaw>,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct AirSampleRaw {
    pub dt: Option<i64>,
    pub main: Option<AirIndexRaw>,
    pub components: Option<AirComponentsRaw>,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct AirIndexRaw {
    pub aqi: Option<i64>,
}

/// Pollutant concentrations in µg/m³ (other OWM components are ignored).
#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct AirComponentsRaw {
    pub pm2_5: Option<f64>,
    pub pm10: Option<f64>,
    pub o3: Option<f64>,
    pub no2: Option<f64>,
}

// ---------- Normalized output ----------

/// Normalized `GET /v1/weather` body (API_SPEC §3.6). Metric units throughout.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct WeatherResponse {
    pub lat: f64,
    pub lon: f64,
    pub timezone: String,
    pub timezone_offset: i64,
    /// Unix seconds when the data was received from upstream; kept unchanged on stale replays.
    pub fetched_at: i64,
    pub stale: bool,
    pub current: Current,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub minutely: Option<Vec<Minutely>>,
    pub hourly: Vec<Hourly>,
    pub daily: Vec<Daily>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alerts: Option<Vec<Alert>>,
    /// The only nullable field: `null` means Air Pollution failed, so the app hides the AQI block.
    pub air: Option<Air>,
}

/// Flattened Air Pollution sample (`list[0].main.aqi` + `list[0].components`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Air {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dt: Option<i64>,
    /// OWM scale 1 (good) .. 5 (very poor).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub aqi: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pm2_5: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pm10: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub o3: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub no2: Option<f64>,
}

// ---------- Sections shared by input and output ----------

/// One OWM `weather[]` condition.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Condition {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub id: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub main: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
}

/// Precipitation volume of the last hour, JSON `{ "1h": mm }` (current + hourly only).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Precip1h {
    #[serde(rename = "1h", default, skip_serializing_if = "Option::is_none")]
    pub one_hour: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Current {
    pub dt: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sunrise: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sunset: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub temp: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub feels_like: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pressure: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub humidity: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dew_point: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub uvi: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub clouds: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visibility: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wind_speed: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wind_deg: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wind_gust: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rain: Option<Precip1h>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub snow: Option<Precip1h>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub weather: Option<Vec<Condition>>,
}

/// Precipitation for one minute of the next hour.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Minutely {
    pub dt: i64,
    /// mm/h
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub precipitation: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Hourly {
    pub dt: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub temp: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub feels_like: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pressure: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub humidity: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dew_point: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub uvi: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub clouds: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visibility: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wind_speed: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wind_deg: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wind_gust: Option<f64>,
    /// Probability of precipitation, fraction 0..1.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pop: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rain: Option<Precip1h>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub snow: Option<Precip1h>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub weather: Option<Vec<Condition>>,
}

/// Temperatures of the day by period (°C).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DailyTemp {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub morn: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub day: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub eve: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub night: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max: Option<f64>,
}

/// Feels-like temperatures of the day by period (°C).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DailyFeelsLike {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub morn: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub day: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub eve: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub night: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Daily {
    pub dt: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sunrise: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sunset: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub moonrise: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub moonset: Option<i64>,
    /// 0 and 1 = new moon, 0.5 = full moon.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub moon_phase: Option<f64>,
    /// OWM day summary; may not follow `lang` (app shows it only for `en`, R-27).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub temp: Option<DailyTemp>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub feels_like: Option<DailyFeelsLike>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pressure: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub humidity: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dew_point: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wind_speed: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wind_deg: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wind_gust: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub clouds: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pop: Option<f64>,
    /// Daily total in mm — a plain number here, unlike the `{ "1h": .. }` object of current/hourly.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rain: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub snow: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub uvi: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub weather: Option<Vec<Condition>>,
}

/// Government weather alert relayed by OWM.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Alert {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sender_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub event: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tags: Option<Vec<String>>,
}
