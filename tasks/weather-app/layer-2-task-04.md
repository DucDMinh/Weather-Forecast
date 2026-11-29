# Task 04: UI controls: SettingRow, SegmentedControl, OptionSheet

## Layer
2

## Type
build (initial)

## Requirements
R-23 (UI chọn giá trị), R-28 (SegmentedControl Giao diện), design-spec §4.8, §4.9, §4.23, S6a

## OQ Gate
none

## Description
Hàng cài đặt (nhãn / phụ đề / giá trị, nhãn xuống tối đa 2 dòng), SegmentedControl 3 ô, OptionSheet (bottom sheet radio, chọn → gọi onSelect + đóng). OptionSheet phát cờ "sheet đang mở" qua callback (R-44 dùng ở Phase 4).

## Dependencies
- layer-1-task-05 (theme)

## Acceptance Criteria
- [ ] Render test 2 theme; `accessibilityState` selected/checked đúng
- [ ] OptionSheet: mục đang chọn có radio đặc; chọn mục khác → `onSelect(value)` + đóng; nút back Android đóng sheet
- [ ] SegmentedControl: đổi ô → `onChange`; vùng chạm ≥ 44
- [ ] Callback `onOpenChange(open)` của OptionSheet được gọi đúng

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
- `apps/mobile/src/ui/SettingRow.tsx`
- `apps/mobile/src/ui/SegmentedControl.tsx`
- `apps/mobile/src/ui/OptionSheet.tsx`
- `apps/mobile/src/ui/controls.test.tsx`

## Notes
- (none)
