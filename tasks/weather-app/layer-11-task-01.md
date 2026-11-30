# Task 01: Startup step 2–3 + paywall auto triggers + VIP tắt ads + test license tester

## Layer
11

## Lane
A

## Mapped from
- L12-T02 cũ — **trừ AC G6** (chuyển sang layer-10-task-01)
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-60 (step 2–3), R-44, R-45

## OQ Gate
**OQ#8** (token đã gắn install khác) + **OQ#9** (RTDN hay re-query)

## Description
Startup: billing connect + products (≤ 15 s) → reconcile → launch paywall (non-VIP, billing on, không onboarding). Hook paywall khi quay lại từ nền ≥ 10 s theo paywallTriggers. VIP → BannerHost unmount + interstitial off ngay.

## Dependencies
- layer-9-task-01 (purchase/restore/reconcile)
- layer-9-task-02 (paywall)
- layer-10-task-02 (startup step 1)
- layer-6-task-02 (paywallTriggers)
- layer-10-task-01 (G6: `sheetOpen` đã nối)

## Acceptance Criteria
- [ ] Jest never-when tích hợp (R-44 AC)
- [ ] Jest: VIP → không banner/interstitial ngay sau verify
- [ ] Manual (Play license test account): mua / restore / cài lại / huỷ / pending pass (R-50 AC) — ghi bằng chứng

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
- `apps/mobile/src/startup/startupSequence.ts`
- `apps/mobile/src/premium/usePaywallTriggers.ts`
- `apps/mobile/src/startup/startupSequence.test.ts`
- `apps/mobile/src/ads/adsStore.ts` (bổ sung replan 2026-11-30)
- `apps/mobile/app/_layout.tsx` (bổ sung replan 2026-11-30)

## Notes
- Replan: `ads/adsStore.ts` (selector chặn ads khi VIP) và `app/_layout.tsx` (chỉ nếu hook trigger phải mount ở root) thêm vào Files; trong Layer 11 chỉ task này sửa 2 file đó.
