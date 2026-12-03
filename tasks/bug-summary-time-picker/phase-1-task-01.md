# Task 01: Đổi giờ tóm tắt sang hộp chọn giờ Android chuẩn theo phút (CR-013, gap L13-l)

## Type
bug

## Classification / Risk
- Work item type: BUG
- Bug severity: medium (không chọn được giờ tuỳ ý theo phút, sai design-spec S6/S6a)
- Feature change type: n/a
- Scope: SINGLE_SURFACE (Settings -> Notifications -> Summary time) + shared `useSheetOpenSignal`
- Root cause category: UI control sai spec (dùng danh sách bước 30 phút thay vì `@react-native-community/datetimepicker`)
- Expected review level: NORMAL (touching `NotificationSettings.tsx` + `useSheetOpenSignal` extracted from `OptionSheet.tsx`; no API/schema/auth/billing change)
- Blast radius: `apps/mobile/src/ui/useSheetOpenSignal.ts`, `apps/mobile/src/ui/OptionSheet.tsx`, `apps/mobile/src/features/settings/NotificationSettings.tsx`, `apps/mobile/src/features/settings/NotificationSettings.test.tsx`
- Doc impact: `docs/changes/TECHNICAL_REQUIREMENT_GAPS.md` (cập nhật L13-l: xong code/unit test, còn kiểm máy thật A515F), `spec/test-scope/current.json` (trigger: bug-fix)
- Decision impact: không (khớp `.context/design-spec.md:472`, `tasks/weather-app/layer-12-task-03.md:23`, R-23, R-44, OQ-D7)

## Phase
1

## Root cause (đã xác minh)
- `apps/mobile/src/features/settings/NotificationSettings.tsx:23-24,232-262` dùng `SUMMARY_TIME_STEP_MINUTES = 30` và `OptionSheet` liệt kê 48 mốc cách nhau 30 phút, khiến người dùng không chọn được phút tuỳ ý (vd `07:15`, `17:12`).
- Trái `.context/design-spec.md:472` ("Time picker: dialog Android chuẩn (`@react-native-community/datetimepicker`), cũng tính là 'sheet mở' cho R-44") và `tasks/weather-app/layer-12-task-03.md:23`.
- `@react-native-community/datetimepicker` (`9.2.1`) đã cài và khai báo plugin ở `apps/mobile/app.config.ts:45` trước lần build 2026-12-03.

## Fix (thiết kế)
1. Tách `useSheetOpenSignal(visible, onOpenChange)` ra `apps/mobile/src/ui/useSheetOpenSignal.ts` để `OptionSheet.tsx` và `NotificationSettings.tsx` dùng chung tín hiệu `useUiStore.getState().setSheetOpen(...)` (R-44, không lặp logic).
2. Trong `NotificationSettings.tsx`:
   - Bỏ `SUMMARY_TIME_STEP_MINUTES`, `summaryTimeOptions`, `minutesToHhmm`, và `OptionSheet` khỏi `SummaryTimeButton`.
   - Khi bấm nút giờ tóm tắt (`settings-summary-time`): lưu `pickerValue = hhmmToDate(summaryTime)` vào state (giữ `valueTimestamp` ổn định khi dialog mở) và bật `pickerVisible = true`, qua `useSheetOpenSignal(pickerVisible)` bật `sheetOpen = true`.
   - Render `<DateTimePicker mode="time" value={pickerValue} is24Hour={timeFormat === '24h'} onChange={handlePickerChange} onError={handlePickerError} testID="settings-summary-time-picker" />` khi `pickerVisible`.
   - `event.type === 'set'` có `selectedDate` -> đóng picker, lưu `HH:mm` vào `useSettingsStore.setSummaryTime` (cập nhật nhãn nút ngay và `usePushSync` tự gửi lại `PUT /v1/push` khi bật thông báo).
   - `event.type === 'dismissed'` / `neutralButtonPressed` / `onError` / `!enabled` -> đóng picker, giữ nguyên giờ cũ, reset `sheetOpen = false`.

## Acceptance Criteria
- [ ] Kiểm trên A515F: bấm hàng giờ tóm tắt mở hộp chọn giờ Android, chọn được mọi phút theo 12h/24h (manual check).
- [x] Bấm nút giờ mở `@react-native-community/datetimepicker` (`mode="time"`, `is24Hour` theo `timeFormat`), chọn được mọi phút (vd `17:12`, `07:15`).
- [x] Chọn giờ -> lưu `HH:mm`, nút cập nhật ngay, `usePushSync` nhận thay đổi và gửi lại đăng ký push; huỷ -> giữ giờ cũ.
- [x] Hàng giờ vẫn disabled khi tóm tắt hoặc công tắc tổng tắt (OQ-D7); hộp chọn giờ cập nhật `useUiStore.sheetOpen` cho R-44 (design-spec S6a).

## Verification Plan
- TDD: cập nhật `apps/mobile/src/features/settings/NotificationSettings.test.tsx` cho hành vi time picker trước khi sửa, chạy Jest để thấy FAIL.
- Sau khi sửa:
  - `pnpm --dir apps/mobile typecheck`
  - `pnpm --dir apps/mobile lint`
  - `pnpm --dir apps/mobile test`

## Repro Verification
- Unit tests chứng minh: bấm `settings-summary-time` mở `settings-summary-time-picker` (`mode="time"`, `value` đúng giờ/phút đang lưu, `is24Hour: true/false` theo `timeFormat`, `sheetOpen === true`); chọn phút lẻ (`17:12`) cập nhật `summaryTime = '17:12'`, cập nhật nhãn nút, `sheetOpen === false`; huỷ (`dismissed`) giữ giờ cũ và `sheetOpen === false`; disabled khi tắt tóm tắt / tắt tổng; thay đổi `summaryTime` tới `'17:12'` kích hoạt `usePushSync` gửi lại `PUT /v1/push`.

## Retry / Error Memory
- Attempt 1: PASS ngay (review NORMAL round 1, không FAIL).

## Verification Summary (2026-12-03)
- `pnpm --dir apps/mobile typecheck` → PASS (0 lỗi).
- `pnpm --dir apps/mobile lint` → PASS (sạch).
- `pnpm --dir apps/mobile test` → PASS (61 suite / 1210 test; `NotificationSettings.test.tsx` phủ mở picker, chọn 17:12, dismiss, 12h, lỗi/unmount, disabled).
- Review: NORMAL PASS — `.context/review-reports/bug-summary-time-picker-phase-1-task-01-round-1-review.md` (0 CRITICAL/MAJOR; 3 MINOR không chặn: file >300 dòng, setState trong render khi row bị disable, iOS inline spinner ngoài scope).
- Repro: automated PASS (bug "chỉ chọn bước 30 phút" không còn — `DateTimePicker mode="time"` cho mọi phút).

## Residual Risk
- Chưa chạy trên SM-A515F (mở dialog, chọn phút lẻ, huỷ) — user kiểm khi chạy dev build.
- iOS: `DateTimePicker` render inline spinner thay dialog; design-spec/AC chỉ yêu cầu Android.

## Doc / Decision Impact
- Không đổi requirement spec (`SPECIFICATIONS.md` R-23, R-09 giữ nguyên) và không đổi `.context/design-spec.md` (đã đúng spec sẵn).
- ĐÃ CẬP NHẬT: `docs/changes/TECHNICAL_REQUIREMENT_GAPS.md` (L13-l đóng), `.context/progress.json`, `spec/changes/BACKLOG.md` (done), change file archive `spec/changes/archive/2026-12-03-summary-time-picker.md`, `spec/test-scope/current.json` (scopeVersion 10, trigger: bug-fix).
