# Task 05: Theme: design tokens (tối/sáng) + ThemeProvider (system/light/dark)

## Layer
1

## Type
build (initial)

## Requirements
R-28 (giao diện), design-tokens §1–§10

## OQ Gate
none

## Description
Hiện thực `.claude/skills/rust-mobile-guidelines/design-tokens.md` thành `tokens.ts` (role màu dark/light cùng key, backdrops home/detail 4 biến thể × 2 theme, typography, spacing, radius, icon, motion, minTouch) và `ThemeProvider`/`useTheme()` nhận `mode` (system/light/dark); `system` theo `useColorScheme()`; đổi mode cập nhật toàn app không khởi động lại.

## Dependencies
- layer-0-task-02 (app scaffold, `ThemeMode` trong schema)

## Acceptance Criteria
- [ ] Jest: bảng `dark` và `light` có **cùng tập key** (so sánh đệ quy)
- [ ] Jest: đủ backdrops `sun|rain|overcast|night` cho home + detail ở cả 2 theme, giá trị khớp token §2 (kể cả chỉnh a11y đã duyệt OQ-D1)
- [ ] Render test: đổi prop `mode` dark → light → component con nhận màu mới (không remount app)
- [ ] `mode = system` theo `useColorScheme()` (mock)
- [ ] Không có hex ngoài `tokens.ts` (component chỉ đọc role)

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
- `apps/mobile/src/theme/tokens.ts`
- `apps/mobile/src/theme/ThemeProvider.tsx`
- `apps/mobile/src/theme/tokens.test.ts`

## Notes
- Đọc token **trước** khi code (design-spec §0). Gradient: `expo-linear-gradient` + `react-native-svg` (radial) — component nền ở layer-2-task-06.
