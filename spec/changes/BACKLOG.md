# BACKLOG — Yêu cầu & bug hậu-build (auto-intake)

> Khi build xong hết layer lần đầu (`mode: maintenance`), **mọi yêu cầu/bug user gửi qua chat
> được agent TỰ ĐỘNG ghi vào đây + tạo change doc** — user KHÔNG cần tạo file tay.
> User chỉ cần gõ `/change` (hoặc `/change <slug>`) → agent xử lý → cập nhật tracking.

## Bảng tracking

| ID | Tiêu đề | Loại | Trạng thái | Change file | Tạo | Xong |
|----|---------|------|-----------|-------------|-----|------|
| CR-001 | Card trăng: hiển thị rõ khi trong ngày trăng không mọc/không lặn | feature (MODIFY) | done | `spec/changes/archive/2026-12-01-moon-no-rise-display.md` | 2026-12-01 | 2026-12-01 |
| CR-002 | Giờ 12h: nhãn dải "Dự báo theo giờ" ở Home tràn và dính nhau | bug | done | `spec/changes/archive/2026-12-01-hourly-12h-label-overflow.md` | 2026-12-01 | 2026-12-01 |
| CR-003 | Giờ 12h: ký hiệu sáng/chiều không thống nhất giữa các khối (AM/PM vs CH/午後), header ngắt dòng | bug | done | `spec/changes/archive/2026-12-01-12h-ampm-inconsistent.md` | 2026-12-01 | 2026-12-01 |
| CR-004 | Dự báo theo ngày (Home) cắt chữ nhãn ngày và mô tả thời tiết | bug | done | `spec/changes/archive/2026-12-01-daily-list-truncation.md` | 2026-12-01 | 2026-12-01 |
| CR-005 | Cuộn Home: nội dung chạy dưới thanh trạng thái, chữ đè lên giờ/icon | bug | done | `spec/changes/archive/2026-12-01-statusbar-overlap-scroll.md` | 2026-12-01 | 2026-12-01 |
| CR-006 | docs/DEMO.md: hướng dẫn thử banner "Không thể cập nhật" sai cách tái hiện | bug (doc) | done | `spec/changes/archive/2026-12-01-demo-server-error-instruction.md` | 2026-12-01 | 2026-12-01 |
| CR-007 | Dải theo giờ: nhãn "Bây giờ" xuống 2 dòng ở 360 dp làm cột now lệch dọc (lỗi đã biết từ CR-002) | bug | done | `spec/changes/archive/2026-12-01-hourly-now-label-360dp.md` | 2026-12-01 | 2026-12-01 |
| CR-008 | Lệnh `pnpm dev` ở root chạy cả backend + app (script kiểu Node.js) | feature (ADDITIVE) | done | `spec/changes/archive/2026-12-01-root-dev-script.md` | 2026-12-01 | 2026-12-01 |
| CR-009 | Backend luôn lấy thời tiết thật (OWM), bỏ chế độ demo fixture khi chạy (từ bug Cầu Giấy hiện 0 °C) | feature (MODIFY) | done | `spec/changes/archive/2026-12-02-backend-real-weather-only.md` | 2026-12-02 | 2026-12-02 |
| CR-010 | Billing backend: `/v1/me` re-query Play không backoff (treo tới 16 s) + `/v1/billing/verify`, `/v1/me` không rate limit (M1/M2 review độc lập L8-T01) | bug (+spec delta R-04/R-70) | done | `spec/changes/archive/2026-12-02-billing-play-requery-ratelimit.md` | 2026-12-02 | 2026-12-02 |
| CR-011 | `firstPurchase` của `/v1/billing/verify` phải theo INSTALL (không theo token) để `Aj_Purchase` chỉ bắn 1 lần (R-46) | bug (+spec clarify R-46/R-07) | done | `spec/changes/archive/2026-12-02-first-purchase-per-install.md` | 2026-12-02 | 2026-12-02 |
| CR-012 | **[ƯU TIÊN 1]** Thông báo đẩy đến lúc app đang mở thì không hiện (L13-k) | bug | done | `spec/changes/archive/2026-12-03-push-foreground-not-shown.md` | 2026-12-03 | 2026-12-03 |
| CR-013 | **[ƯU TIÊN 1]** Giờ tóm tắt chỉ chọn được theo bước 30 phút, trái design-spec (L13-l) | bug | done | `spec/changes/archive/2026-12-03-summary-time-picker.md` | 2026-12-03 | 2026-12-03 |
| CR-014 | Ảnh nền theo thời tiết (4 biến thể, user cung cấp) + card/header hiệu ứng kính trên Home & chi tiết giờ/ngày | feature (MODIFY) | in_progress | `spec/changes/2026-12-04-weather-photo-backdrop-glass.md` | 2026-12-04 | |

> **Thứ tự cho session sau (user yêu cầu 2026-12-03):** làm CR-012 và CR-013 trước mọi việc khác (kể cả mở Layer 14).

## Quy tắc tracking

- **Trạng thái:** `pending` (chưa xử lý) · `in_progress` (đang xử lý) · `done` (xong, change file đã archive) · `blocked` (kẹt, cần user).
- **Agent intake (tự động, khi user chat yêu cầu/bug trong maintenance mode):**
  1. Tạo change doc `spec/changes/YYYY-MM-DD-<slug>.md` (copy `_TEMPLATE.md`, điền yêu cầu + acceptance từ lời user — thiếu thông tin thì hỏi ngắn 1 lần, KHÔNG bịa).
  2. Thêm 1 dòng vào bảng trên với trạng thái `pending`.
  3. Báo user: "✅ Đã ghi vào backlog: <tiêu đề> — gõ `/change` (hoặc `/change <slug>`) để xử lý." **KHÔNG code ngay.**
- **Agent xử lý change (`/change`):** khi change được xử lý xong (status `done` + chuyển `archive/`) → cập nhật hàng tương ứng: `in_progress` (khi bắt đầu) → `done` + ngày xong. `blocked` khi cần user quyết định.
- **Duy nhất 1 nguồn:** mỗi dòng = 1 change doc ở `spec/changes/`. Không xoá dòng đã `done` (giữ lịch sử), chỉ cập nhật trạng thái.
- **`/change --list`:** liệt kê các dòng chưa `done` từ bảng này (kèm slug để chạy `/change <slug>`).