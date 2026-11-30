# Task 03: Nền tảng native: package ID thật, MAX, Adjust, Firebase (Analytics, Crashlytics, Messaging), In-App Review, Play Billing lib, notifications lib

## Layer
7

## Lane
B

## Mapped from
- L6-T01 cũ (toàn bộ)
- L10-T02 cũ — **chỉ phần cài lib billing** vào `package.json`/lockfile + AC "install frozen + typecheck/lint/test pass" (wrapper chuyển sang layer-8-task-02)
- L13-T04 cũ — **chỉ phần cài lib push** (FCM messaging + notifications) vào `package.json`/lockfile (push client chuyển sang layer-11-task-02; G7 sang layer-13-task-02)
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-40 (chuẩn bị), R-46 (Crashlytics), R-25 (In-App Review), R-70 (secret/gitignore); R-50, R-61 (chỉ phần cài lib billing/push — replan 2026-11-30)

## OQ Gate
**OQ#1** (tên app + Android package) — cần Firebase app + AdMob/MAX app thật

## Description
Đổi package `com.example.weather` → ID đã chốt, tên app; cài SDK RN chính thức: AppLovin MAX, Adjust, @react-native-firebase/app + analytics + crashlytics, In-App Review; config plugin (AdMob App ID qua plugin, google-services.json git-ignored); khai env app trong `.env.example` (chỉ tên); module env typed. Firebase/Crashlytics khởi tạo.

**Gộp thêm (replan 2026-11-30):** cài luôn lib Play Billing (dùng ở layer-8-task-02) và lib push/notifications + Firebase Messaging (dùng ở layer-11-task-02), khai báo trước mọi biến `EXPO_PUBLIC_*` cần về sau (gồm `EXPO_PUBLIC_SUB_*_ID`) trong `.env.example` + `src/config/env.ts`. Mục tiêu: sau Layer 7 không task nào sửa `package.json`/lockfile/`.env.example`. `@react-native-community/datetimepicker` đã có sẵn (dùng ở layer-12-task-03).

## Dependencies
- layer-5 (core đã duyệt)
- layer-6-task-03..05 (policy thuần interstitial/banner/external)
- layer-6-task-02 (paywall triggers)

## Acceptance Criteria
- [ ] `expo prebuild` + dev build Android chạy với package mới; Crashlytics test crash thấy trên console (manual, ghi bằng chứng)
- [ ] Không key/secret nào commit (grep); `google-services.json`, `.env.local` git-ignored
- [ ] `src/config/env.ts` đọc đủ biến `EXPO_PUBLIC_*` (R-70) với kiểm tra thiếu
- [ ] install --frozen-lockfile + typecheck/lint/test pass
- [ ] install frozen + typecheck/lint/test pass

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
- [ ] committed (chỉ khi user duyệt)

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
