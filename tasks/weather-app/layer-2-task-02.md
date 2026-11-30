# Task 02: UI primitives: Card, SectionHeader, ScreenHeader, PillButton, IconButton

## Layer
2

## Type
build (initial)

## Requirements
R-21..R-28 (nền tảng UI), design-spec §4.1, §4.3, §4.4, §4.11, §4.12, §5

## OQ Gate
none

## Description
Component dùng chung theo design-spec §4, chỉ đọc role token qua `useTheme()`; vùng chạm ≥ 44 dp; `accessibilityLabel` cho nút icon; prop `noInterstitial` trên PillButton/IconButton (chỉ phát cờ, dùng ở Phase 3).

## Dependencies
- layer-1-task-05 (theme)

## Acceptance Criteria
- [ ] Render test cả 2 theme cho từng component
- [ ] IconButton/PillButton: vùng chạm ≥ 44 (style hoặc hitSlop), có `accessibilityRole="button"` + label
- [ ] SectionHeader: link "Thêm" tuỳ chọn (prop) — không có prop → không render link
- [ ] PillButton không xuống dòng (`numberOfLines={1}` + `adjustsFontSizeToFit`, minimumFontScale 0.85)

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
- `apps/mobile/src/ui/Card.tsx`
- `apps/mobile/src/ui/SectionHeader.tsx`
- `apps/mobile/src/ui/ScreenHeader.tsx`
- `apps/mobile/src/ui/PillButton.tsx`
- `apps/mobile/src/ui/IconButton.tsx`
- `apps/mobile/src/ui/primitives.test.tsx`

## Notes
- Icon UI = `lucide-react-native` (OQ-D9).
