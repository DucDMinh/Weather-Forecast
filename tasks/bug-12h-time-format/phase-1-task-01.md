# Task 01: Thống nhất helper format giờ 12h theo ngôn ngữ app (CR-003)

## Type
bug

## Classification / Risk
- Work item type: BUG
- Bug severity: medium
- Feature change type: n/a
- Scope: SHARED_FOUNDATION
- Root cause category: UI_LOGIC
- Review level expected: STRICT (shared helper `@/weather/format`, ~9 nơi dùng)
- Blast radius: `apps/mobile/src/weather/format.ts` + mọi caller `formatTime`/`formatHourLabel`: HomeHeader, SunMoonCard, AlertCard, RainNowcast, LocationPage, LocationCard, SettingsScreen, HourlyStrip, HourlyDetailScreen; locale `forecast.json` × 9 (en es hi id ja pt ru vi zh)
- Doc impact: DESIGN (nếu có mô tả helper format) hoặc NO_DOC_IMPACT — builder xác nhận
- Decision impact: YES — append `.context/decisions.md`: giờ 12h dùng 1 helper, buổi + vị trí buổi theo template i18n (hoàn thiện decision #29)

## Phase
3

## Description
Chế độ 12h phải dùng CÙNG một cách ghi buổi theo ngôn ngữ app ở mọi khối (header, bình minh/hoàng hôn/trăng, cảnh báo, mưa 60', thẻ vị trí, cài đặt, S8, dải theo giờ). Vị trí buổi theo chuẩn ngôn ngữ qua template i18n: ja "午後3:00", các ngôn ngữ khác "3:00 CH" / "3:00 PM" (user chốt 2026-12-01).

## Root cause
`apps/mobile/src/weather/format.ts:42` — `formatTime` hardcode `'AM'/'PM'` tiếng Anh; `formatHourLabel` (`format.ts:68`) dựng lại nhãn với `t('forecast:period.am|pm')` và luôn nối buổi phía sau. Hai helper → hai output (device test B2: header "2:21 PM" vs dải giờ "3:00 CH"/"3:00 午後").

## Dependencies
- none (task đầu của work item; T02/T03 phụ thuộc task này)

## Acceptance Criteria
- [x] 1 helper duy nhất cho giờ 12h đầy đủ, buổi + vị trí lấy từ template i18n (key `forecast:time12h` = "{{time}} {{period}}", ja/zh "{{period}}{{time}}"); key mới đủ 9 locale, test parity i18n pass
- [x] Mọi caller hiển thị 12h theo ngôn ngữ app; 24h giữ nguyên "07:05"
- [x] `formatHourLabel` không còn logic trùng (uỷ quyền về `formatTime`); S8 (HourlyDetailScreen) dùng dạng đầy đủ
- [x] Unit test helper 12h: vi "3:00 CH", en "3:00 PM", ja "午後3:00", nửa đêm/giữa trưa (12:00), offset +5:30 — + test render SunMoonCard (`astro.test.tsx`) và HomeHeader (`blocksA.test.tsx`)
- [x] typecheck + lint + test mobile PASS

## Verification summary
- Test-first: `format.test.ts` (formatTime vi/en/ja, midnight/noon, +5:30) + `astro.test.tsx` đổi kỳ vọng sang "5:30 CH" → chạy trước fix: 5 FAIL. Sau fix: PASS.
- `blocksA.test.tsx` kỳ vọng cũ hard-code "3:00 AM" (vi) — cập nhật thành "3:00 SA" (đúng hành vi mới).
- `pnpm --dir apps/mobile typecheck`: PASS (exit 0).
- `pnpm --dir apps/mobile lint`: PASS (exit 0).
- `pnpm --dir apps/mobile test`: PASS — 32/32 suites, 742/742 tests (gồm parity i18n 9 locale).
- Doc impact: NO_DOC_IMPACT (docs/DESIGN.md không mô tả helper format). Decision #48 append `.context/decisions.md`.

## Residual risk
- Chưa verify trên device (Samsung A51) — cần test lại B2 sau khi merge (header ja/vi 12h).
- Dải theo giờ vẫn nhãn dài (T02), header 12h vẫn có thể wrap (T03) — ngoài scope T01.
- Vị trí buổi es/hi/id/pt/ru giữ `"{{time}} {{period}}"` và giá trị period cũ; chưa native review riêng.
- Chưa commit (theo yêu cầu: làm trên cây chính, không commit).

## Notes
- KHÔNG commit (user duyệt cuối). Làm thẳng trên cây chính, không worktree.
- Không đổi API/backend.
