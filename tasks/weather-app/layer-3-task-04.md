# Task 04: Home khối B3: SunMoonCard + WindCompass

## Layer
3

## Type
build (initial)

## Requirements
R-21 (mặt trời/mặt trăng, gió & áp suất — không bản đồ), design-spec §4.18, §4.19

## OQ Gate
none

## Description
Card mặt trời (mọc/lặn theo timezone vị trí) + mặt trăng (mọc/lặn, pha trăng từ `moon_phase`); widget gió: la bàn hướng gió (SVG), tốc độ, gió giật, áp suất theo đơn vị. Không có bản đồ.

## Dependencies
- layer-2-task-02 (Card, SectionHeader)
- layer-1-task-06 (units/format)
- layer-1-task-07 (i18n)
- layer-1-task-09 (types)

## Acceptance Criteria
- [ ] Jest map `moon_phase` (0, 0.25, 0.5, 0.75, 1 và giá trị giữa) → tên pha đúng
- [ ] Render test: giờ mọc/lặn theo `timezone_offset`; thiếu `moonrise` → ẩn dòng
- [ ] WindCompass: kim xoay theo `wind_deg`; tốc độ đúng mọi đơn vị (km/h, m/s, mph, knots, Beaufort); áp suất theo đơn vị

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
- `apps/mobile/src/features/home/SunMoonCard.tsx`
- `apps/mobile/src/features/home/WindCompass.tsx`
- `apps/mobile/src/features/home/astro.test.tsx`
- `apps/mobile/src/i18n/locales/en/astro.json`
- `apps/mobile/src/i18n/locales/vi/astro.json`

## Notes
- (none)
