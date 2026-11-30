# Spec Changelog

> Mỗi lần đổi `SPECIFICATIONS.md` → thêm 1 dòng. Version scheme: `docs/SPEC_VERSIONING.md`.

| Version | Ngày | Loại | Thay đổi | Scope sinh |
|---|---|---|---|---|
| 1.1.3 | 2026-11-30 | patch (mid-build) | R-30 thêm nhánh lỗi server (429/5xx) + có cache → hiện cache + banner "Không thể cập nhật — dữ liệu lúc HH:MM" (decision #16); R-31 độ cũ tính theo `fetched_at` của server, kể cả bản `stale` (decision #17) — user duyệt checkpoint Layer 2; delta `spec/updates/2026-11-30-r30-r31-banner-staleness.md` | — (initial build chưa xong; scope sinh ở 5h) |
| 1.1.2 | 2026-11-29 | patch (mid-build) | R-70 Env backend bổ sung `GEONAMES_PATH` (bắt buộc), `WEATHER_PROVIDER` (`fixture`\|`owm`, mặc định `fixture`), `BIND_ADDR` (mặc định `0.0.0.0`), `PORT` (mặc định `8080`) — user duyệt checkpoint Layer 0 (decisions #1, #2); delta `spec/updates/2026-11-29-r70-backend-env.md` | — (initial build chưa xong; scope sinh ở 5h) |
| 1.1.1 | 2026-11-29 | patch (pre-build) | User chốt ở checkpoint tokens: R-28 thêm nền âm u/sương mù (4 biến thể); R-23 VIP "Gói của bạn"; R-20 °F mặc định khi vùng máy US | — (pre-build) |
| 1.1.0 | 2026-11-29 | minor (additive, pre-build) | Amendment từ mẫu design đã duyệt: +R-25 menu ngăn kéo (Đánh giá/Chia sẻ), +R-26 chi tiết theo giờ, +R-27 chi tiết theo ngày, +R-28 giao diện tối/sáng + nền theo thời tiết; R-21 thứ tự khối + link "Thêm"; R-23 ngôn ngữ "Tự động", Giao diện, ngày YYYY/MM/DD; R-43 noInterstitial +Đánh giá/Chia sẻ; R-00, R-20, map phase. Sau validator round-1: R-42 never-when external-activity, R-21 cao/thấp + vị trí khối alerts + AC thứ tự, R-20/R-23 `auto` + resolver locale, R-25 tách phase, R-02 giữ field + `zh`→`zh_cn`, R-27 map buổi/`summary`, R-28 điểm đo tương phản | — (pre-build) |
| 1.0.0 | 2026-11-28 | initial | Spec khởi tạo từ design doc approved (`docs/specs/2026-11-28-weather-app-design.md`), R-00…R-72 (sau validator round-1: +R-00, `rate_limited`, OQ#7–9) | — |
