# Task 01: Startup sequence step 1 + nối ads vào root/navigation + kiểm thiết bị thật

## Layer
9

## Type
build (initial)

## Requirements
R-60 (step 1), R-40, R-41, R-42, R-46

## OQ Gate
**OQ#1**

## Description
`startupSequence` step 1: consent + init (≤ 30 s) → Adjust → preload interstitial. Nối BannerHost vào root, trigger hooks vào navigation/pager, revenue listener. Kiểm trên thiết bị thật: MAX test device (sandbox), test ads qua mobile data, event trong Firebase DebugView.

## Dependencies
- layer-8-task-01..03
- layer-7-task-03

## Acceptance Criteria
- [ ] Jest: step 1 timeout 30 s không chặn app; lỗi init → app vẫn chạy, ads off
- [ ] Jest: không interstitial trong onboarding/consent (R-42)
- [ ] Manual: banner + interstitial test hiển thị; `ad_impression` thấy trong DebugView (R-46 AC) — ghi bằng chứng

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
- `apps/mobile/src/startup/startupSequence.test.ts`
- `apps/mobile/app/_layout.tsx`
- `apps/mobile/src/features/home/HomeScreen.tsx`

## Notes
- Step 2–3 (billing, paywall) ở Layer 12; step 4 (thông báo) ở Layer 14.
