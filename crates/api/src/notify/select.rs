//! Chọn thiết bị nhận thông báo và nội dung thô (hàm thuần: không DB, không mạng, không đồng hồ ngầm).
//!
//! Caller truyền `now`. Ngưỡng theo Decision 62 (OQ#7 chốt theo giả định, chờ kiểm thực tế).
//! Layer 13 render + gửi FCM; module này chỉ trả quyết định và cập nhật trạng thái `last_*`.

use std::collections::{BTreeMap, HashMap, HashSet};

use jiff::{Timestamp, civil::Date, civil::Time, tz::TimeZone};

use crate::weather::model::{Alert, Current, Daily, Hourly, Minutely, WeatherResponse};

pub const KIND_SUMMARY: &str = "summary";
pub const KIND_RAIN: &str = "rain";
pub const KIND_SEVERE: &str = "severe";

/// Tổng lượng mưa (mm) trong 60 phút tới tối thiểu để cảnh báo (so sau khi quy đổi mm/h → mm).
pub const RAIN_MM_THRESHOLD: f64 = 0.5;
/// Quy đổi cường độ mm/h của một mốc phút sang lượng mưa mm của mốc đó.
const MINUTES_PER_HOUR: f64 = 60.0;
/// Cửa sổ minutely: các mốc trong [now, now + 60 phút).
pub const RAIN_WINDOW_MINUTELY_SECS: i64 = 60 * 60;
/// Xác suất mưa (pop, 0..1) tối thiểu khi không có minutely.
pub const RAIN_POP_THRESHOLD: f64 = 0.6;
/// Cửa sổ hourly: các mốc trong [now, now + 2 giờ).
pub const RAIN_WINDOW_HOURLY_SECS: i64 = 2 * 60 * 60;
/// Tối đa 1 cảnh báo mưa / thiết bị / cửa sổ này.
pub const RAIN_COOLDOWN_SECS: i64 = 3 * 60 * 60;
/// Condition chính của OWM được coi là đang mưa.
const RAINING_CONDITION_MAINS: [&str; 3] = ["Rain", "Drizzle", "Thunderstorm"];

/// Một đăng ký thiết bị kèm trạng thái đã gửi lần trước (đọc từ DB bởi caller).
#[derive(Debug, Clone, PartialEq)]
pub struct PushRegistration {
    pub install_id: String,
    pub token: String,
    pub latitude: f64,
    pub longitude: f64,
    /// Tên IANA, vd `Asia/Ho_Chi_Minh`. Không hợp lệ → thiết bị bị bỏ qua.
    pub time_zone: String,
    /// Ngôn ngữ app đã đăng ký; cron lấy weather theo đúng ngôn ngữ này để trùng cache key.
    pub lang: String,
    /// Tập con của `summary`, `rain`, `severe`.
    pub kinds: Vec<String>,
    /// `HH:mm` theo giờ địa phương của thiết bị.
    pub summary_time: String,
    pub last_summary_date: Option<Date>,
    /// Unix seconds của lần gửi cảnh báo mưa gần nhất.
    pub last_rain_alert_at: Option<i64>,
    /// Khoá của các alert đã gửi (xem `alert_key`).
    pub sent_alert_keys: HashSet<String>,
}

/// Toạ độ làm tròn 2 chữ số thập phân, lưu dạng số nguyên phần trăm độ để so khớp chính xác (R-03).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct CoordKey {
    lat_centi: i32,
    lon_centi: i32,
}

/// Lý do: thiết bị cùng vùng 1 km dùng chung một bản dự báo, không gọi OWM lặp lại.
pub fn coord_key(latitude: f64, longitude: f64) -> CoordKey {
    CoordKey {
        lat_centi: (latitude * 100.0).round() as i32,
        lon_centi: (longitude * 100.0).round() as i32,
    }
}

pub fn group_by_coord(
    registrations: &[PushRegistration],
) -> BTreeMap<CoordKey, Vec<&PushRegistration>> {
    let mut groups: BTreeMap<CoordKey, Vec<&PushRegistration>> = BTreeMap::new();
    for registration in registrations {
        let key = coord_key(registration.latitude, registration.longitude);
        groups.entry(key).or_default().push(registration);
    }
    groups
}

