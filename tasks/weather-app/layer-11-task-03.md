# Task 03: App billing lifecycle: purchase → verify → finish, restore, reconcile

## Layer
11

## Type
build (initial)

## Requirements
R-50, R-45

## OQ Gate
**OQ#8** (token đã gắn install khác) + **OQ#9** (RTDN hay re-query)

## Description
Purchase (kiểm purchase Play đang giữ trước khi mua), verify qua backend; lỗi mạng/5xx → không finish, retry lần mở sau; giá chưa biết → chưa verify; restore; reconcile mỗi lần mở + khi foreground nếu lần trước > 24h.

## Dependencies
- layer-10-task-02 (billingSdk)
- layer-10-task-04 (vipStore)

## Acceptance Criteria
- [ ] Jest (mock): verify 5xx → không finish; mở lại → retry
- [ ] Jest: đang giữ gói → chặn mua gói thứ hai
- [ ] Jest: reconcile chạy khi foreground và lần trước > 24h

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test` (phần pnpm của test_command)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed

## Files to Create/Modify
- `apps/mobile/src/billing/purchase.ts`
- `apps/mobile/src/billing/reconcile.ts`
- `apps/mobile/src/billing/billing.test.ts`

## Notes
- (none)
