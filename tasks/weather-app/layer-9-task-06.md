# Task 06: Billing wiring: SDK mua/finish, PurchasePort prod, reconcile backoff, paywall nối mua/restore/đóng

## Layer
9

## Lane
A

## Mapped from
- Gap closure của spec-validator L9 (`.context/review-reports/build-weather-app-layer-9-spec-validation.md`): G-01, G-06, G-09, G-11 (một phần)
- Thêm 2026-12-02 theo yêu cầu user "tự giải quyết hết các GAP"

## Type
build (gap closure)

## Requirements
R-50, R-45, R-07 (decision #52/#58/#60), R-24, R-44

## OQ Gate
OQ#8, OQ#9 (đã chốt: decision #52, #58)

## Description
Nối luồng mua thật từ UI tới Play + backend. KHÔNG mount ở root/startup (thuộc layer-10-task-02 / layer-11-task-01); task này chỉ cung cấp hàm sẵn sàng để các task đó gọi.

1. `billing/billingSdk.ts`: thêm `requestSubscription({productId, offerToken?})` (Android bắt buộc offerToken của offer chọn; đọc `.d.ts` react-native-iap 17.6.1 để lấy đúng chữ ký) và `finishPurchase(purchase)` **idempotent**: backend đã acknowledge sau verify (API_SPEC:552) nên purchase đã acknowledge ⇒ coi là thành công, không throw. Vẫn là file duy nhất import SDK billing (R-50).
2. `billing/purchasePort.ts` (mới): adapter prod cho `PurchasePort`/`ReconcilePort`: `requestSubscription`, `finishPurchase`, `getHeldPurchases`, `hasKnownPrice` (từ `fetchSubscriptions`), `applyVerifiedVip` → `vipStore.setVipFromVerify`, `refreshVip` → `vipStore.refresh`, `nowMs`. **Mọi lời gọi cổng có timeout** (reviewer m3: promise không settle làm treo single-flight vĩnh viễn). Persist `lastReconcileAt` bằng AsyncStorage (key riêng).
3. `billing/billingRuntime.ts` (mới): export `reconcileOnAppOpen()` và `reconcileOnForeground()` dùng port prod, bắt lỗi (không throw ra caller), để layer-10/11 gọi.
4. `billing/reconcile.ts` (G-09, decision #58): client có **sàn backoff khi retry-later**, lưu ở state RIÊNG với `lastReconcileAt` (không để M1 quay lại): sàn 60 s, nhân đôi tới trần 15 phút, reset khi run sạch. Foreground chỉ chạy khi `due(lastReconcileAt)` VÀ đã qua `retryAfter`. `reconcileOnOpen` luôn thử nhưng cũng tôn trọng `retryAfter` nếu < 60 s kể từ lần lỗi trước. `awaiting-price` KHÔNG tính là run sạch (reviewer A1 m5).
5. `billing/purchase.ts` (G-11): bọc `trackPurchase` bằng try/catch + `recordError`, lỗi analytics không được chặn finish.
6. `app/paywall.tsx` + `premium/PaywallScreen.tsx` (G-01, G-06): nối `onPurchase(productId)` → `purchaseSubscription`, `onRestore` → `restoreHeldPurchases`; truyền `status` (idle/busy/pending/failed) thật. **Một đường đóng duy nhất** cho nút ×, hardware Back (BackHandler) và thành công: khi đang busy thì chặn Back và vô hiệu ×; mua thành công → đóng modal và KHÔNG gọi `notifyPaywallDismissedWithoutPurchase()`; đóng không mua → gọi nó đúng 1 lần. Lỗi tải giá → hiện trạng thái lỗi + nút thử lại (không skeleton mãi); route kiểm `isBillingConfigured` (off → không mở/đóng ngay).

## Dependencies
- layer-9-task-01 (purchase/reconcile logic), layer-9-task-02 (paywall UI), layer-8-task-02 (billingSdk)

## Acceptance Criteria
- [ ] Jest: `finishPurchase` với purchase đã acknowledge → resolve (không throw); lỗi thật → throw
- [ ] Jest: port prod: lời gọi không settle → hết timeout trả lỗi tạm, single-flight không kẹt
- [ ] Jest: reconcile retry-later → `retryAfter` tăng 60 s → 120 s … trần 15 phút; run sạch → reset; foreground trong cửa sổ backoff không gọi verify; `lastReconcileAt` không bị ghi đè khi lỗi
- [ ] Jest: `awaiting-price` không đánh dấu run sạch
- [ ] Jest: `trackPurchase` throw → vẫn finish
- [ ] Render/Jest paywall: bấm mua → `status=busy` → thành công đóng modal, không gọi notify; thất bại → `failed`; Back/× bị chặn khi busy; đóng không mua → notify đúng 1 lần (cả × lẫn Back); lỗi tải giá → có nút thử lại; billing off → không mở

## Verify
- `pnpm --dir apps/mobile typecheck`
- `pnpm --dir apps/mobile lint`
- `pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass
- [ ] Reviewer độc lập PASS (STRICT)
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/billing/billingSdk.ts` (+ `billingSdk.test.ts`)
- `apps/mobile/src/billing/purchasePort.ts` (+ `purchasePort.test.ts`)
- `apps/mobile/src/billing/billingRuntime.ts` (+ `billingRuntime.test.ts`)
- `apps/mobile/src/billing/reconcile.ts`, `purchase.ts`, `billing.test.ts`
- `apps/mobile/app/paywall.tsx`
- `apps/mobile/src/premium/PaywallScreen.tsx`, `paywallCopy.test.ts` (và thêm key i18n nếu thật sự thiếu: phải thêm đủ 9 locale)

## Notes
- KHÔNG sửa `app/_layout.tsx`, `startup/*`, `ads/*`.
- Việc gọi `reconcileOnAppOpen/Foreground` thuộc layer-10-task-02 / layer-11-task-01 (đã thêm AC).
- Thiết bị thật (Play license tester) vẫn là AC của layer-11-task-01.
