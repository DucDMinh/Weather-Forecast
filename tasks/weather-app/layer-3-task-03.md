# Task 03: Home khối B2: AqiGauge + DetailList

## Layer
3

## Type
build (initial)

## Requirements
R-21 (AQI, chi tiết), design-spec §4.7, §4.17

## OQ Gate
none

## Description
Khối chất lượng không khí (AQI 1–5 + PM2.5/PM10/O₃/NO₂, ẩn khi `air: null`) và khối Chi tiết (Độ ẩm, UV "{n} · {mức WHO}", Tầm nhìn, Điểm sương, Mây che phủ). Field thiếu → ẩn hàng (không "--").

## Dependencies
- layer-2-task-02 (Card, SectionHeader)
- layer-1-task-06 (units)
- layer-1-task-07 (i18n)
- layer-1-task-09 (types, fixture air null)

## Acceptance Criteria
- [ ] Render test: fixture `overcast-airnull` → AqiGauge trả `null`
- [ ] UV mức WHO: 0-2 Thấp, 3-5 Trung bình, 6-7 Cao, 8-10 Rất cao, 11+ Cực cao (bảng test)
- [ ] Field thiếu (vd không `uvi`) → hàng đó không render
- [ ] Tầm nhìn/điểm sương theo đơn vị settings; TalkBack đọc mỗi hàng thành 1 câu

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
- [ ] committed

## Files to Create/Modify
- `apps/mobile/src/features/home/AqiGauge.tsx`
- `apps/mobile/src/features/home/DetailList.tsx`
- `apps/mobile/src/features/home/metrics.test.tsx`
- `apps/mobile/src/i18n/locales/en/metrics.json`
- `apps/mobile/src/i18n/locales/vi/metrics.json`

## Notes
- Màu AQI mức 4–5 là ĐX (design-spec §8) — dùng token, chỉnh ở review UI nếu cần.
