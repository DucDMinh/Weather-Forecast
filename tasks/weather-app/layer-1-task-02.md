# Task 02: Weather cache in-memory: key toạ độ làm tròn + TTL + stale + single-flight

## Layer
1

## Type
build (initial)

## Requirements
R-03

## OQ Gate
none

## Description
Cache generic (không phụ thuộc kiểu payload) key = (lat, lon làm tròn 2 số lẻ, lang), TTL từ config. API `get_or_fetch(key, fetch)`: còn hạn → trả cache; hết hạn → gọi fetch; fetch lỗi + có bản cũ → trả bản cũ đánh dấu stale; request đồng thời cùng key chỉ 1 lần fetch (single-flight) để giữ quota OWM.

## Dependencies
- layer-0-task-01 (stub `weather/cache.rs`, config TTL)

## Acceptance Criteria
- [ ] Unit test: làm tròn (21.0285, 105.8542) và (21.0301, 105.8499) → cùng key; khác lang → khác key
- [ ] Unit test: 2 lần gọi tuần tự trong TTL → fetch 1 lần; sau TTL → fetch lại
- [ ] Unit test: 2 lần gọi **đồng thời** cùng key → fetch 1 lần (single-flight)
- [ ] Unit test: fetch lỗi + có bản cũ quá TTL → trả bản cũ, cờ `stale = true`; fetch lỗi + không có bản cũ → trả lỗi gốc
- [ ] TTL đọc từ `WEATHER_CACHE_TTL_SECS` (mặc định 600 s)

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
- `crates/api/src/weather/cache.rs`

## Notes
- Test đặt trong `#[cfg(test)]` của file (dùng clock giả hoặc `tokio::time::pause`).
- Cache dùng lại cho cron thông báo ở Phase 5 (R-09).

## Verification Summary (2026-11-29)
- Builder: fmt/clippy/check/test PASS (15 lib + 1 healthz). Reviewer re-ran fmt/clippy/test PASS. Review NORMAL PASS r1.

## Residual Risk
- Slot map không eviction → memory tăng khi endpoint public (follow-up cap/sweep).
- NaN/out-of-range lat/lon bị clamp im lặng → handler (layer-2-task-01) phải validate trước khi tạo key.
- Cache không trả thời điểm fetch → closure fetch phải đóng dấu `fetched_at` vào payload.
- Không timeout trong cache, không backoff/negative caching → dựa vào timeout của provider.
