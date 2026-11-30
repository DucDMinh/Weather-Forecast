# Task 03: Revenue: impression revenue → Firebase + Adjust

## Layer
8

## Type
build (initial)

## Requirements
R-46

## OQ Gate
**OQ#1**

## Description
Đăng ký listener revenue của MAX (qua adEvents) → `analytics.logAdImpression` + `trackAdRevenue` khi revenue > 0.

## Dependencies
- layer-7-task-01 (adEvents)
- layer-7-task-02 (analytics)

## Acceptance Criteria
- [ ] Jest: event revenue > 0 → 2 lệnh gửi; = 0 → không gửi
- [ ] Listener đăng ký 1 lần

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
- `apps/mobile/src/ads/revenue.ts`
- `apps/mobile/src/ads/revenue.test.ts`

## Notes
- (none)
