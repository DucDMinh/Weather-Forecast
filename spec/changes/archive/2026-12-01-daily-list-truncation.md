---
id: daily-list-truncation
type: bug
status: done
created: 2026-12-01
---

# Dự báo theo ngày (Home) cắt chữ nhãn ngày và mô tả thời tiết

## Yêu cầu
Hàng trong khối "Dự báo theo ngày" ở Home phải hiển thị đủ nhãn ngày (vd "Hôm nay") và mô tả thời tiết đọc được (xuống dòng hoặc bố cục lại), không cắt "…" ở cỡ chữ mặc định.

## Bối cảnh / tái hiện (bug)
- Màn/route/role: Home, khối "Dự báo theo ngày" (DailyList).
- Bước tái hiện: mở Home với dữ liệu OWM thật (vi), cỡ chữ hệ thống mặc định; đổi sang tiếng Nga.
- Expected: "Hôm nay", "bầu trời quang đãng", "Сегодня", "облачно с прояснениями", "небольшой дождь" đọc được đầy đủ.
- Actual: vi "Hôm …", "bầu trời quang …"; ru "Сего…", "облачно с про…", "небольшой д…".
- Thiết bị: Samsung A51 (~411 dp — trên 360 dp sẽ nặng hơn), Expo Go, 2026-12-01. Ghi chú: `.context/review-reports/device-test-2026-12-01.md` (B3).

## Acceptance (bắt buộc)
- [x] Nhãn ngày (cột trái) không bị cắt ở vi/ru/pt/es/id (vd cột co giãn, rút gọn có chủ đích, hoặc xuống dòng)
- [x] Mô tả thời tiết dài cho phép xuống dòng (tối đa 2 dòng) thay vì cắt 1 dòng, không đẩy cột nhiệt độ
- [x] Kiểm trên màn ~360 dp với vi và ru (bằng chứng ảnh) + test render với chuỗi dài

## Ghi chú
- S9 (thanh tab ngày) đang hiển thị đủ "Hôm nay" — chỉ khối Home bị.
- Ref: R-21, design-spec khối theo ngày, `apps/mobile/src/features/home/DailyList.tsx`.
- **Quyết định user 2026-12-01 (sau device verify #2):** hàng 2 tầng (trên: ngày · icon · cao/thấp; dưới: mô tả + mưa trải ngang). 4 cột không đủ chỗ ở 360 dp (ru/vi ngắt giữa từ). design-spec §4.6 cập nhật.
