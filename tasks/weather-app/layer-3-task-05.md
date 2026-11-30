# Task 05: Màn Chi tiết theo giờ (S8)

## Layer
3

## Type
build (initial)

## Requirements
R-26, R-28 (nền detail)

## OQ Gate
none

## Description
Route `/hourly`: Tabs 48 giờ (chọn sẵn giờ hiện tại), thẻ giờ đang chọn (nhiệt độ, glyph, mô tả), lưới StatTile: cảm giác thực, độ ẩm, điểm sương, tầm nhìn, mây, UV, tốc độ gió, gió giật, hướng gió, xác suất mưa (+ lượng mưa/tuyết nếu có). Nền detail cùng biến thể Home của vị trí.

## Dependencies
- layer-2-task-05 (Tabs, StatTile)
- layer-2-task-02 (ScreenHeader)
- layer-2-task-06 (backdrop, glyph)
- layer-2-task-07 (weather store)
- layer-2-task-08 (vị trí đang chọn)

## Acceptance Criteria
- [ ] Render test với fixture: tab đầu = giờ hiện tại; đổi tab → thẻ + lưới đổi theo
- [ ] Mọi chỉ số đúng đơn vị settings; field thiếu → ô ẩn
- [ ] Không có nhiệt độ bóng đèn ướt / cloud ceiling / mưa đá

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
- `apps/mobile/app/hourly.tsx`
- `apps/mobile/src/features/detail/HourlyDetailScreen.tsx`
- `apps/mobile/src/features/detail/HourlyDetailScreen.test.tsx`
- `apps/mobile/src/i18n/locales/en/hourly.json`
- `apps/mobile/src/i18n/locales/vi/hourly.json`

## Notes
- (none)
