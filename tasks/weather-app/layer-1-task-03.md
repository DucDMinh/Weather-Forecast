# Task 03: Rate limit theo `X-Install-Id` (layer Axum)

## Layer
1

## Type
build (initial)

## Requirements
R-04, R-10 (`rate_limited` 429)

## OQ Gate
none

## Description
Middleware/layer Axum giới hạn ~60 req/phút cho mỗi `X-Install-Id`, vượt → 429 `rate_limited` theo envelope R-10. Chỉ cung cấp layer; việc gắn vào `/v1/weather` làm ở layer-2-task-01.

## Dependencies
- layer-0-task-01 (stub `ratelimit.rs`, `error.rs`)

## Acceptance Criteria
- [ ] Test: 61 request/phút cùng install → request 61 nhận 429 `{ error: { code: "rate_limited" } }`
- [ ] Test: install khác không bị ảnh hưởng
- [ ] Ngưỡng + cửa sổ cấu hình được (mặc định 60/phút)
- [ ] Không giữ state vô hạn: entry cũ được dọn (test hoặc lập luận trong review)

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
- `crates/api/src/ratelimit.rs`
- `crates/api/tests/ratelimit.rs`

## Notes
- **Giả định cần user duyệt:** request **thiếu** `X-Install-Id` → giới hạn theo IP nguồn (không chặn 400) để curl/health tool vẫn dùng được. Spec chưa nói.

## Verification Summary (2026-11-29)
- Builder: `cargo fmt --all --check`, `cargo clippy -p weather-api --all-targets -- -D warnings`, `cargo check`, `cargo test -p weather-api` PASS (11 lib + 1 healthz + 5 ratelimit). Reviewer re-ran clippy + test PASS; dispatcher re-ran fmt PASS.
- Review: STRICT PASS round 1 (3 MINOR).

## Residual Risk
- `main.rs` dùng `axum::serve(listener, app)` không có ConnectInfo → mọi request thiếu header rơi vào bucket "unknown" chung. **layer-2-task-01** phải dùng `app.into_make_service_with_connect_info::<SocketAddr>()` khi gắn middleware.
- Sau reverse proxy, IP = IP proxy; `X-Forwarded-For` chưa parse (chờ OQ#2 nơi deploy).
- Client đổi `X-Install-Id` mỗi request sẽ né limit (bản chất R-04/R-06) — mỗi id thêm 1 entry tới lần sweep kế.
- State in-memory per process → nhiều instance nhân limit.
- Fixed window cho phép burst ~2× limit tại biên cửa sổ.
