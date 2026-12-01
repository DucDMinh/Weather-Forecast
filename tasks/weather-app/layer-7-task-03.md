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
- [x] `expo prebuild` Android chạy với package mới (PASS: manifest `applicationId`/namespace `app.liveweather.android`, label `Live Weather`, meta-data AdMob App ID có mặt). Dev build trên máy: chưa chạy (residual). Crashlytics test crash: **hoãn** (không có `google-services.json`, decision #53).
- [x] Không key/secret nào commit (grep) — ĐẠT (reviewer STRICT r1: giá trị Adjust trong docs cũ là định danh EXPO_PUBLIC đóng vào APK, không phải credential): `.env.local` và `google-services.json` git-ignored (`.gitignore` L28-32); grep tracked: không có hit mới từ task này, nhưng `EXPO_PUBLIC_ADJUST_APP_TOKEN` đã có sẵn trong tracked docs (`SPECIFICATIONS.md`, `.context/brainstorm-log.md`, `docs/specs/2026-11-28-weather-app-design.md`, `tasks/weather-app/layer-8-task-04.md`) — pre-existing, xem Residual risk.
- [x] `src/config/env.ts` đọc đủ biến `EXPO_PUBLIC_*` (R-70 + playbook) với kiểm tra thiếu — `env.test.ts` cover present/missing/empty/trim/Adjust env/SDK key/billing
- [x] install --frozen-lockfile + typecheck/lint/test pass (39 suites, 906 tests PASS)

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

## Chốt cho builder (session chính, 2026-12-01 — OQ#1 đã chốt, decision #53)
- Package `app.liveweather.android`; `name` (nhãn launcher) = "Live Weather"; tên Play Store "Live Weather, Rain & AQI" (chỉ metadata store, không nằm trong code). `slug` giữ nguyên.
- **Firebase TUỲ CHỌN (user chốt: chưa có `google-services.json`, thêm sau):** `app.config.ts` chỉ khai `android.googleServicesFile` + plugin `@react-native-firebase/*` khi file `apps/mobile/google-services.json` tồn tại (`fs.existsSync`). Không có file thì `expo prebuild` vẫn chạy và app không init Firebase. Analytics/Crashlytics no-op. Thêm file sau → build lại là bật, không sửa code. AC "Crashlytics test crash" → **hoãn** tới khi có file (ghi residual).
- **Expo Go vẫn phải chạy được** (user đang thử bằng Expo Go): task này KHÔNG import runtime native SDK nào ở top-level code app (chỉ cài deps + config + `env.ts`). Native module dùng ở L8+ phải lazy/guard.
- Giá trị env thật đã có trong `apps/mobile/.env.local` (git-ignored, session chính chép từ playbook §1.2). AdMob App ID (public) ở `docs/MONETIZATION_PLAYBOOK.md` mục "AdMob App ID", đưa vào app config qua plugin MAX/adapter (đọc từ env hoặc hằng public, theo playbook).
- Dev build thật (`expo run:android`) chưa chạy được trong task này nếu thiếu Android SDK/máy. Builder chạy `expo prebuild --no-install --platform android` (vào thư mục tạm hoặc xoá `android/` sau đó; `apps/mobile/android/` đã git-ignore) để chứng minh config plugin hợp lệ. Dev build trên máy để residual.
- Cài lib theo version tương thích Expo SDK 58 (`npx expo install` / `pnpm --dir apps/mobile exec expo install`). `node-linker=hoisted` giữ nguyên.

## Status (builder, 2026-12-01) — hoàn tất code + verify; chờ review
- Đã cài (pinned, `pnpm add` foreground): `expo-notifications@~58.1.10`, `expo-store-review@~58.0.3`, `react-native-applovin-max@9.6.0`, `react-native-adjust@5.8.2`, `@react-native-firebase/{app,analytics,crashlytics,messaging}@27.2.0`, `react-native-iap@17.6.1`, `react-native-nitro-modules@^0.36.5`, dev `@types/node@26.6.11`.
- Plugin: chỉ thêm plugin đã tồn tại `app.plugin.js`/`plugin/build`: `expo-notifications`, RNFB app/analytics/crashlytics/messaging (gated bằng google-services.json). MAX, Adjust, react-native-iap, expo-store-review **không** có config plugin → không khai báo; wiring native (MAX adapters, Adjust, iap) để L8/L9.
- `plugins/with-admob-app-id.js`: plugin JS riêng ghi AdMob App ID vào manifest (vì `plugins` của ExpoConfig không nhận function).
- `tsconfig.json`: thêm `"node"` vào `types` để `app.config.ts` dùng `fs`/`path`/`__dirname`.

## Verification summary
| Lệnh | Kết quả |
|---|---|
| `pnpm --dir apps/mobile install --frozen-lockfile` | PASS (Done in 10.4s) |
| `pnpm --dir apps/mobile typecheck` | PASS (exit 0) — sau khi thêm node types |
| `pnpm --dir apps/mobile lint` | PASS (exit 0) |
| `pnpm --dir apps/mobile test` | PASS — 39 suites, 906 tests (gồm `src/config/env.test.ts`) |
| `CI=1 expo prebuild --no-install --platform android --clean` | PASS; manifest `applicationId`/namespace `app.liveweather.android`, `android:label="@string/app_name"` = "Live Weather", meta-data `com.google.android.gms.ads.APPLICATION_ID` có mặt. `android/` đã xoá sau khi kiểm tra |
| `expo config --type public` | PASS; name `Live Weather`, package `app.liveweather.android`, `googleServicesFile` vắng (đúng khi chưa có file), `extra.applovinSdkKey` có mặt — **expected** (build-time, không phải EXPO_PUBLIC_), giá trị đã redact, không ghi vào repo |
| Grep tracked files theo giá trị `.env.local` (`git grep -F`) | Không có hit từ code/config mới. `EXPO_PUBLIC_ADJUST_APP_TOKEN` có trong 4 file tracked có sẵn (xem Residual) |

## Residual risk
- **Adjust app token trong tracked docs**: `SPECIFICATIONS.md`, `.context/brainstorm-log.md`, `docs/specs/2026-11-28-weather-app-design.md`, `tasks/weather-app/layer-8-task-04.md` đã chứa giá trị này từ trước (không do task này). Adjust app token thường được nhúng trong APK nên ít nhạy cảm hơn key thật, nhưng vẫn vi phạm nguyên tắc "không copy secret vào tracked files" → cần xoá/che bởi owner/hoặc dispatcher (không sửa trong task này: ngoài scope).
- Dev build trên máy (`expo run:android`) và Crashlytics test crash chưa chạy (không có Android SDK/máy, không có google-services.json). Native libs autolink kể cả khi Firebase plugin bị gate → cần smoke test cold start trên dev build.
- `react-native-iap` (Nitro) và `react-native-applovin-max`/`react-native-adjust` chưa có Expo plugin → wiring native (gradle deps, MAX mediation adapters: Google, Meta, Mintegral, Unity, Liftoff, DT Exchange, Yandex, Bigo, Pangle + Maven repos) **chưa làm**, chuyển L8/L9. Không đoán gradle deps.
- `expo-build-properties` không thêm (chưa cần). Cảnh báo prebuild `expo-system-ui` (userInterfaceStyle) là sẵn có, không do task này.
- Pnpm "Ignored build scripts" (`@firebase/util`, `@parcel/watcher`, `protobufjs`): chưa `approve-builds`; có thể cần nếu runtime lỗi.
- Expo Go: task không import native SDK ở runtime code; chưa chạy Expo Go thực tế.
- Chưa commit / stage (theo chỉ thị).
