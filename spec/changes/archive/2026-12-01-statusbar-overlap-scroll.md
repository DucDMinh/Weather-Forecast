---
id: statusbar-overlap-scroll
type: bug
status: done
created: 2026-12-01
---

# Cuộn Home: nội dung chạy dưới thanh trạng thái, chữ đè lên giờ/icon hệ thống

## Yêu cầu
Khi cuộn Home, vùng thanh trạng thái (status bar) phải được che/nền hoá (hoặc nội dung bị cắt dưới safe area) để chữ của app không đè lên giờ và icon hệ thống, ở cả giao diện tối và sáng.

## Bối cảnh / tái hiện (bug)
- Màn/route/role: Home (có thể cả S8/S9 nếu cùng layout).
- Bước tái hiện: mở Home → cuộn xuống giữa trang.
- Expected: status bar đọc được, nội dung app không chồng lên.
- Actual: chữ của các khối ("02/12 · 100% · 3 mm", "Chỉ số UV · 2 · Thấp", "Tầm nhìn 10 km") trượt dưới status bar trong suốt, đè lên giờ và icon.
- Thiết bị: Samsung A51, Expo Go, 2026-12-01. Ghi chú: `.context/review-reports/device-test-2026-12-01.md` (B4).

## Acceptance (bắt buộc)
- [x] Cuộn Home: status bar có nền (theo nền thời tiết/theme) hoặc nội dung bị cắt ở safe area top — không chữ nào đè lên icon hệ thống
- [x] Giữ được nền gradient thời tiết tràn lên status bar khi ở đầu trang (nếu design-spec yêu cầu)
- [x] Kiểm cả giao diện Tối và Sáng (ảnh)

## Ghi chú
- Ref: design-spec nền + safe area, `apps/mobile/src/features/home/LocationPage.tsx` / `HomeScreen.tsx`.
- **Quyết định user 2026-12-01:** S11 (NoLocationView) chưa chụp trên máy (cần xoá 3 vị trí của user) → ghi residual risk, user tự kiểm sau.
- **Close-out 2026-12-01:** Home PASS trên máy (Tối/Sáng, 411/360 dp); S11 NoLocationView chưa chụp — residual risk user chấp nhận (render test bảo vệ).