/// Lượng/xác suất mưa làm căn cứ cảnh báo.
#[derive(Debug, Clone, PartialEq)]
pub enum RainBasis {
    /// Tổng lượng mưa (mm) trong 60 phút tới, đã quy đổi từ cường độ mm/h: Σ(mm/h) / 60.
    Minutely { total_mm: f64 },
    /// Pop cao nhất (0..1) trong cửa sổ hourly.
    Hourly { max_pop: f64 },
}

/// Nội dung thô để layer 13 render (không dịch, không format ở đây).
#[derive(Debug, Clone, PartialEq)]
pub enum NotificationContent {
    Summary {
        high_c: f64,
        low_c: f64,
        rain_chance_pct: Option<u8>,
        condition_main: Option<String>,
    },
    Rain {
        basis: RainBasis,
    },
    Severe {
        event: String,
        sender_name: Option<String>,
        alert_key: String,
    },
}

#[derive(Debug, Clone, PartialEq)]
pub struct NotificationDecision {
    pub install_id: String,
    pub token: String,
    pub content: NotificationContent,
}

/// Cập nhật trạng thái sau khi chọn: `None` hoặc danh sách rỗng = giữ nguyên.
#[derive(Debug, Clone, PartialEq)]
pub struct DeviceStateUpdate {
    pub install_id: String,
    pub last_summary_date: Option<Date>,
    pub last_rain_alert_at: Option<i64>,
    pub new_alert_keys: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Default)]
pub struct SelectionOutcome {
    pub decisions: Vec<NotificationDecision>,
    pub updates: Vec<DeviceStateUpdate>,
}

/// Chọn thông báo cho mọi thiết bị có dữ liệu thời tiết theo toạ độ làm tròn.
pub fn select_notifications(
    registrations: &[PushRegistration],
    weather_by_coord: &HashMap<CoordKey, WeatherResponse>,
    now: Timestamp,
) -> SelectionOutcome {
    let mut outcome = SelectionOutcome::default();
    for (coord, devices) in group_by_coord(registrations) {
        let Some(weather) = weather_by_coord.get(&coord) else {
            continue;
        };
        for device in devices {
            select_for_device(device, weather, now, &mut outcome);
        }
    }
    outcome
}

fn select_for_device(
    device: &PushRegistration,
    weather: &WeatherResponse,
    now: Timestamp,
    outcome: &mut SelectionOutcome,
) {
    // Tên múi giờ không hợp lệ: bỏ qua thiết bị, không panic, không cập nhật trạng thái.
    let Ok(zone) = TimeZone::get(&device.time_zone) else {
        return;
    };
    let mut update = DeviceStateUpdate::new(&device.install_id);
    if let Some((today, content)) = summary_for_today(device, weather, &zone, now) {
        outcome.push(device, content);
        update.last_summary_date = Some(today);
    }
    if let Some(basis) = rain_for_now(device, weather, now) {
        outcome.push(device, NotificationContent::Rain { basis });
        update.last_rain_alert_at = Some(now.as_second());
    }
    for content in severe_for_device(device, weather, &mut update) {
        outcome.push(device, content);
    }
    if update.has_changes() {
        outcome.updates.push(update);
    }
}

fn summary_for_today(
    device: &PushRegistration,
    weather: &WeatherResponse,
    zone: &TimeZone,
    now: Timestamp,
) -> Option<(Date, NotificationContent)> {
    let today = summary_due_today(device, now)?;
    let daily = daily_for_date(weather, today, zone)?;
    Some((today, summary_content(daily)?))
}

/// Local date on which `device`'s daily summary is due at `now`, or `None` if it is not due. Due
/// means: summary enabled, zone and `summary_time` valid, not sent yet that local day, and inside
/// the window. The cron calls this too, so a minute pass fetches weather only for devices that will
/// get a summary.
pub fn summary_due_today(device: &PushRegistration, now: Timestamp) -> Option<Date> {
    if !kind_enabled(device, KIND_SUMMARY) {
        return None;
    }
    let zone = TimeZone::get(&device.time_zone).ok()?;
    let local = now.to_zoned_datetime(zone);
    let today = local.date();
    if device.last_summary_date == Some(today) {
        return None;
    }
    within_summary_window(local.time(), parse_summary_time(&device.summary_time)?).then_some(today)
}

