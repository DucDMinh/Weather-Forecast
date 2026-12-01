---
id: hourly-12h-label-overflow
type: bug
status: done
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
- [x] 12h: nhãn dải theo giờ không tràn/chồng sang cột khác ở vi, en, ja, ru, hi (màn ~360 dp và ~411 dp)
- [x] 24h giữ nguyên như hiện tại
- [x] Test render (12h, ít nhất vi + ja) kiểm nhãn có dạng rút gọn/xuống dòng theo cách đã chọn

## Ghi chú
- Liên quan CR-003 (12h không thống nhất AM/PM) — cùng vùng format giờ, có thể làm chung nếu cùng root cause.
- Ref: R-21 (khối Home), design-spec khối theo giờ, `apps/mobile/src/features/home/HourlyStrip.tsx`.
- **Quyết định user 2026-12-01 (resume):** nhãn 12h dải theo giờ dạng GỌN — mốc tròn giờ bỏ ":00" (vi "3 CH", en "3 PM", ja "午後3時"); S8 giữ dạng đầy đủ. Gộp với CR-003 thành work item `bug-12h-time-format` (T1 helper → T2 nhãn dải → T3 header). Root cause tràn (adjustsFontSizeToFit không co trên Android) phải điều tra trước khi sửa.
- **Quyết định user 2026-12-01 (sau device verify #2):** đổi sang nhãn 2 dòng (giờ / buổi) — adjustsFontSizeToFit không co tin cậy trên Android (ja mất "時", hi mất buổi, 360 dp "Bây giờ"→"Bây"). design-spec §4.5 cập nhật.
- **Close-out 2026-12-01:** acceptance "không tràn/chồng ở 360 dp" ĐẠT cho các cột giờ; riêng cột "now" vi 360 dp ("Bây giờ" 2 dòng → lệch dọc) CHƯA đạt — user chấp nhận, chuyển CR-007 (`spec/changes/2026-12-01-hourly-now-label-360dp.md`).
