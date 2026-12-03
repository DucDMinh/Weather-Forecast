# Task 02: Startup sequence step 1 + nối ads vào root/navigation + kiểm thiết bị thật

## Layer
10

## Lane
B

## Mapped from
- L9-T01 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-60 (step 1), R-40, R-41, R-42, R-46

## OQ Gate
**OQ#1**

## Description
`startupSequence` step 1: consent + init (≤ 30 s) → Adjust → preload interstitial. Nối BannerHost vào root, trigger hooks vào navigation/pager, revenue listener. Kiểm trên thiết bị thật: MAX test device (sandbox), test ads qua mobile data, event trong Firebase DebugView.

## Dependencies
- layer-9-task-03..05 (BannerHost, interstitial, revenue)
- layer-8-task-05 (Đánh giá/Chia sẻ)

## Acceptance Criteria
- [ ] Jest: step 1 timeout 30 s không chặn app; lỗi init → app vẫn chạy, ads off
- [ ] Jest: không interstitial trong onboarding/consent (R-42)
- [ ] **(gap L9 G-05)** Render test: root dùng `BannerHost` (không còn `BannerSlot` rỗng); có đúng 1 banner; kiểm đệm đáy không bị cộng đôi ở `LocationsScreen` và `HourlyDetailScreen` (SafeAreaView edge bottom + inset của BannerHost): sửa hoặc ghi quyết định vào design-spec §4.21
- [ ] **(gap L9 G-04)** Jest: `useInterstitialTriggers()` được mount ở root; (`startupPaywallComplete` do **layer-11-task-01 sở hữu duy nhất**, task này KHÔNG set cờ đó); `consentOpen` bật trong lúc consent flow và tắt khi xong
- [ ] **(hand-off L7 G-6, gap L9 N-6)** Jest: startup gọi `useVipStore.refresh()` lúc khởi động và khi app về foreground; ads/paywall đọc VIP qua `selectVipStatus`/`selectAdsAllowed` (R-45)
- [ ] **(gap L9 G-03a)** Jest: `startAds()` được gọi ở step 1; `startAdRevenueTracking` được đăng ký cho CẢ ad unit banner lẫn interstitial đúng 1 lần (kiểm không đăng ký trùng khi remount/Fast Refresh)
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
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/startup/startupSequence.ts`
- `apps/mobile/src/startup/startupSequence.test.ts`
- `apps/mobile/app/_layout.tsx`
- `apps/mobile/src/features/home/HomeScreen.tsx`
- `apps/mobile/app/(drawer)/_layout.tsx` (bổ sung replan 2026-11-30)
- `apps/mobile/src/features/locations/LocationsScreen.tsx` (chỉ nếu kiểm đệm đáy đôi cho thấy phải sửa; bổ sung gap closure L9 2026-12-02)
- `apps/mobile/src/features/hourly/HourlyDetailScreen.tsx` (như trên)
- `apps/mobile/src/ads/adsService.ts` (chỉ nếu cần gọi `startAdRevenueTracking`; không đổi logic SDK) (bổ sung gap closure L9 2026-12-02)

## Notes
- Step 2–3 (billing, paywall) ở Layer 11 (layer-11-task-01); step 4 (thông báo) ở Layer 13 (layer-13-task-02).
- Replan: `app/(drawer)/_layout.tsx` thêm vào Files (nếu BannerHost gắn ở layout). AC thủ công thiết bị thật vẫn thuộc task này (lane B).

## Hand-off từ Layer 7 (phase validation G-6, 2026-12-01)
- `useVipStore.refresh()` (`apps/mobile/src/premium/vipStore.ts`) chưa có nơi gọi. Startup sequence phải gọi lúc khởi động và khi app về foreground. Ads/paywall đọc trạng thái qua `selectVipStatus` / `selectAdsAllowed` (không đọc `.status` thô) (R-45).
