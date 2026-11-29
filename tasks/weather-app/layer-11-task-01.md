# Task 01: `GET /v1/me`

## Layer
11

## Type
build (initial)

## Requirements
R-06

## OQ Gate
**OQ#8** (token đã gắn install khác) + **OQ#9** (RTDN hay re-query)

## Description
Trả `{ vip: {active, productId, expiresAt, willRenew}, billingRef }` theo install từ header; install mới → `vip.active=false`. Cập nhật trạng thái theo cơ chế OQ#9 nếu là re-query.

## Dependencies
- layer-10-task-01 (installs, bảng billing)

## Acceptance Criteria
- [ ] Test: install mới → active=false + billingRef ổn định
- [ ] Test: subscription hết hạn → active=false
- [ ] Field mới optional (R-10)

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
- `crates/api/src/me.rs`
- `crates/api/tests/me_api.rs`
- `docs/API_SPEC.md`

## Notes
- (none)
