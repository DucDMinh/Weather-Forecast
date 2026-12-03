# Task 01: Hiển thị thông báo đẩy khi app đang mở tiền cảnh (CR-012, gap L13-k)

## Type
bug

## Classification / Risk
- Work item type: BUG
- Bug severity: medium (mất thông báo lúc app đang mở, không crash, không hỏng dữ liệu)
- Feature change type: n/a
- Scope: APP_ROOT_PUSH
- Root cause category: Missing foreground FCM message listener and local notification presentation
- Expected review level: NORMAL (touching root layout + push client; no API/schema/auth/billing change)
- Blast radius: `apps/mobile/src/push/nativeSdks.ts`, `apps/mobile/src/push/push.ts`, `apps/mobile/src/push/foreground.ts`, `apps/mobile/src/push/foreground.test.ts`, `apps/mobile/app/_layout.tsx`
- Doc impact: `docs/changes/TECHNICAL_REQUIREMENT_GAPS.md` (cập nhật L13-k: xong code/unit test, còn kiểm máy thật A515F), `spec/test-scope/current.json` (trigger: bug-fix)
- Decision impact: không (tuân thủ Decision 63: không mở hộp thoại xin quyền, không tự bật thông báo)

## Phase
1

## Root cause (đã xác minh)
- Logcat A515F 2026-12-03: `17:00:33.334 RNFirebaseMsgReceiver: broadcast received for message` khi `MainActivity` đang resumed (`17:00:18` -> `17:00:40`).
- `ReactNativeFirebaseMessagingReceiver.java:60-63` khi `SharedUtils.isAppInForeground(context)` trả true chỉ phát event JS (`messaging_message_received` -> `onMessage`) và return mà không tự hiển thị notification hệ thống.
- `apps/mobile/src` và `apps/mobile/app` chưa đăng ký `onMessage` từ `@react-native-firebase/messaging` và chưa cấu hình `expo-notifications` `setNotificationHandler` + `scheduleNotificationAsync({ trigger: null })`.
- Merged AndroidManifest (`processDebugMainManifest`): `ReactNativeFirebaseMessagingService` (priority mặc định 0) thắng `ExpoFirebaseMessagingService` (priority -1), nên RNFB nhận FCM message ở cả nền lẫn tiền cảnh.

## Fix (thiết kế)
1. Tách helper `loadNativePushSdks()` ở `apps/mobile/src/push/nativeSdks.ts` (kiểm `TurboModuleRegistry` + Firebase `[DEFAULT]` app + lazy require RNFB app/messaging & `expo-notifications`) để `push.ts` và `foreground.ts` dùng chung, không lặp logic.
2. Tạo `apps/mobile/src/push/foreground.ts`:
   - `extractForegroundNotification(message)`: lấy `title`/`body` từ `message.notification` (fallback `message.data`), bỏ qua nếu cả hai đều trống.
   - `registerForegroundPushHandler(platform = loadNativeForegroundPlatform())`:
     - Không có native platform (Expo Go / test chưa mock / thiếu Firebase) -> no-op, trả về `() => void`.
     - Cấu hình `setNotificationHandler` (`shouldShowBanner: true`, `shouldShowList: true`, `shouldPlaySound: true`, `shouldSetBadge: false`).
     - Đăng ký `onMessage`: nhận message tiền cảnh có nội dung -> gọi `scheduleNotificationAsync({ content: { title, body, data }, trigger: null })`; lỗi presentation chỉ `console.warn`, không crash.
     - Cleanup: huỷ listener `onMessage` và reset handler (`setNotificationHandler(null)`).
   - `useForegroundPush()`: mount `registerForegroundPushHandler()` trong `useEffect` tại `AppShell` (`apps/mobile/app/_layout.tsx`).
3. Không gọi `requestPermissionsAsync`, không đụng `notificationsEnabled` (Decision 63).

## Acceptance Criteria
- [ ] App đang mở: push đến thì thông báo hiện trên thanh thông báo (kiểm trên A515F — manual).
- [ ] App ở nền: vẫn hiện đúng 1 thông báo, không trùng (kiểm trên A515F — manual; `onMessage` của RNFB chỉ bắn ở foreground).
- [x] Có unit test cho phần nhận message ở tiền cảnh (`foreground.test.ts`) + mount ở root (`_layout.tsx`).
- [x] Không tự mở hộp thoại xin quyền, không tự bật thông báo (Decision 63).

## Verification Plan
- TDD: viết `apps/mobile/src/push/foreground.test.ts` trước khi sửa, chạy Jest để thấy FAIL (`Cannot find module './foreground'`).
- Sau khi sửa:
  - `pnpm --dir apps/mobile typecheck`
  - `pnpm --dir apps/mobile lint`
  - `pnpm --dir apps/mobile test`

## Verification summary
- TDD red: `pnpm --dir apps/mobile test -- src/push/foreground.test.ts` -> FAIL (`Cannot find module './foreground'`).
- Sau khi sửa:
  - `pnpm --dir apps/mobile typecheck`: PASS (exit 0)
  - `pnpm --dir apps/mobile lint`: PASS (exit 0)
  - `pnpm --dir apps/mobile test`: PASS (61 suites, 1208/1208 tests)
  - Reviewer round 1 STRICT PASS: `.context/review-reports/bug-push-foreground-not-shown-phase-1-task-01-round-1-review.md` (0 CRITICAL, 0 MAJOR, 2 MINOR).

## Repro Verification
- Unit tests chứng minh: khi `onMessage` nhận payload có `notification: { title, body }` ở tiền cảnh, `setNotificationHandler` được cài đặt với `shouldShowBanner: true, shouldShowList: true` và `scheduleNotificationAsync` được gọi với `trigger: null` đúng `title`/`body`/`data`; message rỗng bị bỏ qua; cleanup huỷ listener; không gọi `requestPermissionsAsync` hay đổi `notificationsEnabled`; no-op an toàn khi thiếu native module.
- Kiểm máy thật (A515F) là manual check (không tự xoá `last_summary_date` trong `weather-pg` khi chưa hỏi user).

## Retry / Error Memory
- Attempt 1: PASS (lỗi TS2339 đầu tiên trong test vì `@testing-library/react-native` v14 `render` trả `Promise` -> sửa `await render`/`await unmount`, sau đó PASS toàn bộ).

## Residual risk
- Kiểm chứng trực tiếp trên máy thật Samsung SM-A515F (banner tiền cảnh + không trùng khi ở nền) chưa chạy trong session tự động; khi thử lại tóm tắt trong cùng ngày cần hỏi user trước khi xoá `last_summary_date` ở `weather-pg`.
- 2 MINOR từ review: `loadNativePushSdks` giả định `expo-notifications` luôn có mặt khi RNFB có mặt (đúng với `app.config.ts:54`); test `useForegroundPush` no-op kiểm tra mount/unmount không ném lỗi thay vì spy `TurboModuleRegistry.get`.

## Doc / Decision Impact
- Không đổi requirement spec (`SPECIFICATIONS.md` R-09, R-61 giữ nguyên).
- Cập nhật `docs/changes/TECHNICAL_REQUIREMENT_GAPS.md` (L13-k), `.context/progress.json`, `spec/changes/BACKLOG.md`, `spec/test-scope/current.json` (scopeVersion 9, trigger: bug-fix).
