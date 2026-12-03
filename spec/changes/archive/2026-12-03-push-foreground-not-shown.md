---
id: push-foreground-not-shown
type: bug
status: done
created: 2026-12-03
priority: 1 # user 2026-12-03: session sau làm TRƯỚC mọi việc khác
---

# Thông báo đẩy đến lúc app đang mở thì không hiện (CR-012, gap L13-k)

## Yêu cầu
Push FCM tới máy khi app đang ở tiền cảnh phải hiện cho người dùng, không bị bỏ âm thầm.

## Bối cảnh / tái hiện (bug)
- Màn/route/role: bất kỳ màn nào, app đang mở; Samsung SM-A515F, Android 13, bản debug build 2026-12-03 16:46.
- Bước tái hiện: bật thông báo, đặt giờ tóm tắt, để app đang mở đúng lúc cron gửi.
- Expected: thấy thông báo.
- Actual: không thấy gì. Backend đã ghi `last_summary_date` (FCM chấp nhận) nên hôm đó không gửi lại.
- Root cause đã xác minh: logcat `17:00:33.334 RNFirebaseMsgReceiver: broadcast received for message` khi `MainActivity` đang resumed; `ReactNativeFirebaseMessagingReceiver.java:60-63` ở tiền cảnh chỉ phát event cho JS; `apps/mobile/src` và `apps/mobile/app` không có `onMessage` lẫn `setNotificationHandler`.

## Acceptance (bắt buộc)
- [ ] App đang mở: push đến thì thông báo hiện trên thanh thông báo (kiểm trên A515F — manual check pending).
- [ ] App ở nền: vẫn hiện đúng 1 thông báo, không trùng (kiểm trên A515F — manual check pending; `onMessage` RNFB chỉ bắn ở tiền cảnh).
- [x] Có unit test cho phần nhận message ở tiền cảnh.
- [x] Không tự mở hộp thoại xin quyền, không tự bật thông báo (Decision 63).

## Ghi chú
- Phương án đề xuất (user chưa nêu phương án khác): app nghe `onMessage` của `@react-native-firebase/messaging` rồi đăng thông báo cục bộ bằng `expo-notifications` + `setNotificationHandler`. Merged manifest: service của RNFB (priority mặc định) thắng service của expo (priority -1).
- Dự kiến chỉ sửa JS, không cần build lại.
- Thử lại tóm tắt trong cùng ngày cần xoá `last_summary_date` trong `weather-pg` — ghi DB của user, phải hỏi trước.
- R-09, R-61.