/// Cửa sổ (phút) sau `summary_time` vẫn được gửi tóm tắt (L13-c). Cron chạy mỗi phút nên 30 phút
/// dư độ trễ; thiết bị đăng ký muộn trong ngày thì bỏ qua tóm tắt hôm nay, không gửi lúc 23:00.
pub const SUMMARY_WINDOW_MINUTES: i64 = 30;

/// True khi giờ địa phương `now` nằm trong `[summary_at, summary_at + SUMMARY_WINDOW_MINUTES)`.
fn within_summary_window(now: Time, summary_at: Time) -> bool {
    let elapsed_minutes = minute_of_day(now) - minute_of_day(summary_at);
    (0..SUMMARY_WINDOW_MINUTES).contains(&elapsed_minutes)
}

fn minute_of_day(clock: Time) -> i64 {
    i64::from(clock.hour()) * 60 + i64::from(clock.minute())
}

/// Parse `HH:mm`; sai định dạng → None (thiết bị không nhận tóm tắt, không panic).
fn parse_summary_time(raw: &str) -> Option<Time> {
    let (hour, minute) = raw.split_once(':')?;
    Time::new(hour.parse().ok()?, minute.parse().ok()?, 0, 0).ok()
}

fn daily_for_date<'a>(
    weather: &'a WeatherResponse,
    date: Date,
    zone: &TimeZone,
) -> Option<&'a Daily> {
    weather.daily.iter().find(|day| {
        Timestamp::from_second(day.dt)
            .is_ok_and(|at| at.to_zoned_datetime(zone.clone()).date() == date)
    })
}

fn summary_content(daily: &Daily) -> Option<NotificationContent> {
    let temp = daily.temp.as_ref()?;
    Some(NotificationContent::Summary {
        high_c: temp.max?,
        low_c: temp.min?,
        rain_chance_pct: daily.pop.map(to_percent),
        condition_main: daily
            .weather
            .iter()
            .flatten()
            .next()
            .and_then(|c| c.main.clone()),
    })
}

fn to_percent(probability: f64) -> u8 {
    (probability * 100.0).round().clamp(0.0, 100.0) as u8
}

fn rain_for_now(
    device: &PushRegistration,
    weather: &WeatherResponse,
    now: Timestamp,
) -> Option<RainBasis> {
    if !kind_enabled(device, KIND_RAIN)
        || in_rain_cooldown(device, now)
        || currently_raining(&weather.current)
    {
        return None;
    }
    rain_basis(weather, now)
}

fn in_rain_cooldown(device: &PushRegistration, now: Timestamp) -> bool {
    device
        .last_rain_alert_at
        .is_some_and(|last| now.as_second() - last < RAIN_COOLDOWN_SECS)
}

fn currently_raining(current: &Current) -> bool {
    let has_rain_volume = current
        .rain
        .as_ref()
        .and_then(|rain| rain.one_hour)
        .is_some_and(|mm| mm > 0.0);
    let has_rain_condition = current.weather.iter().flatten().any(|condition| {
        condition
            .main
            .as_deref()
            .is_some_and(|main| RAINING_CONDITION_MAINS.contains(&main))
    });
    has_rain_volume || has_rain_condition
}

/// Dùng minutely nếu có (kể cả khi dưới ngưỡng — không rơi về hourly); không có thì hourly.
fn rain_basis(weather: &WeatherResponse, now: Timestamp) -> Option<RainBasis> {
    match weather
        .minutely
        .as_deref()
        .filter(|minutely| !minutely.is_empty())
    {
        Some(minutely) => minutely_rain_basis(minutely, now),
        None => hourly_rain_basis(&weather.hourly, now),
    }
}

/// OWM `minutely.precipitation` là cường độ (mm/h) của từng phút; mỗi mốc đại diện 1 phút,
/// nên lượng mưa thực của mốc = rate / 60 (mm). Cộng các mốc rồi so với ngưỡng mm.
fn minutely_rain_basis(minutely: &[Minutely], now: Timestamp) -> Option<RainBasis> {
    let total_rate_sum: f64 = minutely
        .iter()
        .filter(|point| is_within_window(point.dt, now, RAIN_WINDOW_MINUTELY_SECS))
        .filter_map(|point| point.precipitation)
        .sum();
    let total_mm = total_rate_sum / MINUTES_PER_HOUR;
    (total_mm >= RAIN_MM_THRESHOLD).then_some(RainBasis::Minutely { total_mm })
}

