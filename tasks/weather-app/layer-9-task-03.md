# Task 03: BannerHost thật thay ruột BannerSlot

## Layer
9

## Lane
B

## Mapped from
- L8-T01 cũ (gồm G15)
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-41, R-47

## OQ Gate
**OQ#1**

## Description
BannerHost dùng adsService + bannerPolicy: 1 banner ở root, collapse (cao 0, `autoRefresh=false`) thay vì unmount ở paywall/consent/bàn phím/full-screen ad; chỉ chiếm chỗ sau `onAdLoaded` đầu tiên; unmount chỉ khi VIP/ads off.

## Dependencies
- layer-8-task-03 (adsService, adsStore)
- layer-6-task-04 (bannerPolicy)

## Acceptance Criteria
- [ ] Jest: banner không làm nhảy layout trước `onAdLoaded`
- [ ] Jest: bàn phím mở → collapse, không unmount
- [ ] Jest banner policy tích hợp (R-41 AC)
- [ ] **G15 (spec-validator L3):** BannerHost cộng inset đáy (safe area) — nội dung/snackbar không bị banner hay thanh điều hướng che (design-spec §0.4) — test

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
- `apps/mobile/src/ads/BannerHost.tsx`
- `apps/mobile/src/ui/BannerSlot.tsx`
- `apps/mobile/src/ads/BannerHost.test.tsx`

## Notes
- (none)
