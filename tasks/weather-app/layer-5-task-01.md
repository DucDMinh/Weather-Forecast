# Task 01: OWM provider thật (One Call 3.0 + Air Pollution song song, timeout 8 s)

## Layer
5

## Lane
A

## Mapped from
- L5-T01 cũ (giữ nguyên số file)
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-02, R-03 (timeout, quota), R-70 (key chỉ ở backend)

## OQ Gate
none — OQ#3 đã đóng (decision #36, 2026-12-01: key `OWM_API_KEY` ở `.env.local` gốc repo trả 200 cho One Call 3.0 + Air Pollution)

## Description
`OwmProvider` dùng reqwest gọi One Call 3.0 và Air Pollution **song song**, timeout 8 s, `OWM_API_KEY` từ env, map lang (`zh_cn`), map 401/429/5xx → `ProviderError::{Quota, Upstream}`; Air lỗi + One Call OK → `air: None`. `provider_from_env()` thêm nhánh `owm`.

## Dependencies
- layer-2-task-01 (route + provider trait đã chạy)
- layer-4-task-04 (chống lạm dụng: trần theo IP + giới hạn cache — phải xong trước khi bật OWM thật, decision #20)

## Acceptance Criteria
- [x] Test wiremock: 2 call song song (đo bằng mock delay); One Call OK + Air 500 → payload `air: null` — `tests/owm_provider.rs` (`one_call_and_air_are_requested_in_parallel`, `air_failure_keeps_one_call_and_sets_air_to_null`) PASS
- [x] Test: 429/quota → `Quota` → route trả 503 `quota_exceeded`; timeout một call → `Timeout` → route 503 `upstream_unavailable` (mã lỗi theo API_SPEC §3.2) — `tests/owm_route.rs` PASS
- [x] Key không log ra (kiểm log test `tests/owm_secrecy.rs`); thiếu `OWM_API_KEY` khi `WEATHER_PROVIDER=owm` → `ConfigError::Missing("OWM_API_KEY")` (`config.rs` test) PASS
- [x] Smoke live: 1 request thật trả payload hợp lệ, xem Verification evidence bên dưới
- [x] Payload OWM thật thiếu `minutely` và/hoặc `alerts` → không lỗi, field vắng mặt; test `missing_minutely_and_alerts_are_absent_not_errors` PASS
- [x] Gọi OWM bằng toạ độ đã làm tròn 0.01 (`owm.rs` `fetch_both`), route trả `lat`/`lon` đã làm tròn (`routes::fetch_fresh`, test `route_echoes_rounded_coordinates` PASS). `normalize.rs` vẫn copy lat/lon của OWM vào payload nhưng route ghi đè bằng toạ độ đã làm tròn
- [x] Kiểm payload OWM thật: `humidity`, `clouds`, `visibility`, `wind_deg` là integer trong mọi sample thật (giữ `i64`, xem evidence). Residual: nếu OWM đổi sang float, serde lỗi → 503 `upstream_unavailable`, không tolerant parse
- [x] Message 503 cố định (`routes::upstream_error`): `weather quota exceeded` / `weather service is temporarily unavailable`; chi tiết chỉ vào log (test `upstream_detail_never_reaches_the_client_message`, `upstream_errors_map_to_upstream_and_route_hides_details`) PASS

## Verify
- `cargo check -p weather-api --all-targets` (api_typecheck)
- `cargo fmt --all --check && cargo clippy -p weather-api --all-targets -- -D warnings` (api_lint)
- `cargo test -p weather-api` (phần cargo của test_command)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [x] Code written (chỉ trong scope)
- [x] Tests added + pass
- [x] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [x] Reviewer độc lập PASS
- [x] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `crates/api/src/weather/owm.rs`
- `crates/api/src/weather/provider.rs`
- `crates/api/src/weather/mod.rs`
- `crates/api/tests/owm_provider.rs` (provider wiremock)
- `crates/api/tests/owm_route.rs` (route-level: 503, `air: null`, backstop; thêm ở review round 1 để giữ file ≤ 300 dòng)
- `crates/api/tests/owm_secrecy.rs` (log key-leak test, tách ở review round 1 vì subscriber toàn cục)
- `crates/api/tests/common/mod.rs` (helper dùng chung 3 file trên)
- `crates/api/src/weather/routes.rs`
- `crates/api/src/config.rs` (bổ sung replan 2026-11-30)
- `crates/api/src/weather/normalize.rs` (bổ sung checkpoint L4: AC làm tròn lat/lon)
- `crates/api/src/weather/model.rs` (bổ sung checkpoint L4: AC field int/float, `minutely`/`alerts` vắng — nếu cần)

## Notes
- Code + test không cần key; smoke live dùng key thật (OQ#3 đã đóng, decision #36).
- **Residual từ Layer 1:** OWM `rain: {}` → drop khi thiếu `1h` — ĐÃ XỬ LÝ trong `normalize.rs` (`drop_empty_precip`, test `empty_rain_object_is_dropped_from_current_and_hourly`). (Cache/rate-limit map không eviction đã xong ở layer-4-task-04.)
- **Timeout (review round 1 F1):** backstop route `UPSTREAM_TIMEOUT` = 9 s, lớn hơn timeout từng call 8 s (`owm::OWM_CALL_TIMEOUT`). Lý do: nếu hai deadline cùng 8 s, Air treo có thể làm route trả 503 thay vì `air: null`. Test `slow_air_still_answers_200_with_null_air` (scale nhỏ, giữ thứ tự) PASS.
- **Secrecy (review F3):** reqwest 0.12.28 và hyper 1.13.0 (source trong registry cache) không log URL có query ở mức debug/trace; log pool chỉ có scheme/host/port, lỗi cert chỉ in DER. Client đặt `redirect::Policy::none()` để key không theo redirect sang host khác. Không đổi `main.rs`.

## Verification evidence (builder, 2026-12-01)
- Smoke live (review F5): key nạp từ `.env.local` vào env, không in, không log.
  - One Call 3.0 trực tiếp: HTTP 200. Air Pollution trực tiếp: HTTP 200.
  - Server `WEATHER_PROVIDER=owm`, `GET /v1/weather?lat=21.0285&lon=105.8542&lang=vi`: HTTP 200, `stale: false`, `lat` 21.03 / `lon` 105.85 (làm tròn).
  - Khối có: `current`, `hourly` (48), `daily` (8), `air` (object: aqi 5, pm2_5 82.58, pm10 91.27, o3 23.73, no2 6). Khối vắng: `minutely`, `alerts` (đúng decision #36).
  - Kiểu số: `humidity`, `clouds`, `visibility`, `wind_deg` là integer trên 48 hourly và 8 daily.
  - Log server: 0 lần xuất hiện của key (grep).
- `cargo fmt --all --check`: OK. `cargo clippy -p weather-api --all-targets -- -D warnings`: exit 0. `cargo test -p weather-api`: mọi suite ok, không FAILED.
- Residual checkpoint L4: `crates/api/tests/weather_api.rs` 322 dòng, `weather/cache.rs` 589 dòng (gồm unit test) — không tách trong task này; nếu thêm test route thì đặt ở file test mới thay vì nối vào `weather_api.rs`.
- Replan: `config.rs` thêm vào Files (báo lỗi khởi động khi `WEATHER_PROVIDER=owm` mà thiếu `OWM_API_KEY`, nếu kiểm ở config). Trong Layer 5 chỉ task này đụng backend.
