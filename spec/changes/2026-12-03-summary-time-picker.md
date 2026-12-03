---
id: summary-time-picker
type: bug
status: pending
created: 2026-12-03
priority: 1 # user 2026-12-03: session sau làm TRƯỚC mọi việc khác
---

# Giờ tóm tắt chỉ chọn được theo bước 30 phút (CR-013, gap L13-l)

## Yêu cầu
Người dùng đặt được giờ tóm tắt tuỳ ý theo phút.

## Bối cảnh / tái hiện (bug)
- Màn/route/role: Cài đặt → Thông báo → giờ tóm tắt.
- Bước tái hiện: bấm hàng giờ tóm tắt.
- Expected: hộp chọn giờ Android chuẩn (`.context/design-spec.md:472`, `tasks/weather-app/layer-12-task-03.md:23`).
- Actual: danh sách cố định cách nhau 30 phút (`features/settings/NotificationSettings.tsx:23-24,246-262`, `SUMMARY_TIME_STEP_MINUTES = 30`).

## Acceptance (bắt buộc)
- [ ] Bấm hàng giờ tóm tắt mở hộp chọn giờ Android (`@react-native-community/datetimepicker`), chọn được mọi phút, theo định dạng 12h/24h của app.
- [ ] Chọn giờ → lưu `HH:mm`, hàng cập nhật ngay, đăng ký push được gửi lại; huỷ → giữ giờ cũ.
- [ ] Hàng giờ vẫn disabled khi tóm tắt tắt (OQ-D7); hộp chọn giờ tính là "sheet mở" cho R-44 (design-spec S6a).
- [ ] Kiểm trên A515F.

## Ghi chú
- Phương án đề xuất (user chưa nêu phương án khác): hộp chọn giờ Android theo design-spec.
- Dependency đã khai ở `apps/mobile/package.json` trước lần build 2026-12-03 nên dự kiến không cần build lại.
- Backend nhận mọi `HH:mm`; không đổi API.
- R-23, R-09.
