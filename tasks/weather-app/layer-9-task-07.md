# Task 07: Ads gap closure: bộ đếm dismissal (R-43), paywallOpen theo route, revenue banner, trigger đóng paywall

## Layer
9

## Lane
B

## Mapped from
- Gap closure của spec-validator L9 (`.context/review-reports/build-weather-app-layer-9-spec-validation.md`): G-02, G-03b, G-04 (phần canOpenPaywall), G-06 (phần trigger), G-07, G-11 (phần ads)
- Thêm 2026-12-02 theo yêu cầu user "tự giải quyết hết các GAP"

## Type
build (gap closure)

## Requirements
R-43, R-42, R-41, R-46, R-44, R-47

## OQ Gate
OQ#1

## Description
Chỉ trong `ads/*` + test. KHÔNG sửa `app/_layout.tsx`, `ads/adsStore.ts` (layer-11-task-01 sở hữu), `startup/*`, `billing/*`, `app/paywall.tsx`. Không phụ thuộc lane A.

1. **Bộ đếm dismissal (G-02, R-43):** `ads/dismissals.ts` (mới): store lưu `paywallDismissalsWithoutPurchase` bền trên máy (theo cách các store persist khác trong app: Grep `safeJsonStorage`/`persist`), `increment()`, `reset()`, hydrate an toàn (lỗi đọc không ghi đè dữ liệu). VIP active → `reset()` (R-43 "xoá khi VIP"). `useInterstitialTriggers` đọc giá trị này làm nguồn cho `paywallDismissalsWithoutPurchase` thay vì cờ mặc định 0.
2. **`notifyPaywallDismissedWithoutPurchase()` (G-06):** tăng bộ đếm; và trigger interstitial "đóng paywall không mua" (R-42) phải được **hoãn tới lần đổi route kế tiếp** (route rời `/paywall`), vì lúc gọi route còn là `/paywall` (route loại trừ). Không hiện hai ad cho cùng một lần đóng (không trùng với trigger `navigation` khi route đổi). Quyết định và ghi rõ trong comment.
3. **`paywallOpen` (G-07, G-04):** suy ra từ `usePathname()` của expo-router trong file của lane B: `BannerHost` collapse (không unmount) khi pathname là `/paywall`; `useInterstitialTriggers` gọi `setInterstitialFlags({paywallOpen})` theo pathname. Không thêm cờ vào `adsStore`.
4. **`canOpenPaywall` (G-04):** thay hard-code `true` ở trigger foreground bằng nguồn thật: dùng logic sẵn có của `premium/paywallTriggers.ts` + `isBillingConfigured` + VIP status (Grep, đừng viết lại). Trigger foreground chỉ hiện interstitial khi paywall KHÔNG mở được (R-42).
5. **Revenue banner (G-03b, R-46):** `BannerHost` truyền `onAdRevenuePaid` của AdView (kiểm đúng tên prop trong `applovin-max-react-native`) → `dispatchAdEvent({type:'revenuePaid', ...})` để `startAdRevenueTracking(bannerAdUnitId)` xử lý đồng nhất với interstitial. Không gọi analytics trực tiếp từ BannerHost.
6. **G-11 minors (B1/B2/B3):** `BannerHost`: `loadedAdHeight` chỉ nhận `Number.isFinite(h) && h > 0` (và chặn trần hợp lý), reset về `null` khi AdView unmount; test khoá `overflow:'hidden'` của `banner-ad-area`; test VIP → non-VIP. `interstitial`: test dispatch `hidden` cuối control test `TapGate.test.tsx` (m-7); **test wiring nút Menu ở `HomeHeader.tsx:48` và `HomeScreen.tsx:127`** với ads-user: bấm Menu không gọi `showInterstitial` (m-6). `revenue`: test revenue âm, test `logAdImpression` reject mà `trackAdRevenue` vẫn gọi, cân nhắc đưa Set khỏi module state hoặc cho phép reset/unsubscribe để Fast Refresh không đăng ký trùng.
7. **`SettingRow` (R-43):** KHÔNG sửa spec. Các hàng SettingRow là mục thuộc danh sách `noInterstitial` của R-43 (đánh giá, chia sẻ, ad privacy, thông báo, gỡ quảng cáo) hoặc chọn tuỳ chọn (OptionSheet), nên không đi qua TapGate là đúng ý spec. Ghi quyết định này (không code).

## Dependencies
- layer-9-task-03 (BannerHost), layer-9-task-04 (interstitial/triggers/dismissal hook), layer-9-task-05 (revenue)

## Acceptance Criteria
- [ ] Jest: 3 lần `notifyPaywallDismissedWithoutPurchase` → ads-user mode bật (mọi nút trigger, gap 30 s); persist qua rehydrate; VIP active → về 0; storage lỗi không ghi đè dữ liệu
- [ ] Jest: đóng paywall không mua → interstitial hiện ở lần đổi route kế tiếp, đúng 1 lần, không hiện khi route còn `/paywall`
- [ ] Jest: pathname `/paywall` → BannerHost collapse không unmount; rời `/paywall` → hiện lại
- [ ] Jest: trigger foreground dùng `canOpenPaywall` thật: paywall mở được → không interstitial; không mở được → có
- [ ] Jest: banner `onAdRevenuePaid` revenue > 0 → 2 lệnh gửi (Firebase + Adjust) qua revenue tracking; = 0 → không gửi
- [ ] Jest: `loadedAdHeight` NaN/0/âm không làm hỏng slot; reset khi unmount; `overflow:'hidden'` được test
- [ ] Jest: Menu Home với ads-user không gọi `showInterstitial`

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
- `apps/mobile/src/ads/dismissals.ts` (+ `dismissals.test.ts`)
- `apps/mobile/src/ads/useInterstitialTriggers.ts`, `interstitial.ts`, `interstitial.test.ts`
- `apps/mobile/src/ads/BannerHost.tsx`, `BannerHost.test.tsx`
- `apps/mobile/src/ads/revenue.ts`, `revenue.test.ts`
- `apps/mobile/src/ui/TapGate.test.tsx`
- test wiring Home Menu: `apps/mobile/src/features/home/*.test.tsx` (file test sẵn có hoặc mới)

## Notes
- Việc mount `BannerHost` và `useInterstitialTriggers` ở root, gọi `startAds()`, `startAdRevenueTracking` cho banner + interstitial, `setInterstitialFlags({startupPaywallComplete, consentOpen})` thuộc layer-10-task-02 / layer-11-task-01 (đã thêm Files + AC).
- `adsStore.ts` thuộc layer-11-task-01: task này không sửa.
