# Ảnh nền theo thời tiết (user cung cấp)

Thư mục này chứa 4 ảnh nền bundled cho app, mỗi ảnh ứng với 1 biến thể thời tiết.
Ảnh dùng chung cho cả light/dark; khác theme bằng lớp phủ (scrim/tint) trong code.

## File cần đặt

| Biến thể | Tên file | Dùng khi |
|---|---|---|
| Nắng / ít mây ban ngày | `sun.jpg` | `backdropFor` trả `sun` |
| Mưa / giông / tuyết | `rain.jpg` | `backdropFor` trả `rain` |
| Âm u / sương mù ban ngày | `overcast.jpg` | `backdropFor` trả `overcast` |
| Ban đêm (không giáng thuỷ) | `night.jpg` | `backdropFor` trả `night` |

- Cả 4 file **cùng một phần mở rộng**: `.jpg` (quality 84) — đã chuẩn hoá 1080×2340, cắt watermark góc dưới.
- Tên file viết thường, đúng như bảng (không thêm hậu tố `-light`/`-dark`).

## Yêu cầu kỹ thuật

- Kích thước khuyến nghị: **1080 × 2340** (dọc 9:19.5), ảnh sẽ được cover toàn màn hình.
- Dung lượng: **≤ 500 KB/ảnh** (tổng ≤ 2 MB) để không phình APK.
- Ảnh tối/trung tính ở vùng chứa chữ (header, hero) để lớp scrim bảo đảm tương phản ≥ 4.5:1.
- Tránh chi tiết rối ở 1/3 trên (header) và vùng hero nhiệt độ; ưu tiên bố cục thoáng, ít chủ thể ở giữa.
- Không dùng ảnh có watermark/logo bên thứ ba. Ảnh do chủ dự án cung cấp (first-party).

## Ghi nguồn

Ảnh do chủ dự án cung cấp, tạo bằng Gemini (AI-generated) ngày 2026-12-04; đã cắt watermark góc dưới + nén JPG 1080×2340 (quality 84). Ảnh gốc PNG lưu ngoài repo (thư mục tạm của phiên làm việc).

| File | Nguồn | Giấy phép |
|---|---|---|
| sun | User cung cấp (Gemini-generated) | First-party (user-provided) |
| rain | User cung cấp (Gemini-generated) | First-party (user-provided) |
| overcast | User cung cấp (Gemini-generated) | First-party (user-provided) |
| night | User cung cấp (Gemini-generated) | First-party (user-provided) |
