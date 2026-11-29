# Task 02: Mobile scaffold `apps/mobile` (Expo + TS + dev client + expo-router) + settings schema

## Layer
0

## Type
build (initial)

## Requirements
R-00, R-71 (scripts typecheck/lint/test), R-22 (chỉ foreground location), R-23 (schema)

## OQ Gate
none (package tạm `com.example.weather` — OQ#1 chỉ chặn Phase 3)

## Description
Khởi tạo app Expo (SDK mới nhất, TypeScript, expo-dev-client, expo-router file-based) bằng pnpm (`.npmrc` `node-linker=hoisted`). Cài sẵn **mọi dependency của demo** để task sau không sửa package.json. Tạo route placeholder cho mọi màn demo (mỗi màn sau này do 1 task sở hữu file route của nó). Tạo `src/settings/schema.ts` = hợp đồng kiểu dùng chung (ngôn ngữ, giao diện, đơn vị, tự làm mới, mặc định).

## Dependencies
- none (layer đầu)

## Acceptance Criteria
- [ ] `package.json` có script đúng tên `typecheck` (`tsc --noEmit`), `lint` (ESLint, eslint-config-expo), `test` (jest-expo) — khớp lệnh trong `.context/project-config.md`; `pnpm-lock.yaml` commit; `install --frozen-lockfile` pass
- [ ] Dependencies demo cài sẵn: expo-router, react-native-screens, react-native-safe-area-context, @react-navigation/drawer, react-native-gesture-handler, react-native-reanimated, react-native-pager-view, expo-linear-gradient, react-native-svg, lucide-react-native, @react-native-community/datetimepicker, expo-location, expo-localization, expo-crypto, @react-native-async-storage/async-storage, @react-native-community/netinfo, zustand, i18next, react-i18next, i18n-iso-countries; dev: typescript, jest-expo, @testing-library/react-native
- [ ] `app.config.ts`: android package `com.example.weather` (tạm, OQ#1); plugin expo-location chỉ quyền foreground, **không** `ACCESS_BACKGROUND_LOCATION`; đọc `EXPO_PUBLIC_API_URL`
- [ ] Route placeholder render được: `app/index.tsx`, `app/onboarding.tsx`, `app/(drawer)/_layout.tsx`, `app/(drawer)/index.tsx` (Home), `app/hourly.tsx`, `app/daily.tsx`, `app/locations.tsx`, `app/add-location.tsx`, `app/settings.tsx`
- [ ] `src/settings/schema.ts`: `SUPPORTED_LANGS` (9: en, vi, id, hi, zh, ru, ja, pt, es), `LanguageSetting = 'auto' | SupportedLang`, `ThemeMode = system|light|dark`, union đơn vị (°C/°F; 12h/24h; DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD, YYYY/MM/DD; mm/in; km/h, m/s, mph, knots, Beaufort; hPa, mbar, inHg, mmHg; km/mi), `AutoRefresh` (off, 30m, 1h, 3h, 6h, 12h, 1d), `DEFAULT_SETTINGS` (lang auto, theme system, autoRefresh 1h); Jest test defaults + đủ 9 ngôn ngữ
- [ ] `.env.example` liệt kê tên env app (không giá trị); `.env.local` git-ignored
- [ ] Dev build chạy được trên Android emulator (`pnpm --dir apps/mobile exec expo run:android`) — bằng chứng ghi ở task (manual); nếu máy chưa có SDK/emulator → ghi residual risk

## Verify
- `pnpm --dir apps/mobile install --frozen-lockfile` (install, vì task đổi package.json/lockfile)
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test` (phần pnpm của test_command)

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed

## Files to Create/Modify
- `apps/mobile/package.json`
- `apps/mobile/pnpm-lock.yaml`
- `apps/mobile/.npmrc`
- `apps/mobile/app.config.ts`
- `apps/mobile/tsconfig.json`
- `apps/mobile/babel.config.js`
- `apps/mobile/eslint.config.js`
- `apps/mobile/jest.config.js`
- `apps/mobile/.gitignore`
- `apps/mobile/.env.example`
- `apps/mobile/app/_layout.tsx`
- `apps/mobile/app/index.tsx`
- `apps/mobile/app/onboarding.tsx`
- `apps/mobile/app/(drawer)/_layout.tsx`
- `apps/mobile/app/(drawer)/index.tsx`
- `apps/mobile/app/hourly.tsx`
- `apps/mobile/app/daily.tsx`
- `apps/mobile/app/locations.tsx`
- `apps/mobile/app/add-location.tsx`
- `apps/mobile/app/settings.tsx`
- `apps/mobile/src/settings/schema.ts`
- `apps/mobile/src/settings/schema.test.ts`

## Notes
- Stack thực tế **Expo RN + TypeScript** — KHÔNG Dioxus (bỏ qua `Dioxus.toml`, convention Dioxus trong rust-mobile-guidelines/SKILL.md).
- expo-router (file-based) là **đề xuất của graph** để tránh registry điều hướng chung (mỗi màn = 1 file route) → user duyệt.
- Dependency monetization/push (MAX, Adjust, Firebase, billing, messaging) **không** cài ở đây — thêm ở layer có OQ gate tương ứng.
- Layer 0: worktree chưa có `crates/api` → chỉ chạy phần pnpm; đủ `test_command` sau merge.

## Verification Summary (2026-11-29)
- Builder + dispatcher re-run (worktree): `pnpm --dir apps/mobile install --frozen-lockfile` PASS · `typecheck` PASS · `lint` PASS · `test` PASS (5/5).
- Builder extra: `expo export --platform android` OK (all routes bundled); `expo-doctor` 20/20; `expo config --type introspect` → `ACCESS_BACKGROUND_LOCATION` removed (R-22).
- Review: STRICT PASS round 1 — `.context/review-reports/build-weather-app-layer-0-task-02-round-1-review.md` (5 MINOR, không chặn).

## Residual Risk
- **Emulator dev build chưa chạy** (máy không có AVD/device). Chưa xác minh JDK 17 + RN 0.88 và path có khoảng trắng `E:/Weather App` với Gradle/Metro → chạy tay `pnpm --dir apps/mobile exec expo run:android`.
- **`/(drawer)` không render được trong Jest** (react-native-drawer-layout → reanimated `useSharedValue is not a function`); route chỉ được xác nhận qua bundle. Test drawer ở layer sau cần reanimated mock/jest setup.
- `app/index.tsx` và `app/(drawer)/index.tsx` cùng resolve `/` — cold start mở `app/index.tsx`; task startup-gate phải đổi thành `<Redirect>` hoặc đổi tên route.
- `babel-preset-expo` chỉ resolve nhờ hoisting → thêm devDependency `~58` hoặc bỏ `babel.config.js` ở task sau.
- `tsconfig` `types: ["jest"]` giới hạn global types — task cần thêm global types phải mở rộng list.
