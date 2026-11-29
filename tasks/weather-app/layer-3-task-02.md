# Task 02: Home khối B1: HourlyStrip + DailyList (link "Thêm")

## Layer
3

## Type
build (initial)

## Requirements
R-21 (theo giờ 48h, theo ngày 8 ngày, chỉ 2 link "Thêm"), design-spec §4.5, §4.6

## OQ Gate
none

## Description
Khối "Dự báo theo giờ" (strip 6 giờ đầu: giờ, glyph, nhiệt độ, xác suất mưa) và "Dự báo theo ngày" (8 DailyRow: ngày, glyph, xác suất + lượng mưa, cao/thấp), mỗi khối có SectionHeader với link "Thêm" → `/hourly`, `/daily`.

## Dependencies
- layer-2-task-02 (Card, SectionHeader)
- layer-2-task-06 (WeatherGlyph)
- layer-1-task-06 (units/format)
- layer-1-task-07 (i18n)
- layer-1-task-09 (types)

## Acceptance Criteria
- [ ] Render test: 6 giờ trong strip, 8 dòng ngày từ fixture; đơn vị nhiệt/lượng mưa theo settings
- [ ] Bấm "Thêm" khối giờ → gọi điều hướng `/hourly`; khối ngày → `/daily` (mock router)
- [ ] Giờ hiển thị theo timezone vị trí + định dạng 12/24h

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
- `apps/mobile/src/features/home/HourlyStrip.tsx`
- `apps/mobile/src/features/home/DailyList.tsx`
- `apps/mobile/src/features/home/forecast.test.tsx`
- `apps/mobile/src/i18n/locales/en/forecast.json`
- `apps/mobile/src/i18n/locales/vi/forecast.json`

## Notes
- (none)
- **Residual từ layer-1-task-06:** `formatTime` hard-code "AM"/"PM" tiếng Anh → dùng chuỗi i18n (namespace `common`/`units`) khi hiển thị giờ 12h. `uvi: 0` ban đêm là giá trị thật → hiển thị 0, không ẩn (layer-1-task-09).
