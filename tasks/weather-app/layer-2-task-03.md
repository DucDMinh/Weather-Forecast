# Task 03: UI feedback: Skeleton, StateView (empty/error), StatusBanner, BannerSlot (placeholder)

## Layer
2

## Type
build (initial)

## Requirements
R-30 (banner ngoại tuyến, màn lỗi), R-41 (slot banner — placeholder demo), design-spec §4.20, §4.21, §4.27, §4.28

## OQ Gate
none

## Description
Component trạng thái: Skeleton (tôn trọng reduce motion), StateView (icon + tiêu đề + mô tả + nút "Thử lại"), StatusBanner ngoại tuyến (`accessibilityLiveRegion="polite"`), BannerSlot = vùng banner quảng cáo **cao 0 dp** trong demo (R-41: chỉ chiếm chỗ sau `onAdLoaded`), có prop `collapsed` để Phase 3 nối AppLovin.

## Dependencies
- layer-1-task-05 (theme)
- layer-1-task-07 (i18n `t()` cho copy mặc định)

## Acceptance Criteria
- [ ] BannerSlot render chiều cao 0 khi chưa có quảng cáo; không làm nhảy layout (snapshot style)
- [ ] StatusBanner hiển thị đúng chuỗi R-30 với giờ truyền vào; có live region
- [ ] StateView gọi `onRetry` khi bấm "Thử lại"
- [ ] Skeleton không animate khi `isReduceMotionEnabled` = true (mock)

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
- `apps/mobile/src/ui/Skeleton.tsx`
- `apps/mobile/src/ui/StateView.tsx`
- `apps/mobile/src/ui/StatusBanner.tsx`
- `apps/mobile/src/ui/BannerSlot.tsx`
- `apps/mobile/src/ui/feedback.test.tsx`

## Notes
- **Monetization không làm hỏng demo:** BannerSlot không gọi SDK nào; layer-8-task-01 thay ruột bằng BannerHost thật.
