# Spec delta — 2026-12-04 — weather-photo-backdrop-glass (CR-014)

- **Spec version:** 1.5.2 → **1.6.0** (MINOR; thay đổi requirement R-28, không breaking API/DB).
- **Scope:** CR-014 — ảnh nền theo thời tiết (4 biến thể, user cung cấp) + hiệu ứng kính cho card/header trên Home & chi tiết giờ/ngày.
- **Classification:** MODIFY (thay cơ chế nền gradient hiện tại; giữ map OWM + phạm vi màn).
- **User decisions (2026-12-04):**
  1. 4 ảnh first-party, mỗi biến thể 1 ảnh, dùng chung light/dark; khác theme bằng scrim/tint.
  2. Phạm vi màn: Home + HourlyDetail + DailyDetail; màn khác giữ `bg.app` phẳng.
  3. Kính: card/khối thông tin + header; dùng `expo-blur` + fallback rgba khi blur không hỗ trợ.
  4. Giữ nguyên `backdropFor` (map OWM → sun/rain/overcast/night).

## Thay đổi `SPECIFICATIONS.md`

### R-28 Giao diện & nền theo thời tiết
- Nền 4 biến thể chuyển từ **gradient tự vẽ** sang **ảnh bundled first-party** (4 ảnh, `apps/mobile/assets/backdrops/`), phủ cover full-screen + scrim/tint theo theme.
- Gradient hiện tại giữ làm **fallback** khi ảnh thiếu/không tải được.
- Bổ sung yêu cầu **hiệu ứng kính** cho card/khối thông tin + header trên Home/S8/S9 (`expo-blur` + fallback).
- Giữ nguyên: map OWM → biến thể; crossfade 400 ms; reduce motion; tương phản ≥ 4.5:1 (chữ thường) / ≥ 3:1 (chữ lớn, đồ hoạ).
- AC bổ sung: test ảnh thiếu/lỗi → fallback; test glass fallback; đo tương phản 4 ảnh × 2 theme.

## Thay đổi `.context/design-spec.md`
- §3.0 mới: nguồn/kích thước ảnh, cover full-screen, scrim theo theme, fallback gradient, crossfade/reduce motion, không parallax.
- §3.2: áp dụng ảnh cho Home + S8/S9; gradient chỉ còn fallback.
- §3.4: bảng đo gradient giữ làm fallback; bắt buộc đo lại trên ảnh thật, được tăng alpha scrim theo biến thể.
- §4.1/§4.2: `ScreenHeader` (S8/S9) và `HomeHeader` dùng thanh kính.
- §4.3: `SectionHeader` giữ chữ trực tiếp trên nền (không kính), thêm scrim cục bộ nếu cần.
- §4.4: `Card` thêm biến thể `glass`; §4.4b: token kính đề xuất + component `GlassSurface`.

## Không đổi
- API backend, DB, contract dữ liệu, i18n (không thêm/bớt chuỗi), map `backdropFor`, thứ tự khối Home, a11y roles/labels hiện có.
- Không dùng ảnh bên thứ ba; ảnh do chủ dự án cung cấp.

## Ảnh hưởng / regression risk
- `WeatherBackdrop` (dùng ở 3 màn) — shared UI, cần test crossfade/fallback/reduce-motion.
- `Card`, `HomeHeader`, `ScreenHeader` — shared component, ảnh hưởng nhiều màn; chỉ bật glass trên màn thời tiết, màn khác giữ nguyên.
- Thêm native dependency `expo-blur` → cần build lại dev client Android; APK tăng ~1-2 MB do ảnh.
- Tương phản trên ảnh thật là rủi ro chính; phải đo + chỉnh scrim trước khi đóng CR.

## Asset gate
- Cần đủ 4 file `apps/mobile/assets/backdrops/{sun,rain,overcast,night}.<ext>` trước khi builder chạy task 01.
- Chưa có → task 01 BLOCKED, không tự tạo ảnh thay user.

## Handoff test
- Khi CR PASS: `spec-publisher` sinh `spec/test-scope/current.json` với `specVersion: 1.6.0`, `scopeVersion: 11`, trigger `feature-update`.
