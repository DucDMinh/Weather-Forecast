# Task 03: FCM HTTP v1 sender (service account)

## Layer
11

## Lane
B

## Mapped from
- L13-T03 cũ (đưa lên sớm 1 layer)
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-09

## OQ Gate
OQ#7 — **gate: không chặn (user 2026-11-30)** (sender không phụ thuộc điều kiện mưa/nội dung tóm tắt).

## Description
Gửi FCM HTTP v1 (`FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_JSON`), lấy OAuth token; token invalid/unregistered → báo để xoá đăng ký.

## Dependencies
- layer-6-task-01 (stub `notify/fcm.rs`)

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
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `crates/api/src/notify/fcm.rs`
- `crates/api/tests/fcm_sender.rs`
- `crates/api/src/config.rs` (bổ sung replan 2026-11-30)

## Notes
- Replan: `config.rs` (env service account FCM) thêm vào Files; trong Layer 11 chỉ task này đụng backend.
