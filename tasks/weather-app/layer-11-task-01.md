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
- [ ] **(gap L9 G-01)** Jest: startup step 2 gọi `connectBilling` (≤ 15 s) rồi `reconcileOnAppOpen()` từ `billing/billingRuntime.ts` (task layer-9-task-06); lỗi/timeout không chặn app; `reconcileOnForeground()` được gọi khi app về foreground (tự kiểm lần trước > 24 h và backoff bên trong)
- [ ] **(gap L9 G-04, chủ duy nhất của cờ này)** Jest: `startupPaywallComplete` = `true` khi route `/paywall` đã được push (hoặc step 3 bị bỏ qua vì VIP / billing off / onboarding); không chờ người dùng đóng paywall. `startupPaywallComplete` được set sau step 3 (paywall launch xong hoặc bị bỏ qua vì VIP/billing off/onboarding) qua `setInterstitialFlags`; trước đó interstitial không bao giờ hiện (R-42)
- [ ] **(gap L9 G-02)** Jest: VIP active → bộ đếm `paywallDismissalsWithoutPurchase` về 0 (store `ads/dismissals.ts` của layer-9-task-07)
- [ ] **(follow-up review L9 task 06, làm TRƯỚC khi kiểm máy thật)** m1: timeout 5 phút của Play sheet phải đi qua cùng đường cleanup trong `requestSubscription` (gỡ cả `purchaseUpdatedListener` và `purchaseErrorListener`) — chuyển timeout từ `purchasePort.ts` vào `billingSdk.ts`; m2: ref guard chặn 2 lần mua đồng thời ở `buyPlan`; m3: thêm test cho timeout của purchase sheet, `refreshVip`, `loadPlaySubscriptions`, event khác productId, cleanup khi timeout; m7: kiểm mounted trước khi setState sau await trong `app/paywall.tsx`; m6: nơi gọi điều hướng tới `/paywall` phải kiểm `isBillingConfigured` trước (không render null rồi back). Files bổ sung: `billing/billingSdk.ts`, `billing/purchasePort.ts`, `app/paywall.tsx` + test
- [ ] **(follow-up review L9, MINOR)** task 06: m4 đồng hồ máy chỉnh lùi làm backoff đóng băng (dùng mốc đơn điệu hoặc kẹp `retryAfter` về trần 15 phút), m5 `applyVerifiedVip` timeout, m8 cảnh báo act trong `paywallCopy.test`; task 07: MINOR-A `sessionDelta` chỉ xoá sau lần đọc thành công, MINOR-B test reset VIP phải đọc-lỗi trước rồi mới reset, MINOR-C assert giá trị ghi lại storage. Files bổ sung: `ads/dismissals.ts` (+test), `billing/reconcile.ts`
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
- `apps/mobile/src/billing/billingSdk.ts`, `billing/purchasePort.ts`, `billing/reconcile.ts` (+ test của chúng) (follow-up review L9 task 06; bổ sung gap closure 2026-12-02)
- `apps/mobile/app/paywall.tsx` (+ test trong `premium/paywallCopy.test.ts`) (như trên)
- `apps/mobile/src/ads/dismissals.ts` (+test) (follow-up review L9 task 07)

## Notes
- Replan: `ads/adsStore.ts` (selector chặn ads khi VIP) và `app/_layout.tsx` (chỉ nếu hook trigger phải mount ở root) thêm vào Files; trong Layer 11 chỉ task này sửa 2 file đó.
