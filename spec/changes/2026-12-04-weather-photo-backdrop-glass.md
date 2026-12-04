---
id: weather-photo-backdrop-glass
type: feature
status: pending
created: 2026-12-04
---

# Ảnh nền theo thời tiết + khối thông tin hiệu ứng kính

## Yêu cầu
Thay nền gradient hiện tại (R-28) bằng **ảnh nền** đổi theo tình trạng thời tiết của vị trí đang xem; các khối thông tin (card) và header trên màn thời tiết dùng **hiệu ứng kính** (blur + tint bán trong suốt + viền sáng) để nhìn thấy nền phía sau.

## Quyết định đã chốt (user 2026-12-04)
- Ảnh: **user tự cung cấp** 4 ảnh, mỗi biến thể 1 ảnh dùng chung cho cả light/dark; khác theme bằng lớp phủ (scrim/tint) theo theme. Không dùng ảnh bên thứ ba.
- Vị trí file: `apps/mobile/assets/backdrops/` — 4 file `.jpg` đã có: `sun.jpg`, `rain.jpg`, `overcast.jpg`, `night.jpg` (1080×2340, quality 84, tổng ~523 KB). Xem `apps/mobile/assets/backdrops/README.md`.
- Phạm vi màn: **Home + Chi tiết theo giờ + Chi tiết theo ngày** (đúng phạm vi `WeatherBackdrop` hiện tại). Các màn khác giữ nền phẳng `bg.app`.
- Hiệu ứng kính: **card/khối thông tin + header** (`HomeHeader`, `ScreenHeader` trên màn chi tiết) trên 3 màn thời tiết. `SectionHeader` **không kính** (chữ trực tiếp trên scrim; chỉ thêm scrim cục bộ nếu đo không đạt). Không áp cho `AlertCard`/`StatusBanner`/`BannerSlot`/tab bar/thanh đáy.
- Map mã OWM → biến thể giữ nguyên `backdropFor` (sun/rain/overcast/night) — không đổi logic.
- Ảnh là first-party (user cung cấp) → R-28 câu "không dùng hình minh hoạ bên thứ ba" vẫn đúng tinh thần; spec delta ghi rõ ngoại lệ ảnh do chủ dự án cung cấp.

## Acceptance (bắt buộc)
- [ ] 4 ảnh bundled đúng thư mục/tên; Home + Hourly/Daily detail hiển thị ảnh theo `backdropFor(current)`; ảnh cover toàn màn, không trắng/đen khi cuộn.
- [ ] Chuyển biến thể khi dữ liệu đổi → crossfade 400 ms; reduce motion → đổi tức thì. Ảnh mới fade-in khi `onLoad` trên gradient fallback (không flash trắng/đen, `fadeDuration={0}`). Ảnh lỗi/thiếu → fallback gradient hiện tại (không crash, không màn trắng).
- [ ] Card + header dùng kính: blur + tint theo theme + viền sáng; light/dark đều đọc được; fallback nền bán trong suốt khi blur không khả dụng. Blur thật kiểm trên Android 13/SM-A515F sau khi build lại dev client; nếu chưa build → ghi residual, fallback + test phải PASS.
- [ ] Tương phản: chữ trên nền ảnh ≥ 4.5:1 (chữ thường) / ≥ 3:1 (chữ lớn, đồ hoạ) tại điểm xấu nhất — đo cho **header/hero/section title + chữ trong card kính (nền tint) + tab bar (trên scrim)**, 4 biến thể × 2 theme; có bằng chứng đo (script + bảng).
- [ ] Không hồi quy: thứ tự khối Home, skeleton, RefreshControl, pager, BannerSlot padding, a11y (TalkBack label/role, nút trong kính bấm được, hit target ≥ 44), 9 locale không đổi chuỗi.
- [ ] Jest: cập nhật/thêm test cho map ảnh, fallback ảnh, crossfade/reduce-motion, glass tokens, `GlassSurface` (blur + fallback, mock `expo-blur`), Card/header glass; typecheck + lint sạch.
- [ ] Hiệu năng/bundle: tổng asset ~523 KB (đo thực tế); APK tăng ≤ ~1 MB; cuộn/đổi vị trí không giật trên SM-A515F (hoặc ghi residual nếu chưa chạy máy).
- [ ] Spec delta R-28 + design-spec §3/§4 cập nhật; `spec/test-scope/current.json` sinh lại (scopeVersion 11); `spec/CHANGELOG.md` ghi nhận.
- [ ] Thiết bị thật (SM-A515F): ảnh nền + kính hiển thị đúng, không giật khi cuộn/đổi vị trí (ghi residual risk nếu chưa chạy).

## Ghi chú
- **Ảnh đã nhận 2026-12-04:** `apps/mobile/assets/backdrops/{sun,rain,overcast,night}.jpg` (1080×2340, ~122-138 KB/ảnh, JPG quality 84, tổng 523 KB; đã cắt watermark Gemini góc dưới). Ảnh gốc PNG lưu ngoài repo. Asset gate đã mở.
- **Giấy phép (G-10):** ảnh do Gemini tạo theo yêu cầu user, user cung cấp và xác nhận quyền sử dụng (first-party). Ghi nguồn trong `assets/backdrops/README.md`; nếu sau này thay bằng ảnh ngoài, phải ghi nguồn + giấy phép.
- Hiện trạng: `WeatherBackdrop` (gradient) dùng ở `LocationPage` (Home), `HourlyDetailScreen`, `DailyDetailScreen`; `Card` nền đặc `bg.surface`; chưa có `expo-blur`/`expo-image` trong dependencies.
- Glass cần `expo-blur` (native module) → phải build lại dev client (Android). Phương án B: kính "giả" bằng nền rgba + viền (không blur thật) nếu không muốn thêm native dep — user đã chốt `expo-blur` + fallback (2026-12-04).
- R-28 hiện ghi "Gradient tự vẽ, không dùng hình minh hoạ bên thứ ba"; spec delta thay bằng "ảnh do chủ dự án cung cấp (bundled)" + giữ gradient làm fallback.
