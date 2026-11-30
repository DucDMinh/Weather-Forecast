# Task 05: UI controls 2: SearchField, Tabs, StatTile

## Layer
2

## Type
build (initial)

## Requirements
R-22 (ô tìm), R-26/R-27 (tab + ô chỉ số), design-spec §4.14, §4.16, §4.24

## OQ Gate
none

## Description
Ô tìm kiếm (debounce, nút xoá), Tabs cuộn ngang (chọn sẵn mục, tự cuộn tới mục chọn), StatTile (nhãn + giá trị + icon) dùng cho màn chi tiết giờ/ngày.

## Dependencies
- layer-1-task-05 (theme)

## Acceptance Criteria
- [ ] SearchField: debounce cấu hình được (test fake timers); nút xoá reset giá trị; viền ô nhập theo token a11y (OQ-D1)
- [ ] Tabs: `selectedIndex` ban đầu hiển thị + `accessibilityState.selected`; bấm tab → `onChange(index)`
- [ ] StatTile: render nhãn/giá trị; prop giá trị `undefined` → component trả `null` (để màn ẩn ô thiếu field)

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
- `apps/mobile/src/ui/SearchField.tsx`
- `apps/mobile/src/ui/Tabs.tsx`
- `apps/mobile/src/ui/StatTile.tsx`
- `apps/mobile/src/ui/controls2.test.tsx`

## Notes
- (none)
