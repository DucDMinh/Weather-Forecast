# Task 01: Nền tảng native monetization: package ID thật, MAX, Adjust, Firebase (Analytics, Crashlytics), In-App Review

## Layer
6

## Type
build (initial)

## Requirements
R-40 (chuẩn bị), R-46 (Crashlytics), R-25 (In-App Review), R-70 (secret/gitignore)

## OQ Gate
**OQ#1** (tên app + Android package) — cần Firebase app + AdMob/MAX app thật

## Description
Đổi package `com.example.weather` → ID đã chốt, tên app; cài SDK RN chính thức: AppLovin MAX, Adjust, @react-native-firebase/app + analytics + crashlytics, In-App Review; config plugin (AdMob App ID qua plugin, google-services.json git-ignored); khai env app trong `.env.example` (chỉ tên); module env typed. Firebase/Crashlytics khởi tạo.

## Dependencies
- layer-4 (demo đã duyệt)
- layer-5-task-05..08 (policy thuần)

## Acceptance Criteria
- [ ] `expo prebuild` + dev build Android chạy với package mới; Crashlytics test crash thấy trên console (manual, ghi bằng chứng)
- [ ] Không key/secret nào commit (grep); `google-services.json`, `.env.local` git-ignored
- [ ] `src/config/env.ts` đọc đủ biến `EXPO_PUBLIC_*` (R-70) với kiểm tra thiếu
- [ ] install --frozen-lockfile + typecheck/lint/test pass

## Verify
- `pnpm --dir apps/mobile install --frozen-lockfile` (install, vì task đổi package.json/lockfile)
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
- `apps/mobile/package.json`
- `apps/mobile/pnpm-lock.yaml`
- `apps/mobile/app.config.ts`
- `apps/mobile/.env.example`
- `apps/mobile/src/config/env.ts`
- `apps/mobile/src/config/env.test.ts`

## Notes
- Key thật copy từ `docs/MONETIZATION_PLAYBOOK.md` (private) vào `apps/mobile/.env.local` bởi user — KHÔNG commit.
- Task duy nhất sửa package.json ở layer này (tránh conflict lockfile).
