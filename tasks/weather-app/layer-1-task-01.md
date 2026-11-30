# Task 01: Weather domain: OWM model + normalizer + provider trait + FixtureProvider

## Layer
1

## Type
build (initial)

## Requirements
R-02, R-10; bypass OQ#3 cho demo

## OQ Gate
none

## Description
Struct serde cho payload OWM One Call 3.0 + Air Pollution (raw) và payload chuẩn hoá theo `docs/API_SPEC.md`; hàm `normalize(onecall, air)`; trait `WeatherProvider` (async fetch(lat, lon, lang) → normalized | ProviderError {Upstream, Quota, Timeout}); `FixtureProvider` đọc fixture OWM nhúng sẵn (`include_str!`) và `provider_from_env()` chọn theo `WEATHER_PROVIDER`. Fixture provider là **đề xuất để demo không bị chặn bởi OQ#3** (cần user duyệt).

## Dependencies
- layer-0-task-01 (crate + stub module + deps)
- layer-0-task-03 (contract)

## Acceptance Criteria
- [ ] Test `tests/weather_normalize.rs`: từ fixture OWM → payload chuẩn hoá có **từng field** R-21/R-26/R-27 dùng (kể cả `daily.summary`, `temp`/`feels_like` theo buổi, `rain`/`snow`, `wind_gust`, `moonrise`/`moonset`/`moon_phase`)
- [ ] Air Pollution `None` → `air: null`; field OWM thiếu → field optional vắng mặt (không panic, không giá trị giả)
- [ ] Hàm map lang: `zh` → `zh_cn`, mã khác giữ nguyên (unit test)
- [ ] 4 fixture One Call đa dạng: `sun_alerts` (ban ngày, có `alerts`), `rain`, `night`, `overcast` (dùng với air `null`) + 1 fixture air OK
- [ ] `FixtureProvider` chọn biến thể **tất định theo toạ độ làm tròn** (vị trí khác nhau → thời tiết khác nhau trong demo) và dời mọi timestamp để `current.dt` ≈ thời điểm gọi (demo trông "live")
- [ ] `WEATHER_PROVIDER=fixture` → FixtureProvider; `owm` → lỗi khởi động rõ "provider owm có ở layer 5" (chưa có key, OQ#3)

## Verify
- `cargo check -p weather-api --all-targets` (api_typecheck)
- `cargo fmt --all --check && cargo clippy -p weather-api --all-targets -- -D warnings` (api_lint)
- `cargo test -p weather-api` (phần cargo của test_command)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed

## Files to Create/Modify
- `crates/api/src/weather/model.rs`
- `crates/api/src/weather/normalize.rs`
- `crates/api/src/weather/provider.rs`
- `crates/api/fixtures/owm/onecall_sun_alerts.json`
- `crates/api/fixtures/owm/onecall_rain.json`
- `crates/api/fixtures/owm/onecall_night.json`
- `crates/api/fixtures/owm/onecall_overcast.json`
- `crates/api/fixtures/owm/air_ok.json`
- `crates/api/tests/weather_normalize.rs`

## Notes
- Fixture lấy theo shape tài liệu OWM One Call 3.0 công khai (không cần key). Kiểm `daily.summary` có theo `lang` không — fixture P2 (spec-validator N4).
- Không gọi mạng thật trong task này.

## Verification Summary (2026-11-29)
- Builder: fmt/clippy/check/test PASS (14 lib + 1 healthz + 8 weather_normalize). Reviewer re-ran clippy/test PASS; dispatcher re-ran fmt PASS. Review STRICT PASS r1.

## Residual Risk
- OWM `rain: {}` → output `"rain": {}` (có thể drop khi thiếu `1h`).
- FixtureProvider giữ `timezone` + icon ngày/đêm của fixture (Asia/Ho_Chi_Minh), lat/lon theo request → scenario "night" có thể hiện giữa trưa thật (đã chấp nhận ở decision #1); text fixture chỉ tiếng Anh, bỏ qua `lang`.
- `normalize` copy lat/lon từ OWM → **layer-5 OWM provider / route** phải trả toạ độ đã làm tròn (API_SPEC §3.2).
- Int fields (humidity, clouds, visibility, wind_deg) là i64 — OWM gửi float sẽ parse fail → kiểm với OWM thật ở layer 5.
- Comment `[lints.cargo]` trong `crates/api/Cargo.toml` còn ghi chrono/deunicode chưa dùng (đã lỗi thời).
