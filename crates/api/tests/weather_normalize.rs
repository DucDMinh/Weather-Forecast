//! R-02 / R-10: OWM fixtures -> normalized payload keeps every field R-21/R-26/R-27 use
//! (API_SPEC §3.6), with the §3.5 presence rules (optional = absent, `air` = null).

use serde_json::{Value, json};
use weather_api::config::WeatherProviderKind;
use weather_api::weather::model::{AirPollutionRaw, OneCallRaw};
use weather_api::weather::normalize::normalize;
use weather_api::weather::provider::provider_from_env;

const SUN_ALERTS: &str = include_str!("../fixtures/owm/onecall_sun_alerts.json");
const RAIN: &str = include_str!("../fixtures/owm/onecall_rain.json");
const NIGHT: &str = include_str!("../fixtures/owm/onecall_night.json");
const OVERCAST: &str = include_str!("../fixtures/owm/onecall_overcast.json");
const AIR_OK: &str = include_str!("../fixtures/owm/air_ok.json");
const FETCHED_AT: i64 = 1_795_921_320;

fn normalized(onecall: &str, air: Option<&str>) -> Value {
    let onecall: OneCallRaw = serde_json::from_str(onecall).expect("onecall fixture parses");
    let air: Option<AirPollutionRaw> =
        air.map(|json| serde_json::from_str(json).expect("air fixture parses"));
    serde_json::to_value(normalize(onecall, air, FETCHED_AT)).expect("serializes")
}

fn raw(json: &str) -> Value {
    serde_json::from_str(json).expect("fixture is JSON")
}

/// `output[path] == input[path]` for every path (JSON pointer), and the value is present.
/// Numbers compare by value: OWM's `1015` and our f64 `1015.0` are the same JSON number.
fn assert_copied(output: &Value, input: &Value, paths: &[&str]) {
    for path in paths {
        let got = output
            .pointer(path)
            .unwrap_or_else(|| panic!("missing {path}"));
        let want = input
            .pointer(path)
            .unwrap_or_else(|| panic!("fixture lacks {path}"));
        match (got.as_f64(), want.as_f64()) {
            (Some(got), Some(want)) => assert_eq!(got, want, "value of {path}"),
            _ => assert_eq!(got, want, "value of {path}"),
        }
    }
}

#[test]
fn top_level_and_current_fields_r21() {
    let input = raw(SUN_ALERTS);
    let output = normalized(SUN_ALERTS, Some(AIR_OK));
    assert_copied(
        &output,
        &input,
        &[
            "/lat",
            "/lon",
            "/timezone",
            "/timezone_offset",
            "/current/dt",
            "/current/sunrise",
            "/current/sunset",
            "/current/temp",
            "/current/feels_like",
            "/current/pressure",
            "/current/humidity",
            "/current/dew_point",
            "/current/uvi",
            "/current/clouds",
            "/current/visibility",
            "/current/wind_speed",
            "/current/wind_deg",
            "/current/wind_gust",
            "/current/weather/0/id",
            "/current/weather/0/main",
            "/current/weather/0/description",
            "/current/weather/0/icon",
            "/minutely/0/dt",
            "/minutely/0/precipitation",
            "/alerts/0/sender_name",
            "/alerts/0/event",
            "/alerts/0/start",
            "/alerts/0/end",
            "/alerts/0/description",
            "/alerts/0/tags/0",
        ],
    );
    assert_eq!(output["fetched_at"], json!(FETCHED_AT));
    assert_eq!(output["stale"], json!(false));
    assert_eq!(output["hourly"].as_array().map(Vec::len), Some(48));
    assert_eq!(output["daily"].as_array().map(Vec::len), Some(8));
}

#[test]
fn hourly_fields_r26_including_rain_and_snow() {
    let hourly_paths = [
        "/hourly/0/dt",
        "/hourly/0/temp",
        "/hourly/0/feels_like",
        "/hourly/0/pressure",
        "/hourly/0/humidity",
        "/hourly/0/dew_point",
        "/hourly/0/uvi",
        "/hourly/0/clouds",
        "/hourly/0/visibility",
        "/hourly/0/wind_speed",
        "/hourly/0/wind_deg",
        "/hourly/0/wind_gust",
        "/hourly/0/pop",
        "/hourly/0/weather/0/icon",
        "/hourly/0/weather/0/description",
    ];
    let rain_input = raw(RAIN);
    let rain = normalized(RAIN, Some(AIR_OK));
    assert_copied(&rain, &rain_input, &hourly_paths);
    assert_copied(
        &rain,
        &rain_input,
        &[
            "/current/rain/1h",
            "/hourly/0/rain/1h",
            "/minutely/0/precipitation",
        ],
    );

    // Overcast scenario: light snow from hourly[20].
    let snow = normalized(OVERCAST, None);
    assert_copied(&snow, &raw(OVERCAST), &["/hourly/20/snow/1h"]);
}

