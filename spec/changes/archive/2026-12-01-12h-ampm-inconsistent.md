---
id: 12h-ampm-inconsistent
type: bug
status: done
created: 2026-12-01
---

# Giờ 12h: ký hiệu sáng/chiều không thống nhất giữa các khối

## Yêu cầu
Ở chế độ 12 giờ, mọi chỗ hiển thị giờ dùng cùng một cách ghi buổi theo ngôn ngữ app (vd vi "SA/CH", ja "午前/午後", en "AM/PM"), và header Home không ngắt dòng giữa từ.

## Bối cảnh / tái hiện (bug)
- Màn/route/role: Home (header, Mặt trời & Mặt trăng), dải theo giờ, có thể S8/S9.
- Bước tái hiện: Cài đặt → Định dạng giờ → 12 giờ → về Home (vi hoặc ja).
- Expected: cùng một dạng buổi theo ngôn ngữ app ở header, dải theo giờ, bình minh/hoàng hôn/trăng.
- Actual: header "T3, 01/12/2026 · 2:21 PM · Cập nhật lúc 2:17 PM" và bình minh "5:56 AM", hoàng hôn "5:28 PM", trăng lặn "11:57 AM" dùng AM/PM tiếng Anh; dải theo giờ dùng "CH" (vi) / "午後" (ja). Header 12h xuống dòng; ja ngắt giữa từ "更新" ("2:22 PMに更 / 新").
- Thiết bị: Samsung A51, Expo Go, 2026-12-01. Ghi chú: `.context/review-reports/device-test-2026-12-01.md` (B2).

## Acceptance (bắt buộc)
- [x] 12h: header Home, dải theo giờ, bình minh/hoàng hôn/trăng mọc/trăng lặn, S8, S9 dùng cùng helper format giờ theo ngôn ngữ app (vi, en, ja, ru, hi…)
- [x] Header Home ở 12h không ngắt dòng giữa từ (ja "更新", vi "Cập nhật lúc")
- [x] Test unit helper format giờ 12h cho vi/en/ja + test render ít nhất 1 khối dùng helper

## Ghi chú
- Liên quan CR-002 (nhãn 12h tràn ở dải theo giờ).
- Ref: decision #29 (helper format dùng chung ở `@/weather/format`), R-21.
- **Quyết định user 2026-12-01 (resume):** vị trí buổi theo chuẩn ngôn ngữ qua template i18n (ja "午後3:00", ngôn ngữ khác "3:00 CH"). Gộp với CR-002 thành work item `bug-12h-time-format`. Root cause: `apps/mobile/src/weather/format.ts:42` `formatTime` hardcode AM/PM; shared helper (~7 chỗ dùng) → review STRICT.
