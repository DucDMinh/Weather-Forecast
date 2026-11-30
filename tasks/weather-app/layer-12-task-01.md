# Task 01: Migration `push_subscriptions` + `PUT/DELETE /v1/push`

## Layer
12

## Lane
A

## Mapped from
- L13-T01 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-08, R-11

## OQ Gate
OQ#7 — **gate: không chặn (user 2026-11-30)** (bảng + route đăng ký không phụ thuộc ngưỡng mưa).

## Description
Migration `0003_push.sql`; PUT upsert theo install_id (FCM token, toạ độ làm tròn 2 số lẻ, tz, lang, kinds, summary_time); DELETE huỷ.

## Dependencies
- layer-6-task-01 (stub notify, Postgres)
- layer-7-task-01 (installs, migration 0002)

## Acceptance Criteria
- [ ] Test: PUT lặp → upsert; DELETE → không còn được chọn gửi (R-08 AC)
- [ ] Toạ độ lưu đã làm tròn
- [ ] `sqlx migrate run` sạch

## Verify
- `cargo check -p weather-api --all-targets` (api_typecheck)
- `cargo fmt --all --check && cargo clippy -p weather-api --all-targets -- -D warnings` (api_lint)
- `cargo test -p weather-api` (phần cargo của test_command)
- `sqlx migrate run --source crates/api/migrations` (migration, trên DB dev/worktree riêng; migration gate theo project-config)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `crates/api/migrations/0003_push.sql`
- `crates/api/src/notify/push_routes.rs`
- `crates/api/tests/push_api.rs`
- `docs/API_SPEC.md`

## Notes
- (none)
