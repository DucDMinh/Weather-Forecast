# Task 11: Gom helper thuần trùng lặp vào `@/weather/format` (refactor, không đổi hành vi)

## Layer
3

## Type
build (initial) — refactor do user yêu cầu 2026-11-30 (checkpoint wave 2: "gom tất cả vào @/weather/format")

## Requirements
Không thêm requirement mới. Giữ nguyên hành vi R-21 (khối Home), S8, S9. Nguồn: reviewer L3-T04 m5, L3-T05 MINOR-4, L3-T06 MINOR-1/2, L3-T02 m1.

## OQ Gate
none

## Description
Các helper thuần (không phải component) đang nằm rải trong file component và bị trùng:
- **Đổi độ → hướng gió (8 hướng), 3 bản:** `windDirectionKey` (`features/home/WindCompass.tsx`), `compassPoint` (`features/detail/HourlyDetailScreen.tsx`), `compassPoint` (`features/detail/DailyDetailScreen.tsx`) → hợp nhất thành **1** hàm trong `src/weather/format.ts`.
- **Helper thuần bị màn khác import từ file component Home:** `formatHourLabel`, `popPercent` (`HourlyStrip.tsx`), `locationWeekday`, `formatShortDate` (`DailyList.tsx`), `uvLevel` (`DetailList.tsx`) → chuyển vào `src/weather/format.ts`.
- Rà thêm helper thuần khác trong `features/home/*`, `features/detail/*` và các màn wave 3 (`features/locations`, `features/addLocation`, `features/settings` hoặc tương đương) mà có ≥2 nơi dùng hoặc trùng logic đã có trong `format.ts`/`units.ts` → gom luôn. Helper chỉ dùng trong 1 component (vd `moonPhaseKey`, `sunProgress`, `pollutantLevel`, `deriveRainNowcast`) → **giữ nguyên chỗ cũ** (không gom cho có).

Component (`RainDrop` …) không chuyển vào `format.ts` — nếu component dùng chung ≥2 nơi thì đặt ở `src/ui/`.

## Dependencies
- layer-3-task-01..09 (code cần gom phải merge xong — chạy ở wave 4, sau wave 3)

## Acceptance Criteria
- [ ] Chỉ còn **1** hàm đổi độ → 8 hướng (trong `src/weather/format.ts`); WindCompass, S8, S9 đều dùng nó; nhãn hiển thị y như trước (cùng key i18n `metrics:direction.*`/tương đương)
- [ ] Không file nào ngoài `features/home` import helper thuần từ file component Home; các helper đã liệt kê export từ `@/weather/format`
- [ ] Unit test của các helper đã chuyển nằm ở `src/weather/format.test.ts` (chuyển, không mất ca nào: bảng biên compassPoint 0/22/23/225/337/338/360, uvLevel WHO, formatHourLabel 12/24h + SA/CH, …)
- [ ] Không đổi hành vi: toàn bộ test render hiện có (blocksA, forecast, metrics, astro, HourlyDetailScreen, DailyDetailScreen, + wave 3) PASS mà không sửa assertion (chỉ được sửa đường import)

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test` (phần pnpm của test_command)

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests chuyển + pass
- [ ] Check commands pass
- [ ] Reviewer độc lập PASS
- [ ] committed

## Files to Create/Modify
- `apps/mobile/src/weather/format.ts`
- `apps/mobile/src/weather/format.test.ts`
- `apps/mobile/src/features/home/*.tsx` (xoá helper đã chuyển, sửa import)
- `apps/mobile/src/features/detail/*.tsx` (xoá compassPoint, sửa import)
- File màn wave 3 nếu có helper trùng (ghi rõ trong report)
- Test file liên quan: chỉ sửa đường import / chuyển ca test helper sang format.test.ts

## Notes
- Chạy ở wave 4 cùng L3-T10 (file scope rời: T10 = app shell/root layout/drawer).
- Refactor thuần: KHÔNG đổi UI, copy, a11y label, i18n key.
