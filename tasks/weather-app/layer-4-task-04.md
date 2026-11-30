# Task 04: Chống lạm dụng `/v1/weather`: trần theo IP + giới hạn cache server

## Layer
4

## Lane
A

## Type
build (initial)

## Requirements
R-03 (quota upstream), R-04 (rate limit), decision #6 (rate limit theo install id → IP), decision #20

## OQ Gate
none

## Description
Client có thể xoay `X-Install-Id` để né giới hạn 60/phút theo install id, và cache thời tiết + map rate limit không bao giờ evict → khi public, một client quét nhiều ô toạ độ có thể làm RAM tăng vô hạn và (từ Layer 5) đốt quota OWM. Thêm **trần theo IP** song song với bucket install id, và **giới hạn kích thước** cache thời tiết + map rate limit (evict entry hết hạn / LRU), giữ bản stale mới nhất cho key nóng. Phải xong **trước layer-5-task-01** (bật OWM thật).

## Dependencies
- layer-2-task-01 (route `/v1/weather` + cache + rate limit)

## Acceptance Criteria
- [ ] Trần theo IP (giá trị hằng số có tên, cấu hình được qua env nếu cần): cùng 1 IP xoay nhiều install id → vượt trần → 429 `rate_limited`; IP khác không bị ảnh hưởng; test
- [ ] Bucket install id hiện có giữ nguyên hành vi (60/phút, `/healthz` + `/v1/geo/*` không bị giới hạn) — test cũ vẫn PASS
- [ ] Cache thời tiết có cap số entry: vượt cap → evict entry hết hạn trước rồi LRU; bản stale của key vừa dùng vẫn phục vụ được khi provider lỗi; test
- [ ] Map rate limit dọn bucket hết hạn (sweep định kỳ hoặc khi chèn) → không tăng vô hạn; test
- [ ] Ghi as-built vào `docs/API_SPEC.md` §3.3 (trần IP, hành vi 429)

## Verify
- `cargo fmt --all --check && cargo clippy -p weather-api --all-targets -- -D warnings` (api_lint)
- `cargo check -p weather-api --all-targets` (api_typecheck)
- `cargo test -p weather-api`
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS (STRICT: rate limit/security)
- [ ] committed

## Files to Create/Modify
- `crates/api/src/ratelimit.rs`
- `crates/api/src/weather/cache.rs`
- `crates/api/src/weather/mod.rs`
- `crates/api/tests/ratelimit.rs`
- `crates/api/tests/weather_api.rs`
- `docs/API_SPEC.md`
- `crates/api/src/config.rs` (bổ sung replan 2026-11-30)

## Notes
- Nguồn: reviewer layer-2-task-01 MINOR-1, spec-validator L2 F4; residual Layer 1 (cache/rate-limit map không eviction).
- Độc lập với L4-T01..T03 (chỉ backend) → chạy song song trong Layer 4.
- `crates/api/tests/weather_api.rs` đã 375 dòng → cân nhắc tách test rate limit sang file riêng (MINOR-2 reviewer L2-T01).
- Replan 2026-11-30 (lane A): tên env chốt sẵn `RATE_LIMIT_IP_PER_MIN` (trần IP), `WEATHER_CACHE_MAX_ENTRIES` (cap cache). Task này KHÔNG sửa `crates/api/README.md` — layer-4-task-03 ghi 2 env này vào README (tránh trùng file).
