# Task 02: Startup step 2–3 + paywall auto triggers + VIP tắt ads + test license tester

## Layer
12

## Type
build (initial)

## Requirements
R-60 (step 2–3), R-44, R-45

## OQ Gate
**OQ#8** (token đã gắn install khác) + **OQ#9** (RTDN hay re-query)

## Description
Startup: billing connect + products (≤ 15 s) → reconcile → launch paywall (non-VIP, billing on, không onboarding). Hook paywall khi quay lại từ nền ≥ 10 s theo paywallTriggers. VIP → BannerHost unmount + interstitial off ngay.

## Dependencies
- layer-11-task-03
- layer-10-task-03
- layer-9-task-01 (startup step 1)

## Acceptance Criteria
- [ ] Jest never-when tích hợp (R-44 AC)
- [ ] Jest: VIP → không banner/interstitial ngay sau verify
- [ ] Manual (Play license test account): mua / restore / cài lại / huỷ / pending pass (R-50 AC) — ghi bằng chứng

- [ ] **G6 (spec-validator L3):** nối `onOpenChange` của mọi OptionSheet (S6 Cài đặt…) vào cờ `sheetOpen` của UI store (idempotent với StrictMode) để never-when R-44 nhận biết sheet đang mở — test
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
- `apps/mobile/src/startup/startupSequence.ts`
- `apps/mobile/src/premium/usePaywallTriggers.ts`
- `apps/mobile/src/startup/startupSequence.test.ts`

## Notes
- (none)
