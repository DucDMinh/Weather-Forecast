# Task 01: Cron backend: 15' cảnh báo mưa + alerts, theo phút cho tóm tắt (dùng chung cache weather)

## Layer
13

## Lane
A

## Mapped from
- L14-T01 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-09, R-03 (dùng chung cache)

## OQ Gate
**OQ#7** (điều kiện mưa 1–2h + nội dung tóm tắt)

## Description
Scheduler tokio: mỗi 15' gom theo toạ độ làm tròn → lấy weather qua cache → select → FCM; mỗi phút cho tóm tắt; cập nhật `last_rain_alert_at`, `last_summary_date`, `sent_alert_ids`; token invalid → xoá đăng ký.

## Dependencies
- layer-12-task-01 (`/v1/push`)
- layer-12-task-02 (select)
- layer-11-task-03 (FCM sender)

## Acceptance Criteria
- [ ] Test tích hợp (provider fixture + FCM mock): đủ 3 loại gửi đúng, không trùng
- [ ] Cron không chạy khi không có `DATABASE_URL`
- [ ] Manual: thiết bị thật nhận đủ 3 loại (R-09 AC) — ghi bằng chứng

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
- `crates/api/src/notify/cron.rs`
- `crates/api/src/main.rs`
- `crates/api/tests/notify_cron.rs`

## Notes
- Replan: AC thủ công "thiết bị thật nhận đủ 3 loại" chạy ở **bước tích hợp Layer 13** (sau khi merge layer-13-task-02) — lane A sở hữu.
