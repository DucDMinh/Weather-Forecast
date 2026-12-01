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
- [ ] Test wiremock: 2 call song song (đo bằng mock delay); One Call OK + Air 500 → payload `air: null`
- [ ] Test: 429/quota → `Quota` → route trả 503 `quota_exceeded`; timeout > 8 s → `Upstream`
- [ ] Key không log ra (kiểm log test); thiếu `OWM_API_KEY` khi `WEATHER_PROVIDER=owm` → lỗi khởi động rõ
- [ ] Smoke live: 1 request thật (key từ `.env.local` gốc, không log/không commit key) trả payload hợp lệ; ghi bằng chứng (status, các khối có/không có)
- [ ] Payload OWM thật thiếu `minutely` và/hoặc `alerts` (decision #36: Hà Nội không có `minutely`) → không lỗi, normalize ra `minutely`/`alerts` rỗng hoặc null theo API_SPEC; test wiremock với payload thiếu 2 khối này
- [ ] Gọi OWM bằng toạ độ đã làm tròn 0.01 và trả `lat`/`lon` đã làm tròn (`normalize.rs` hiện copy lat/lon của OWM — API_SPEC §3.2, spec-validator L1 F2)
- [ ] Kiểm payload OWM thật: các field int (`humidity`, `clouds`, `visibility`, `wind_deg`) đang là `i64` — nếu OWM trả float thì đổi type/tolerant parse (residual layer-1-task-01)
- [ ] Message 503 không lộ chi tiết upstream (URL, body, key): route trả message cố định, chi tiết chỉ log (đã redact key) — `routes.rs:129` đang dùng `error.to_string()` (spec-validator L2 F11)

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
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `crates/api/src/weather/owm.rs`
- `crates/api/src/weather/provider.rs`
- `crates/api/src/weather/mod.rs`
- `crates/api/tests/owm_provider.rs`
- `crates/api/src/weather/routes.rs`
- `crates/api/src/config.rs` (bổ sung replan 2026-11-30)
- `crates/api/src/weather/normalize.rs` (bổ sung checkpoint L4: AC làm tròn lat/lon)
- `crates/api/src/weather/model.rs` (bổ sung checkpoint L4: AC field int/float, `minutely`/`alerts` vắng — nếu cần)

## Notes
- Code + test không cần key; smoke live dùng key thật (OQ#3 đã đóng, decision #36).
- **Residual từ Layer 1:** OWM `rain: {}` → drop khi thiếu `1h`. (Cache/rate-limit map không eviction đã xong ở layer-4-task-04.)
- Residual checkpoint L4: `crates/api/tests/weather_api.rs` 322 dòng, `weather/cache.rs` 589 dòng (gồm unit test) — không tách trong task này; nếu thêm test route thì đặt ở file test mới thay vì nối vào `weather_api.rs`.
- Replan: `config.rs` thêm vào Files (báo lỗi khởi động khi `WEATHER_PROVIDER=owm` mà thiếu `OWM_API_KEY`, nếu kiểm ở config). Trong Layer 5 chỉ task này đụng backend.
