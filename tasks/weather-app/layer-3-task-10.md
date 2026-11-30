# Task 10: App shell: root providers + cổng onboarding + menu ngăn kéo (Vị trí, Cài đặt) + BannerSlot root

## Layer
3

## Type
build (initial)

## Requirements
R-25 (Phase 1: khung menu + Vị trí/Cài đặt), R-28 (áp theme), R-23 (auto re-resolve ngôn ngữ khi quay lại app), R-41 (1 slot ở root), R-20 (cổng lần đầu)

## OQ Gate
none

## Description
`app/_layout.tsx`: hydrate settings, ThemeProvider (mode từ settings), i18n theo ngôn ngữ hiệu lực (khi `auto` → resolve lại lúc app active), status bar theo theme, Stack các màn, `BannerSlot` ở root cố định đáy. `app/index.tsx`: chưa onboarding → `/onboarding`; chưa có vị trí → `/add-location`; còn lại → Home. Drawer: DrawerContent với Vị trí, Cài đặt (ẩn Gỡ quảng cáo/Đánh giá/Chia sẻ tới phase tương ứng).

## Dependencies
- layer-1-task-05 (ThemeProvider)
- layer-1-task-06 (settings store)
- layer-1-task-07 (i18n)
- layer-2-task-03 (BannerSlot)
- layer-2-task-08 (needsLocation)

## Acceptance Criteria
- [ ] Render test: `onboardingDone=false` → redirect onboarding; true + không vị trí → add-location; true + có vị trí → Home
- [ ] Drawer mở/đóng; mục Vị trí → `/locations`, Cài đặt → `/settings` (R-25 AC Phase 1)
- [ ] Drawer chỉ có mục của phase hiện tại (Vị trí, Cài đặt)
- [ ] Ngôn ngữ `auto`: mock locale máy đổi + AppState active → i18n đổi ngôn ngữ
- [ ] BannerSlot render đúng 1 lần ở root
- [ ] Startup gate chờ `useLocationsStore.persist.hasHydrated()` (và settings store) trước khi quyết redirect — không redirect nhầm sang add-location lúc cold start; test (spec-validator L2 F1)
- [ ] Lúc mở app và mỗi lần AppState → active: gọi `refreshGpsLocation({ askPermission: false })` (không hiện prompt); test với expo-location mock (F1)
- [ ] Root import `@/i18n` trước khi render — nhãn "Quay lại"/"Thêm" không hiện raw key (F12)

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
- `apps/mobile/app/_layout.tsx`
- `apps/mobile/app/index.tsx`
- `apps/mobile/app/(drawer)/_layout.tsx`
- `apps/mobile/src/navigation/DrawerContent.tsx`
- `apps/mobile/src/navigation/shell.test.tsx`
- `apps/mobile/src/i18n/locales/en/drawer.json`
- `apps/mobile/src/i18n/locales/vi/drawer.json`

## Notes
- Re-load thời tiết khi ngôn ngữ đổi do weather store xử lý (key lang); PUT /v1/push lại ở Phase 5.
- **Residual từ layer-0-task-02:** `app/index.tsx` và `app/(drawer)/index.tsx` cùng resolve `/` — cold start mở `app/index.tsx` (màn boot tạm). Startup gate phải biến `app/index.tsx` thành `<Redirect>` (onboarding vs Home) hoặc đổi tên route. Test drawer trong Jest cần reanimated mock/jest setup (`useSharedValue is not a function`).