// Giả định (Decision 62, chưa kiểm thực tế): cửa sổ [now, now+2h) có thể bỏ mốc của giờ hiện tại.
// Giữ nguyên hành vi này; đổi cửa sổ phải có quyết định mới.
fn hourly_rain_basis(hourly: &[Hourly], now: Timestamp) -> Option<RainBasis> {
    let max_pop = hourly
        .iter()
        .filter(|point| is_within_window(point.dt, now, RAIN_WINDOW_HOURLY_SECS))
        .filter_map(|point| point.pop)
        .max_by(f64::total_cmp)?;
    (max_pop >= RAIN_POP_THRESHOLD).then_some(RainBasis::Hourly { max_pop })
}

fn is_within_window(dt: i64, now: Timestamp, window_secs: i64) -> bool {
    let start = now.as_second();
    dt >= start && dt < start + window_secs
}

fn severe_for_device(
    device: &PushRegistration,
    weather: &WeatherResponse,
    update: &mut DeviceStateUpdate,
) -> Vec<NotificationContent> {
    if !kind_enabled(device, KIND_SEVERE) {
        return Vec::new();
    }
    let mut contents = Vec::new();
    for alert in weather.alerts.iter().flatten() {
        let key = alert_key(alert);
        if device.sent_alert_keys.contains(&key) || update.new_alert_keys.contains(&key) {
            continue;
        }
        contents.push(NotificationContent::Severe {
            event: alert.event.clone().unwrap_or_default(),
            sender_name: alert.sender_name.clone(),
            alert_key: key.clone(),
        });
        update.new_alert_keys.push(key);
    }
    contents
}

/// OWM alert không có id: event + start + end định danh một cảnh báo qua các lần poll.
pub fn alert_key(alert: &Alert) -> String {
    format!(
        "{}|{}|{}",
        alert.event.as_deref().unwrap_or_default(),
        alert.start.unwrap_or_default(),
        alert.end.unwrap_or_default()
    )
}

fn kind_enabled(device: &PushRegistration, kind: &str) -> bool {
    device.kinds.iter().any(|enabled| enabled == kind)
}

impl SelectionOutcome {
    fn push(&mut self, device: &PushRegistration, content: NotificationContent) {
        self.decisions.push(NotificationDecision {
            install_id: device.install_id.clone(),
            token: device.token.clone(),
            content,
        });
    }
}

impl DeviceStateUpdate {
    fn new(install_id: &str) -> Self {
        Self {
            install_id: install_id.to_owned(),
            last_summary_date: None,
            last_rain_alert_at: None,
            new_alert_keys: Vec::new(),
        }
    }

