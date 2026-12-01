---
id: hourly-now-label-360dp
type: bug
status: pending
created: 2026-12-01
---

# Dải theo giờ (Home): nhãn "Bây giờ" xuống 2 dòng ở màn 360 dp làm cột "now" lệch dọc

## Yêu cầu
Cột "now" của dải "Dự báo theo giờ" luôn thẳng hàng (glyph + nhiệt độ) với các cột giờ ở mọi ngôn ngữ, mọi bề rộng màn (360/411 dp), cả 12h và 24h.

## Bối cảnh / tái hiện (bug)
- Màn: Home, `HourlyStrip`, cột đầu ("Bây giờ"). Phát sinh từ CR-002 (nhãn 12h 2 dòng), user chấp nhận CR-002 kèm lỗi đã biết này (2026-12-01).
- Tái hiện: màn ~360 dp (vd `adb shell wm density 480` trên máy 1080 px), ngôn ngữ vi → Home.
- Expected: "Bây giờ" 1 dòng (tự co như "Сейчас"/"Sekarang"), cột now thẳng hàng.
- Actual (suy từ code + ảnh round 3 cùng bề rộng cột `.context/review-reports/device-2026-12-01-backlog/39-vi-360-daily.png`): nhãn có khoảng trắng giữ 13 sp và xuống 2 dòng ("Bây / giờ"); ở 12h cộng dòng buổi giữ chỗ → khối 3 dòng, glyph/nhiệt lệch xuống ~18 dp; ở 24h "Bây/giờ" 2 dòng cạnh "15:00" 1 dòng cũng lệch.
- Ref: reviewer round 2 `.context/review-reports/bug-12h-time-format-phase-1-task-02-round-2-review.md` (F1 MAJOR, F3–F5 MINOR).

## Acceptance (bắt buộc)
- [ ] Nhãn now luôn 1 dòng, tự co 1 bước (Text đo bề rộng tự nhiên, sàn 9 sp) cho cả nhãn có khoảng trắng; dòng buổi giữ chỗ chỉ ở 12h
- [ ] 360 dp + 411 dp, vi/ru/id, 12h và 24h: top nhiệt độ 6 cột bằng nhau (đo uiautomator) + ảnh
- [ ] F3: bước co dự phòng chỉ chạy khi đã đo xong (không co thừa 1 sp); F5: cỡ chữ gốc lấy từ token `theme.type.label.fontSize`, không số cứng
- [ ] F4: design-spec §4.5 cập nhật theo decision #48 (co chữ 1 bước bằng đo, sàn 9 sp)

## Ghi chú
- Không đổi i18n, không đổi API.
