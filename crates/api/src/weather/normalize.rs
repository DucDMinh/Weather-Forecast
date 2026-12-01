//! OWM One Call 3.0 + Air Pollution -> normalized `/v1/weather` payload (API_SPEC §3.5–§3.6).

use crate::weather::model::{Air, AirPollutionRaw, OneCallRaw, Precip1h, WeatherResponse};

/// Builds the normalized payload. Pure: no I/O, no clock.
///
/// - `air: None` (Air Pollution failed) or an empty Air Pollution list -> `air: null`.
/// - OWM reports "no sunrise/sunset/moonrise/moonset that day" as `0`; those become absent.
/// - `fetched_at` is when the data was received upstream; `stale` is always `false` here
///   (the cache layer flips it when replaying an old copy).
pub fn normalize(
    onecall: OneCallRaw,
    air: Option<AirPollutionRaw>,
    fetched_at: i64,
) -> WeatherResponse {
    let mut current = onecall.current;
    current.sunrise = drop_zero(current.sunrise);
    current.sunset = drop_zero(current.sunset);
    current.rain = drop_empty_precip(current.rain);
    current.snow = drop_empty_precip(current.snow);

    let mut hourly = onecall.hourly;
    for hour in &mut hourly {
        hour.rain = drop_empty_precip(hour.rain.take());
        hour.snow = drop_empty_precip(hour.snow.take());
    }

    let mut daily = onecall.daily;
    for day in &mut daily {
        day.sunrise = drop_zero(day.sunrise);
        day.sunset = drop_zero(day.sunset);
        day.moonrise = drop_zero(day.moonrise);
        day.moonset = drop_zero(day.moonset);
    }

    WeatherResponse {
        lat: onecall.lat,
        lon: onecall.lon,
        timezone: onecall.timezone,
        timezone_offset: onecall.timezone_offset,
        fetched_at,
        stale: false,
        current,
        minutely: onecall.minutely,
        hourly,
        daily,
        alerts: onecall.alerts,
        air: air.and_then(flatten_air),
    }
}

fn drop_zero(timestamp: Option<i64>) -> Option<i64> {
    timestamp.filter(|&t| t != 0)
}

/// OWM sends `rain: {}` when there is no `1h` value; that is absent, not an empty object.
fn drop_empty_precip(precip: Option<Precip1h>) -> Option<Precip1h> {
    precip.filter(|p| p.one_hour.is_some())
}

/// Air Pollution reported success but with no sample -> `None` (API_SPEC §3.6, `air: null`).
fn flatten_air(raw: AirPollutionRaw) -> Option<Air> {
    let sample = raw.list.into_iter().next()?;
    let components = sample.components;
    Some(Air {
        dt: sample.dt,
        aqi: sample.main.and_then(|main| main.aqi),
        pm2_5: components.as_ref().and_then(|c| c.pm2_5),
        pm10: components.as_ref().and_then(|c| c.pm10),
        o3: components.as_ref().and_then(|c| c.o3),
        no2: components.as_ref().and_then(|c| c.no2),
    })
}