    fn has_changes(&self) -> bool {
        self.last_summary_date.is_some()
            || self.last_rain_alert_at.is_some()
            || !self.new_alert_keys.is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    const NOW: &str = "2026-12-03T00:30:00Z";

    #[test]
    fn summary_only_within_window_after_summary_time() {
        let hcm = device("hcm", "Asia/Ho_Chi_Minh", &["summary"]);
        // 07:00 local = 00:00Z; the window ends at 07:30 local (exclusive).
        let last_minute = run(
            std::slice::from_ref(&hcm),
            dry_weather(),
            "2026-12-03T00:29:59Z",
        );
        assert_eq!(last_minute.decisions.len(), 1);
        let window_closed = run(
            std::slice::from_ref(&hcm),
            dry_weather(),
            "2026-12-03T00:30:00Z",
        );
        assert!(window_closed.decisions.is_empty());
    }

    #[test]
    fn summary_not_sent_to_device_registered_late_in_the_day() {
        let hcm = device("hcm", "Asia/Ho_Chi_Minh", &["summary"]);
        // 23:00 local: the day's summary was due at 07:00 and must not arrive now.
        let late = run(&[hcm], dry_weather(), "2026-12-03T16:00:00Z");
        assert!(late.decisions.is_empty());
    }

    #[test]
    fn invalid_zone_device_does_not_block_others_in_same_coord_cell() {
        let devices = [
            device("bad", "Mars/Olympus", &["summary"]),
            device("ok", "UTC", &["summary"]),
        ];
        let outcome = run(&devices, dry_weather(), "2026-12-03T07:00:00Z");
        assert_eq!(outcome.decisions.len(), 1);
        assert_eq!(outcome.decisions[0].install_id, "ok");
    }

    fn at(rfc3339: &str) -> Timestamp {
        rfc3339.parse().expect("valid timestamp")
    }

    fn device(install_id: &str, time_zone: &str, kinds: &[&str]) -> PushRegistration {
        PushRegistration {
            install_id: install_id.into(),
            token: format!("token-{install_id}"),
            latitude: 10.78,
            longitude: 106.70,
            time_zone: time_zone.into(),
            lang: "en".into(),
            kinds: kinds.iter().map(|kind| (*kind).to_owned()).collect(),
            summary_time: "07:00".into(),
            last_summary_date: None,
            last_rain_alert_at: None,
            sent_alert_keys: HashSet::new(),
        }
    }

    /// Mốc 12:00 UTC cùng ngày lịch với mọi múi giờ trong khoảng ±11h59.
    fn day(date: &str, pop: f64) -> Value {
        json!({
            "dt": at(&format!("{date}T12:00:00Z")).as_second(),
            "temp": {"min": 5.0, "max": 18.0},
            "pop": pop,
            "weather": [{"main": "Clouds"}]
        })
    }

    fn default_daily() -> Value {
        json!([day("2026-12-02", 0.3), day("2026-12-03", 0.3)])
    }

    fn minutely(now: &str, entries: &[(i64, f64)]) -> Value {
        let start = at(now).as_second();
        Value::Array(
            entries
                .iter()
                .map(|(offset, mm)| json!({"dt": start + offset, "precipitation": mm}))
                .collect(),
        )
    }

    fn hourly(now: &str, entries: &[(i64, f64)]) -> Value {
        let start = at(now).as_second();
        Value::Array(
            entries
                .iter()
                .map(|(offset, pop)| json!({"dt": start + offset, "pop": pop}))
                .collect(),
        )
    }

    fn weather(
        current: Value,
        minutely: Value,
        hourly: Value,
        daily: Value,
        alerts: Value,
    ) -> WeatherResponse {
        serde_json::from_value(json!({
            "lat": 10.78, "lon": 106.7, "timezone": "UTC", "timezone_offset": 0,
            "fetched_at": 0, "stale": false,
            "current": current, "minutely": minutely, "hourly": hourly,
            "daily": daily, "alerts": alerts
        }))
        .expect("weather fixture")
    }

    fn dry_weather() -> WeatherResponse {
        weather(
            json!({"dt": 0}),
            Value::Null,
            json!([]),
            default_daily(),
            Value::Null,
        )
    }

    fn run(devices: &[PushRegistration], weather: WeatherResponse, now: &str) -> SelectionOutcome {
        let weather_by_coord = HashMap::from([(coord_key(10.78, 106.70), weather)]);
        select_notifications(devices, &weather_by_coord, at(now))
    }

    fn contents_for(outcome: &SelectionOutcome, install_id: &str) -> Vec<NotificationContent> {
        outcome
            .decisions
            .iter()
            .filter(|decision| decision.install_id == install_id)
            .map(|decision| decision.content.clone())
            .collect()
    }

    fn is_summary(content: &NotificationContent) -> bool {
        matches!(content, NotificationContent::Summary { .. })
    }

    #[test]
    fn summary_follows_each_device_local_clock_and_date() {
        let devices = [
            device("hcm", "Asia/Ho_Chi_Minh", &["summary"]),
            device("kolkata", "Asia/Kolkata", &["summary"]),
            device("new-york", "America/New_York", &["summary"]),
        ];
        let outcome = run(&devices, dry_weather(), "2026-12-03T00:10:00Z");
        // 00:10Z = 07:10 HCM (Dec 3, trong cửa sổ), 05:40 Kolkata (chưa tới 07:00),
        // 19:10 New York (Dec 2, đã quá cửa sổ 07:00–07:30 nên không gửi tóm tắt muộn).
        assert_eq!(contents_for(&outcome, "kolkata"), vec![]);
        assert!(contents_for(&outcome, "hcm").iter().all(is_summary));
        assert_eq!(contents_for(&outcome, "hcm").len(), 1);
        assert_eq!(contents_for(&outcome, "new-york"), vec![]);
        let date_of = |id: &str| {
            outcome
                .updates
                .iter()
                .find(|u| u.install_id == id)
                .and_then(|u| u.last_summary_date)
        };
        assert_eq!(date_of("hcm"), Some("2026-12-03".parse::<Date>().unwrap()));
        assert_eq!(date_of("new-york"), None);
    }

    #[test]
    fn summary_fires_once_at_exact_local_summary_time() {
        let hcm = device("hcm", "Asia/Ho_Chi_Minh", &["summary"]);
        let before = run(
            std::slice::from_ref(&hcm),
            dry_weather(),
            "2026-12-02T23:59:59Z",
        );
        assert!(before.decisions.is_empty());
        let at_time = run(
            std::slice::from_ref(&hcm),
            dry_weather(),
            "2026-12-03T00:00:00Z",
        );
        assert_eq!(at_time.decisions.len(), 1);
        let mut sent_today = hcm;
        sent_today.last_summary_date = Some("2026-12-03".parse::<Date>().unwrap());
        let again = run(&[sent_today], dry_weather(), "2026-12-03T01:00:00Z");
        assert!(again.decisions.is_empty());
    }

    #[test]
    fn summary_respects_dst_switch_and_half_hour_offsets() {
        let daily = json!([day("2026-03-08", 0.1)]);
        let new_york = device("ny", "America/New_York", &["summary"]);
        let ny_weather = || {
            weather(
                json!({"dt": 0}),
                Value::Null,
                json!([]),
                daily.clone(),
                Value::Null,
            )
        };
        // US DST 2026-03-08 bắt đầu 07:00Z: 10:59:59Z = 06:59:59 EDT, 11:00Z = 07:00 EDT.
        assert!(
            run(
                std::slice::from_ref(&new_york),
                ny_weather(),
                "2026-03-08T10:59:59Z"
            )
            .decisions
            .is_empty()
        );
        assert_eq!(
            run(
                std::slice::from_ref(&new_york),
                ny_weather(),
                "2026-03-08T11:00:00Z"
            )
            .decisions
            .len(),
            1
        );
        let kolkata = device("kolkata", "Asia/Kolkata", &["summary"]);
        assert!(
            run(
                std::slice::from_ref(&kolkata),
                dry_weather(),
                "2026-12-03T01:29:59Z"
            )
            .decisions
            .is_empty()
        );
        assert_eq!(
            run(
                std::slice::from_ref(&kolkata),
                dry_weather(),
                "2026-12-03T01:30:00Z"
            )
            .decisions
            .len(),
            1
        );
    }

    #[test]
    fn rain_minutely_threshold_is_inclusive_at_half_mm() {
        let rain_only = [device("d", "Asia/Ho_Chi_Minh", &["rain"])];
        let enough = weather(
            json!({"dt": 0}),
            minutely(NOW, &steady_minutely(0.5)),
            json!([]),
            json!([]),
            Value::Null,
        );
        let outcome = run(&rain_only, enough, NOW);
        assert_eq!(
            contents_for(&outcome, "d"),
            vec![NotificationContent::Rain {
                basis: RainBasis::Minutely { total_mm: 0.5 }
            }]
        );
        let short = weather(
            json!({"dt": 0}),
            minutely(NOW, &steady_minutely(0.49)),
            json!([]),
            json!([]),
            Value::Null,
        );
        assert!(run(&rain_only, short, NOW).decisions.is_empty());
    }

    /// 60 mốc phút liên tiếp cùng cường độ `rate_mm_per_hour`.
    fn steady_minutely(rate_mm_per_hour: f64) -> Vec<(i64, f64)> {
        (0..60)
            .map(|minute| (minute * 60, rate_mm_per_hour))
            .collect()
    }

    #[test]
    fn rain_minutely_heavy_rate_converts_to_total_mm() {
        let rain_only = [device("d", "UTC", &["rain"])];
        let heavy = weather(
            json!({"dt": 0}),
            minutely(NOW, &steady_minutely(30.0)),
            json!([]),
            json!([]),
            Value::Null,
        );
        assert_eq!(
            contents_for(&run(&rain_only, heavy, NOW), "d"),
            vec![NotificationContent::Rain {
                basis: RainBasis::Minutely { total_mm: 30.0 }
            }]
        );
    }

    #[test]
    fn rain_minutely_single_drizzle_point_does_not_trigger() {
        // Regression: 0,5 mm/h trong 1 phút là 0,0083 mm, không được coi là 0,5 mm.
        let rain_only = [device("d", "UTC", &["rain"])];
        let drizzle = weather(
            json!({"dt": 0}),
            minutely(NOW, &[(0, 0.5)]),
            json!([]),
            json!([]),
            Value::Null,
        );
        assert!(run(&rain_only, drizzle, NOW).decisions.is_empty());
    }

    #[test]
    fn rain_minutely_window_is_one_hour() {
        let rain_only = [device("d", "UTC", &["rain"])];
        let inside = weather(
            json!({"dt": 0}),
            minutely(NOW, &[(3599, 30.0)]),
            json!([]),
            json!([]),
            Value::Null,
        );
        assert_eq!(run(&rain_only, inside, NOW).decisions.len(), 1);
        let outside = weather(
            json!({"dt": 0}),
            minutely(NOW, &[(3600, 30.0)]),
            json!([]),
            json!([]),
            Value::Null,
        );
        assert!(run(&rain_only, outside, NOW).decisions.is_empty());
    }

    #[test]
    fn rain_hourly_fallback_uses_pop_threshold_inclusive() {
        let rain_only = [device("d", "UTC", &["rain"])];
        let low = weather(
            json!({"dt": 0}),
            Value::Null,
            hourly(NOW, &[(3600, 0.59)]),
            json!([]),
            Value::Null,
        );
        assert!(run(&rain_only, low, NOW).decisions.is_empty());
        let edge = weather(
            json!({"dt": 0}),
            Value::Null,
            hourly(NOW, &[(3600, 0.6)]),
            json!([]),
            Value::Null,
        );
        assert_eq!(
            contents_for(&run(&rain_only, edge, NOW), "d"),
            vec![NotificationContent::Rain {
                basis: RainBasis::Hourly { max_pop: 0.6 }
            }]
        );
        let beyond_two_hours = weather(
            json!({"dt": 0}),
            Value::Null,
            hourly(NOW, &[(7200, 0.9)]),
            json!([]),
            Value::Null,
        );
        assert!(run(&rain_only, beyond_two_hours, NOW).decisions.is_empty());
    }

    #[test]
    fn rain_empty_minutely_falls_back_but_present_minutely_governs() {
        let rain_only = [device("d", "UTC", &["rain"])];
        let empty_minutely = weather(
            json!({"dt": 0}),
            json!([]),
            hourly(NOW, &[(3600, 0.9)]),
            json!([]),
            Value::Null,
        );
        assert_eq!(run(&rain_only, empty_minutely, NOW).decisions.len(), 1);
        let dry_minutely = weather(
            json!({"dt": 0}),
            minutely(NOW, &[(0, 0.1)]),
            hourly(NOW, &[(3600, 0.9)]),
            json!([]),
            Value::Null,
        );
        assert!(run(&rain_only, dry_minutely, NOW).decisions.is_empty());
    }

    #[test]
    fn rain_not_sent_while_raining_now() {
        let rain_only = [device("d", "UTC", &["rain"])];
        let rain_volume = json!({"dt": 0, "rain": {"1h": 0.2}});
        let raining = weather(
            rain_volume,
            minutely(NOW, &[(0, 30.0)]),
            json!([]),
            json!([]),
            Value::Null,
        );
        assert!(run(&rain_only, raining, NOW).decisions.is_empty());
        let drizzle = json!({"dt": 0, "weather": [{"main": "Drizzle"}]});
        let drizzling = weather(
            drizzle,
            minutely(NOW, &[(0, 30.0)]),
            json!([]),
            json!([]),
            Value::Null,
        );
        assert!(run(&rain_only, drizzling, NOW).decisions.is_empty());
    }

    #[test]
    fn rain_cooldown_is_three_hours_at_boundary() {
        let make_weather = || {
            weather(
                json!({"dt": 0}),
                minutely(NOW, &[(0, 30.0)]),
                json!([]),
                json!([]),
                Value::Null,
            )
        };
        let now_secs = at(NOW).as_second();
        let mut recent = device("d", "UTC", &["rain"]);
        recent.last_rain_alert_at = Some(now_secs - (RAIN_COOLDOWN_SECS - 1));
        assert!(
            run(std::slice::from_ref(&recent), make_weather(), NOW)
                .decisions
                .is_empty()
        );
        recent.last_rain_alert_at = Some(now_secs - RAIN_COOLDOWN_SECS);
        let outcome = run(std::slice::from_ref(&recent), make_weather(), NOW);
        assert_eq!(outcome.decisions.len(), 1);
        assert_eq!(outcome.updates[0].last_rain_alert_at, Some(now_secs));
    }

    #[test]
    fn severe_alert_is_sent_once_per_device() {
        let severe_only = [device("d", "UTC", &["severe"])];
        let alerts = json!([{"event": "Flood", "sender_name": "Agency", "start": 100, "end": 200}]);
        let make_weather = || {
            weather(
                json!({"dt": 0}),
                Value::Null,
                json!([]),
                json!([]),
                alerts.clone(),
            )
        };
        let first = run(&severe_only, make_weather(), NOW);
        assert_eq!(
            contents_for(&first, "d"),
            vec![NotificationContent::Severe {
                event: "Flood".into(),
                sender_name: Some("Agency".into()),
                alert_key: "Flood|100|200".into(),
            }]
        );
        assert_eq!(
            first.updates[0].new_alert_keys,
            vec!["Flood|100|200".to_owned()]
        );
        let mut already_sent = device("d", "UTC", &["severe"]);
        already_sent.sent_alert_keys.insert("Flood|100|200".into());
        assert!(
            run(&[already_sent], make_weather(), NOW)
                .decisions
                .is_empty()
        );
    }

    #[test]
    fn disabled_kinds_are_not_sent() {
        let summary_only = [device("d", "Asia/Ho_Chi_Minh", &["summary"])];
        let everything = weather(
            json!({"dt": 0}),
            minutely(NOW, &[(0, 30.0)]),
            json!([]),
            default_daily(),
            json!([{"event": "Flood", "start": 1, "end": 2}]),
        );
        // 00:10Z = 07:10 HCM: trong cửa sổ tóm tắt, nên chỉ tóm tắt được gửi.
        let outcome = run(&summary_only, everything, "2026-12-03T00:10:00Z");
        assert_eq!(outcome.decisions.len(), 1);
        assert!(is_summary(&outcome.decisions[0].content));
    }

    #[test]
    fn invalid_zone_is_skipped_and_invalid_summary_time_is_ignored() {
        let rain_ready = || {
            weather(
                json!({"dt": 0}),
                minutely(NOW, &[(0, 30.0)]),
                json!([]),
                json!([]),
                Value::Null,
            )
        };
        let bad_zone = [device("bad", "Mars/Olympus", &["summary", "rain"])];
        let outcome = run(&bad_zone, rain_ready(), NOW);
        assert!(outcome.decisions.is_empty());
        assert!(outcome.updates.is_empty());
        let mut bad_time = device("d", "UTC", &["summary", "rain"]);
        bad_time.summary_time = "25:00".into();
        let outcome = run(&[bad_time], rain_ready(), NOW);
        assert_eq!(outcome.decisions.len(), 1);
        assert!(matches!(
            outcome.decisions[0].content,
            NotificationContent::Rain { .. }
        ));
    }

    #[test]
    fn group_by_coord_rounds_to_two_decimals() {
        let mut near = device("a", "UTC", &[]);
        near.latitude = 10.7769;
        near.longitude = 106.7009;
        let mut also_near = device("b", "UTC", &[]);
        also_near.latitude = 10.7751;
        also_near.longitude = 106.7049;
        let mut far = device("c", "UTC", &[]);
        far.latitude = 10.80;
        let registrations = [near, also_near, far];
        let groups = group_by_coord(&registrations);
        assert_eq!(groups.len(), 2);
        assert_eq!(groups[&coord_key(10.78, 106.70)].len(), 2);
        let no_weather = select_notifications(&registrations, &HashMap::new(), at(NOW));
        assert!(no_weather.decisions.is_empty());
    }
}
