# Task 01: `GET /v1/weather`: validation + cache + stale + rate limit + chọn provider

## Layer
2

## Type
build (initial)

## Requirements
R-02, R-03, R-04, R-10

## OQ Gate
none

## Description
Handler `/v1/weather` trong `weather::router()`: validate lat/lon/lang, gọi `cache.get_or_fetch` với provider từ `provider_from_env()`, map lỗi provider → 503 `upstream_unavailable`/`quota_exceeded`, trả `stale: true` khi dùng bản cũ, gắn layer rate limit chỉ cho route này. Cập nhật `docs/API_SPEC.md` nếu có chênh lệch as-built.

## Dependencies
- layer-1-task-01 (provider trait, FixtureProvider, normalize)
- layer-1-task-02 (cache)
- layer-1-task-03 (rate limit layer)

## Acceptance Criteria
- [ ] Test (mock provider đếm số lần gọi): 2 request cùng toạ độ làm tròn + lang trong TTL → provider gọi 1 lần (R-03 AC)
- [ ] Test: thiếu/không phải số/ngoài phạm vi `lat`/`lon` → 400 `invalid_params`; `lang` thiếu → `en`; `lang` ngoài 9 → `en`
- [ ] Test: provider lỗi + có cache cũ → 200 `stale: true`; không cache → 503 `upstream_unavailable` hoặc `quota_exceeded` đúng loại
- [ ] Test: vượt rate limit → 429 `rate_limited`; `/healthz` và `/v1/geo/*` không bị rate limit
- [ ] Smoke: `WEATHER_PROVIDER=fixture` → `curl /v1/weather?lat=21.03&lon=105.85&lang=vi` trả 200 payload chuẩn hoá đúng contract
- [ ] Timeout upstream 8 s áp ở tầng gọi provider
- [ ] `main.rs` serve bằng `app.into_make_service_with_connect_info::<SocketAddr>()` để rate limit theo IP chạy thật (decision #6); test 2 IP khác nhau không thiếu header → bucket độc lập (residual layer-1-task-03, spec-validator L1 F1)
- [ ] Route gọi provider bằng toạ độ của cache key (đã làm tròn 0.01) và response trả `lat`/`lon` đã làm tròn (API_SPEC §3.2; spec-validator L1 F2); validate lat/lon (NaN/ngoài phạm vi → 400) TRƯỚC khi tạo `CacheKey` (residual layer-1-task-02)
- [ ] Closure fetch đóng dấu `fetched_at` (cache không trả thời điểm fetch — residual layer-1-task-02)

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
- `crates/api/src/main.rs` (chỉ đổi serve sang ConnectInfo)
- `crates/api/src/weather/routes.rs`
- `crates/api/src/weather/mod.rs`
- `crates/api/tests/weather_api.rs`
- `docs/API_SPEC.md`

## Notes
- Sau task này backend demo hoàn chỉnh (fixture). OWM thật ở layer-5-task-01.
