# Task 02: G8: số thập phân theo locale ngôn ngữ app (vi "4,2 km", en "4.2 km")

## Layer
5

## Lane
A

## Mapped from
- L5-T02 cũ — **chỉ AC G8** (decision #32). Phần dịch id/hi/zh chuyển sang layer-5-task-04.
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-32, R-20 (9 ngôn ngữ)

## OQ Gate
none

## Description
Tạo 1 helper định dạng số thập phân theo ngôn ngữ app (dùng `Intl.NumberFormat` theo locale i18n hiện tại) trong `@/weather/format` (hoặc `units`, decision #29) và áp vào mọi chỗ hiển thị số thập phân: DetailList, RainNowcast, màn Chi tiết giờ (S8) / ngày (S9), WindCompass. Tách khỏi task dịch vì đây là code hiển thị, không phải file locale.

## Dependencies
- layer-4 (Home/S8/S9 ổn định sau checkpoint demo)

## Acceptance Criteria
- [x] **G8 (spec-validator L3), decision #32:** số thập phân theo locale ngôn ngữ app (vi "4,2 km", en "4.2 km") qua 1 helper trong `@/weather/format`/`units`, áp mọi chỗ hiển thị số thập phân (DetailList, RainNowcast, S8/S9, WindCompass…) — test en/vi

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test` (phần pnpm của test_command)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [x] Code written (chỉ trong scope)
- [x] Tests added + pass
- [x] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [x] Reviewer độc lập PASS
- [x] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/weather/format.ts`
- `apps/mobile/src/weather/format.test.ts`
- `apps/mobile/src/features/home/DetailList.tsx`
- `apps/mobile/src/features/home/RainNowcast.tsx`
- `apps/mobile/src/features/home/WindCompass.tsx`
- `apps/mobile/src/features/home/DailyList.tsx` (thêm sau khi build: hiển thị lượng mưa/tuyết ngày trên Home là số thập phân; không nằm trong danh sách gốc)
- `apps/mobile/src/features/home/astro.test.tsx`, `blocksA.test.tsx`, `forecast.test.tsx`, `metrics.test.tsx` (thêm sau khi build: expectation vi cũ "4.2 km"… đổi sang dấu phẩy theo G8)
- `apps/mobile/src/features/detail/HourlyDetailScreen.tsx`
- `apps/mobile/src/features/detail/HourlyDetailScreen.test.tsx`
- `apps/mobile/src/features/detail/DailyDetailScreen.tsx`
- `apps/mobile/src/features/detail/DailyDetailScreen.test.tsx`

Không đổi (đã kiểm tra): `units.ts`/`units.test.ts` — helper làm tròn giữ nguyên, chỉ thêm định dạng ở `format.ts`. `locales/*`, `languages.ts`, `storage/*`, `locations/store.ts`, `settings/store.ts`, `AddLocationScreen.tsx` không chạm.

## Verification summary
- Helper `formatDecimal(value, language)` trong `weather/format.ts` (Intl.NumberFormat, cache theo language, `useGrouping: false`, fallback `String` khi không có Intl).
- Chỗ hiển thị đã áp: DetailList (visibility); WindCompass (tốc độ, gió giật, áp suất); RainNowcast (đỉnh mưa a11y); DailyList (mưa/tuyết); HourlyDetailScreen S8 (rain, snow, visibility, tốc độ/giật); DailyDetailScreen S9 (rain, snow, áp suất, tốc độ/giật).
- Test: `format.test.ts` (en/vi, không padding, 1013 không group, windSpeed m/s); S8 test vi "Lượng mưa, 0,11 in"; S9 test en "Rain, 0.73 in" giữ dấu chấm.
- Typecheck, lint, test: xem report builder.
- Residual risk: Hermes trên thiết bị chưa xác minh locale vi của Intl.NumberFormat (Jest dùng Node ICU).

## Notes
- **Không thêm key i18n** (lane B dịch song song từ en trong cùng layer). Nếu buộc cần key mới → dời sang layer sau, không sửa `locales/*`.
- Builder grep thêm chỗ hiển thị số thập phân khác (`toFixed`); file nào ngoài danh sách thì ghi vào Files trước khi sửa (chống trùng file với lane B).
