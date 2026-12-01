---
id: hourly-12h-label-overflow
type: bug
status: pending
created: 2026-12-01
---

# Giờ 12h: nhãn dải "Dự báo theo giờ" ở Home tràn và dính nhau

## Yêu cầu
Khi định dạng giờ là 12 giờ, nhãn giờ trong dải "Dự báo theo giờ" (Home) phải hiển thị gọn trong từng cột, không tràn sang cột bên cạnh, ở mọi ngôn ngữ.

## Bối cảnh / tái hiện (bug)
- Màn/route/role: Home, khối "Dự báo theo giờ" (HourlyStrip); mọi người dùng.
- Bước tái hiện: Cài đặt → Định dạng giờ → 12 giờ → về Home.
- Expected: mỗi cột 1 nhãn đọc được (vd "3 CH" / "3:00\nCH" / co chữ), cách nhau rõ ràng.
- Actual: vi "Bây giờ3:00 CH4:00 CH5:00 CH6:00 CH7:00 CH" — nhãn rộng hơn cột, chồng/dính nhau; ja "3:00 午後4:00 午後…" tương tự.
- Thiết bị: Samsung A51 (1080×2400, ~411 dp), Expo Go, 2026-12-01. Ảnh/ghi chú: `.context/review-reports/device-test-2026-12-01.md` (B1).

## Acceptance (bắt buộc)
- [ ] 12h: nhãn dải theo giờ không tràn/chồng sang cột khác ở vi, en, ja, ru, hi (màn ~360 dp và ~411 dp)
- [ ] 24h giữ nguyên như hiện tại
- [ ] Test render (12h, ít nhất vi + ja) kiểm nhãn có dạng rút gọn/xuống dòng theo cách đã chọn

## Ghi chú
- Liên quan CR-003 (12h không thống nhất AM/PM) — cùng vùng format giờ, có thể làm chung nếu cùng root cause.
- Ref: R-21 (khối Home), design-spec khối theo giờ, `apps/mobile/src/features/home/HourlyStrip.tsx`.
