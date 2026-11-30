# Task 02: i18n: dịch đủ id, hi, zh (mọi namespace demo)

## Layer
5

## Type
build (initial)

## Requirements
R-32, R-20 (9 ngôn ngữ)

## OQ Gate
none

## Description
Dịch toàn bộ namespace demo (14 namespace) sang id, hi, zh từ bản en, đặt `complete: true` trong `index.ts` của từng ngôn ngữ để parity test bắt buộc đủ key.

## Dependencies
- layer-4 (copy en/vi đã ổn định sau demo)

## Acceptance Criteria
- [ ] Parity test pass cho id, hi, zh (đủ key so với en ở mọi namespace)
- [ ] Placeholder `{{…}}` giữ nguyên; chuỗi R-30 giữ dấu gạch dài; chữ हिन्दी lineHeight ≥ 1.35 (nếu hi trong nhóm) — kiểm trên 1 màn
- [ ] Không dịch tên riêng/đơn vị (°C, hPa…)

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
- [ ] committed

## Files to Create/Modify
- `apps/mobile/src/i18n/locales/id/index.ts`
- `apps/mobile/src/i18n/locales/id/common.json`
- `apps/mobile/src/i18n/locales/id/units.json`
- `apps/mobile/src/i18n/locales/id/metrics.json`
- `apps/mobile/src/i18n/locales/id/home.json`
- `apps/mobile/src/i18n/locales/id/forecast.json`
- `apps/mobile/src/i18n/locales/id/astro.json`
- `apps/mobile/src/i18n/locales/id/hourly.json`
- `apps/mobile/src/i18n/locales/id/daily.json`
- `apps/mobile/src/i18n/locales/id/locations.json`
- `apps/mobile/src/i18n/locales/id/addLocation.json`
- `apps/mobile/src/i18n/locales/id/settings.json`
- `apps/mobile/src/i18n/locales/id/drawer.json`
- `apps/mobile/src/i18n/locales/id/onboarding.json`
- `apps/mobile/src/i18n/locales/id/errors.json`
- `apps/mobile/src/i18n/locales/hi/index.ts`
- `apps/mobile/src/i18n/locales/hi/common.json`
- `apps/mobile/src/i18n/locales/hi/units.json`
- `apps/mobile/src/i18n/locales/hi/metrics.json`
- `apps/mobile/src/i18n/locales/hi/home.json`
- `apps/mobile/src/i18n/locales/hi/forecast.json`
- `apps/mobile/src/i18n/locales/hi/astro.json`
- `apps/mobile/src/i18n/locales/hi/hourly.json`
- `apps/mobile/src/i18n/locales/hi/daily.json`
- `apps/mobile/src/i18n/locales/hi/locations.json`
- `apps/mobile/src/i18n/locales/hi/addLocation.json`
- `apps/mobile/src/i18n/locales/hi/settings.json`
- `apps/mobile/src/i18n/locales/hi/drawer.json`
- `apps/mobile/src/i18n/locales/hi/onboarding.json`
- `apps/mobile/src/i18n/locales/hi/errors.json`
- `apps/mobile/src/i18n/locales/zh/index.ts`
- `apps/mobile/src/i18n/locales/zh/common.json`
- `apps/mobile/src/i18n/locales/zh/units.json`
- `apps/mobile/src/i18n/locales/zh/metrics.json`
- `apps/mobile/src/i18n/locales/zh/home.json`
- `apps/mobile/src/i18n/locales/zh/forecast.json`
- `apps/mobile/src/i18n/locales/zh/astro.json`
- `apps/mobile/src/i18n/locales/zh/hourly.json`
- `apps/mobile/src/i18n/locales/zh/daily.json`
- `apps/mobile/src/i18n/locales/zh/locations.json`
- `apps/mobile/src/i18n/locales/zh/addLocation.json`
- `apps/mobile/src/i18n/locales/zh/settings.json`
- `apps/mobile/src/i18n/locales/zh/drawer.json`
- `apps/mobile/src/i18n/locales/zh/onboarding.json`
- `apps/mobile/src/i18n/locales/zh/errors.json`

## Notes
- Bản dịch máy cần người bản ngữ soát trước Release (Layer 15) — ghi residual risk.
