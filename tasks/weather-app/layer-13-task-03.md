# Task 03: FCM HTTP v1 sender (service account)

## Layer
13

## Type
build (initial)

## Requirements
R-09

## OQ Gate
**OQ#7** (điều kiện mưa 1–2h + nội dung tóm tắt)

## Description
Gửi FCM HTTP v1 (`FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_JSON`), lấy OAuth token; token invalid/unregistered → báo để xoá đăng ký.

## Dependencies
- layer-5-task-09 (stub)

## Acceptance Criteria
- [ ] Test wiremock: gửi OK; 404/UNREGISTERED → kết quả `InvalidToken`
- [ ] Không log secret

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
- `crates/api/src/notify/fcm.rs`
- `crates/api/tests/fcm_sender.rs`

## Notes
- (none)
