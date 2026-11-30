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
- [ ] **G8 (spec-validator L3), decision #32:** số thập phân theo locale ngôn ngữ app (vi "4,2 km", en "4.2 km") qua 1 helper trong `@/weather/format`/`units`, áp mọi chỗ hiển thị số thập phân (DetailList, RainNowcast, S8/S9, WindCompass…) — test en/vi

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test` (phần pnpm của test_command)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/weather/format.ts`
- `apps/mobile/src/weather/format.test.ts`
- `apps/mobile/src/weather/units.ts`
- `apps/mobile/src/weather/units.test.ts`
- `apps/mobile/src/features/home/DetailList.tsx`
- `apps/mobile/src/features/home/RainNowcast.tsx`
- `apps/mobile/src/features/home/WindCompass.tsx`
- `apps/mobile/src/features/detail/HourlyDetailScreen.tsx`
- `apps/mobile/src/features/detail/HourlyDetailScreen.test.tsx`
- `apps/mobile/src/features/detail/DailyDetailScreen.tsx`
- `apps/mobile/src/features/detail/DailyDetailScreen.test.tsx`

## Notes
- **Không thêm key i18n** (lane B dịch song song từ en trong cùng layer). Nếu buộc cần key mới → dời sang layer sau, không sửa `locales/*`.
- Builder grep thêm chỗ hiển thị số thập phân khác (`toFixed`); file nào ngoài danh sách thì ghi vào Files trước khi sửa (chống trùng file với lane B).
