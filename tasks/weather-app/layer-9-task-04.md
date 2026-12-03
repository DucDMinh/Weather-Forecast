# Task 04: Interstitial runner `maybeShowThen` + trigger hooks + TapGate

## Layer
9

## Lane
B

## Mapped from
- L8-T02 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-42, R-43, R-47

## OQ Gate
**OQ#1**

## Description
`maybeShowThen(trigger, next)` quyết định đồng bộ bằng interstitialPolicy, hiện ad rồi gọi `next` (hoặc gọi ngay); hook phát trigger (chuyển màn, đổi vị trí, đóng paywall không mua, quay lại từ nền); `TapGate` cho ads user (nút `noInterstitial` bỏ qua).

**Bổ sung (replan 2026-11-30):** tạo `src/ui/uiStore.ts` chứa cờ `sheetOpen` + setter (hiện chưa có; task này là nơi đầu tiên đọc cờ cho never-when). Quy tắc: task đọc cờ đầu tiên tạo store; G6 (layer-10-task-01) chỉ nối `onOpenChange` của OptionSheet vào setter.

## Dependencies
- layer-8-task-03 (adsService)
- layer-6-task-03 (policy)
- layer-6-task-05 (externalActivity)

## Acceptance Criteria
- [ ] Jest: `next` luôn được gọi đúng 1 lần (cả khi ad lỗi/không sẵn)
- [ ] Jest: TapGate với `noInterstitial` không trigger
- [ ] Jest: route loại trừ không trigger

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
- `apps/mobile/src/ads/interstitial.ts`
- `apps/mobile/src/ads/useInterstitialTriggers.ts`
- `apps/mobile/src/ui/TapGate.tsx`
- `apps/mobile/src/ads/interstitial.test.ts`
- `apps/mobile/src/ui/PillButton.tsx`
- `apps/mobile/src/ui/IconButton.tsx`
- `apps/mobile/src/ui/uiStore.ts` (bổ sung replan 2026-11-30)
- `apps/mobile/src/features/home/HomeHeader.tsx`, `apps/mobile/src/features/home/HomeScreen.tsx` (chỉ thêm `noInterstitial` cho nút Menu; bổ sung sau review round 1, 2026-12-02)
- `apps/mobile/src/ui/TapGate.test.tsx` (bổ sung sau review round 1, 2026-12-02)

## Notes
- (none)- **Residual L2 (F5):** `noInterstitial` mới khai báo trên PillButton/IconButton, chưa đọc/chưa truyền xuống — task này nối vào TapGate.
