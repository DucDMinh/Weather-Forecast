# Task 06: Màn Chi tiết theo ngày (S9)

## Layer
3

## Type
build (initial)

## Requirements
R-27, R-28 (nền detail)

## OQ Gate
none

## Description
Route `/daily`: Tabs 8 ngày, thẻ ngày (glyph, cao/thấp, mô tả, `summary` **chỉ khi ngôn ngữ app = en**), danh sách: cảm giác thực (`feels_like.day`), nhiệt độ sáng/chiều/tối, UV, xác suất mưa, lượng mưa, tuyết, độ ẩm, điểm sương, gió + hướng, gió giật, áp suất, mây.

## Dependencies
- layer-2-task-05 (Tabs)
- layer-2-task-02 (ScreenHeader, Card)
- layer-2-task-04 (SettingRow-style row nếu dùng)
- layer-2-task-06 (backdrop, glyph)
- layer-2-task-07 (weather store)
- layer-2-task-08 (vị trí đang chọn)

## Acceptance Criteria
- [ ] Render test: ngôn ngữ `en` → hiện `summary`; `vi` → ẩn
- [ ] Đổi tab ngày → nội dung đổi; field thiếu → ẩn dòng
- [ ] Mọi chỉ số đúng đơn vị settings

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
- `apps/mobile/app/daily.tsx`
- `apps/mobile/src/features/detail/DailyDetailScreen.tsx`
- `apps/mobile/src/features/detail/DailyDetailScreen.test.tsx`
- `apps/mobile/src/i18n/locales/en/daily.json`
- `apps/mobile/src/i18n/locales/vi/daily.json`

## Notes
- (none)
