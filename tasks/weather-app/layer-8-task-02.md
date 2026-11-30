# Task 02: Interstitial runner `maybeShowThen` + trigger hooks + TapGate

## Layer
8

## Type
build (initial)

## Requirements
R-42, R-43, R-47

## OQ Gate
**OQ#1**

## Description
`maybeShowThen(trigger, next)` quyết định đồng bộ bằng interstitialPolicy, hiện ad rồi gọi `next` (hoặc gọi ngay); hook phát trigger (chuyển màn, đổi vị trí, đóng paywall không mua, quay lại từ nền); `TapGate` cho ads user (nút `noInterstitial` bỏ qua).

## Dependencies
- layer-7-task-01 (adsService)
- layer-5-task-05 (policy)
- layer-5-task-08 (externalActivity)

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
- [ ] committed

## Files to Create/Modify
- `apps/mobile/src/ads/interstitial.ts`
- `apps/mobile/src/ads/useInterstitialTriggers.ts`
- `apps/mobile/src/ui/TapGate.tsx`
- `apps/mobile/src/ads/interstitial.test.ts`
- `apps/mobile/src/ui/PillButton.tsx`
- `apps/mobile/src/ui/IconButton.tsx`

## Notes
- (none)- **Residual L2 (F5):** `noInterstitial` mới khai báo trên PillButton/IconButton, chưa đọc/chưa truyền xuống — task này nối vào TapGate.

