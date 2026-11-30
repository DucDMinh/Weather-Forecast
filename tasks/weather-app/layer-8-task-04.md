# Task 04: Analytics wrapper: Firebase events + Adjust events/revenue + Crashlytics

## Layer
8

## Lane
B

## Mapped from
- L7-T02 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-46

## OQ Gate
**OQ#1**

## Description
Wrapper mỏng `analytics.ts`: `logAdImpression`, `trackAdRevenue('applovin_max_sdk')`, `trackPurchase` (chỉ khi `firstPurchase` → `Aj_Purchase`), `recordError`. Không link AdMob↔Firebase, không user id.

## Dependencies
- layer-7-task-03 (Firebase/Adjust SDK)

## Acceptance Criteria
- [ ] Jest (mock): revenue ≤ 0 → không gửi; > 0 → Firebase `ad_impression` + Adjust revenue
- [ ] Jest: `Aj_Purchase` chỉ khi `firstPurchase=true`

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
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/analytics/analytics.ts`
- `apps/mobile/src/analytics/analytics.test.ts`

## Notes
- (none)