#[test]
fn daily_fields_r27_including_summary_periods_precip_moon() {
    let daily_paths = [
        "/daily/0/dt",
        "/daily/0/sunrise",
        "/daily/0/sunset",
        "/daily/0/moonrise",
        "/daily/0/moonset",
        "/daily/0/moon_phase",
        "/daily/0/summary",
        "/daily/0/temp/morn",
        "/daily/0/temp/day",
        "/daily/0/temp/eve",
        "/daily/0/temp/night",
        "/daily/0/temp/min",
        "/daily/0/temp/max",
        "/daily/0/feels_like/morn",
        "/daily/0/feels_like/day",
        "/daily/0/feels_like/eve",
        "/daily/0/feels_like/night",
        "/daily/0/pressure",
        "/daily/0/humidity",
        "/daily/0/dew_point",
        "/daily/0/wind_speed",
        "/daily/0/wind_deg",
        "/daily/0/wind_gust",
        "/daily/0/clouds",
        "/daily/0/pop",
        "/daily/0/uvi",
        "/daily/0/weather/0/icon",
    ];
    let rain_input = raw(RAIN);
    let rain = normalized(RAIN, Some(AIR_OK));
    assert_copied(&rain, &rain_input, &daily_paths);
    assert_copied(&rain, &rain_input, &["/daily/0/rain"]);
    assert!(
        rain["daily"][0]["rain"].is_number(),
        "daily rain is a number"
    );

    let snow = normalized(OVERCAST, None);
    assert_copied(&snow, &raw(OVERCAST), &["/daily/1/snow"]);
    assert!(
        snow["daily"][1]["snow"].is_number(),
        "daily snow is a number"
    );
}

#[test]
fn air_is_flattened_from_list_0() {
    let output = normalized(SUN_ALERTS, Some(AIR_OK));
    let input = raw(AIR_OK);
    assert_eq!(output["air"]["dt"], input["list"][0]["dt"]);
    assert_eq!(output["air"]["aqi"], input["list"][0]["main"]["aqi"]);
    for pollutant in ["pm2_5", "pm10", "o3", "no2"] {
        assert_eq!(
            output["air"][pollutant], input["list"][0]["components"][pollutant],
            "{pollutant}"
        );
    }
    assert!(
        output["air"].get("co").is_none(),
        "unused components dropped"
    );
}

#[test]
fn air_none_or_empty_list_serializes_as_null() {
    let failed = normalized(OVERCAST, None);
    assert_eq!(failed.get("air"), Some(&Value::Null));

    let empty = normalized(OVERCAST, Some(r#"{ "coord": {}, "list": [] }"#));
    assert_eq!(empty.get("air"), Some(&Value::Null));
}

#[test]
fn zero_moonrise_and_missing_sections_are_absent() {
    let night = normalized(NIGHT, Some(AIR_OK));
    assert_eq!(raw(NIGHT)["daily"][2]["moonrise"], json!(0));
    assert!(night["daily"][2].get("moonrise").is_none(), "0 -> absent");
    assert!(night["daily"][2].get("moonset").is_some());
    assert!(
        night.get("minutely").is_none(),
        "night fixture has no minutely"
    );
    assert!(
        night.get("alerts").is_none(),
        "no alerts -> absent, not null"
    );
}

#[test]
fn minimal_owm_payload_does_not_panic_or_invent_values() {
    let minimal = r#"{
        "lat": 1.5, "lon": 2.5, "timezone": "UTC", "timezone_offset": 0,
        "current": { "dt": 100, "sunrise": 0 },
        "hourly": [ { "dt": 100 } ],
        "daily": [ { "dt": 120, "temp": { "max": 3.0 } } ]
    }"#;
    let output = normalized(minimal, None);
    assert_eq!(
        output,
        json!({
            "lat": 1.5,
            "lon": 2.5,
            "timezone": "UTC",
            "timezone_offset": 0,
            "fetched_at": FETCHED_AT,
            "stale": false,
            "current": { "dt": 100 },
            "hourly": [ { "dt": 100 } ],
            "daily": [ { "dt": 120, "temp": { "max": 3.0 } } ],
            "air": null
        })
    );

    let no_arrays = r#"{ "lat": 0, "lon": 0, "timezone": "UTC", "timezone_offset": 0, "current": { "dt": 1 } }"#;
    let output = normalized(no_arrays, None);
    assert_eq!(output["hourly"], json!([]));
    assert_eq!(output["daily"], json!([]));
}

#[tokio::test]
async fn fixture_provider_serves_live_looking_payload() {
    let provider = provider_from_env(WeatherProviderKind::Fixture, None).expect("fixture provider");
    let payload = provider
        .fetch(21.0285, 105.8542, "vi")
        .await
        .expect("fixture never fails");
    let now = weather_api::weather::provider::unix_now();
    assert!((payload.current.dt - now).abs() <= 3600, "current.dt ~ now");
    assert!((payload.fetched_at - now).abs() <= 60);
    assert_eq!((payload.lat, payload.lon), (21.03, 105.85));
    assert!(!payload.hourly.is_empty() && !payload.daily.is_empty());
}
