# Task 05: i18n: dịch đủ ru, ja (mọi namespace demo)

## Layer
5

## Lane
B

## Mapped from
- L5-T03 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-32, R-20 (9 ngôn ngữ)

## OQ Gate
none

## Description
Dịch toàn bộ namespace demo (14 namespace) sang ru, ja từ bản en, đặt `complete: true` trong `index.ts` của từng ngôn ngữ để parity test bắt buộc đủ key.

## Dependencies
- layer-4 (copy en/vi đã ổn định sau demo, gồm key a11y chất ô nhiễm của layer-4-task-05)

## Acceptance Criteria
- [x] Parity test pass cho ru, ja (đủ key so với en ở mọi namespace)
- [x] Placeholder `{{…}}` giữ nguyên; chuỗi R-30 giữ dấu gạch dài; chữ हिन्दी lineHeight ≥ 1.35 (nếu hi trong nhóm) — kiểm trên 1 màn
- [x] Không dịch tên riêng/đơn vị (°C, hPa…)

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
- `apps/mobile/src/i18n/locales/ru/index.ts`
- `apps/mobile/src/i18n/locales/ru/common.json`
- `apps/mobile/src/i18n/locales/ru/units.json`
- `apps/mobile/src/i18n/locales/ru/metrics.json`
- `apps/mobile/src/i18n/locales/ru/home.json`
- `apps/mobile/src/i18n/locales/ru/forecast.json`
- `apps/mobile/src/i18n/locales/ru/astro.json`
- `apps/mobile/src/i18n/locales/ru/hourly.json`
- `apps/mobile/src/i18n/locales/ru/daily.json`
- `apps/mobile/src/i18n/locales/ru/locations.json`
- `apps/mobile/src/i18n/locales/ru/addLocation.json`
- `apps/mobile/src/i18n/locales/ru/settings.json`
- `apps/mobile/src/i18n/locales/ru/drawer.json`
- `apps/mobile/src/i18n/locales/ru/onboarding.json`
- `apps/mobile/src/i18n/locales/ru/errors.json`
- `apps/mobile/src/i18n/locales/ja/index.ts`
- `apps/mobile/src/i18n/locales/ja/common.json`
- `apps/mobile/src/i18n/locales/ja/units.json`
- `apps/mobile/src/i18n/locales/ja/metrics.json`
- `apps/mobile/src/i18n/locales/ja/home.json`
- `apps/mobile/src/i18n/locales/ja/forecast.json`
- `apps/mobile/src/i18n/locales/ja/astro.json`
- `apps/mobile/src/i18n/locales/ja/hourly.json`
- `apps/mobile/src/i18n/locales/ja/daily.json`
- `apps/mobile/src/i18n/locales/ja/locations.json`
- `apps/mobile/src/i18n/locales/ja/addLocation.json`
- `apps/mobile/src/i18n/locales/ja/settings.json`
- `apps/mobile/src/i18n/locales/ja/drawer.json`
- `apps/mobile/src/i18n/locales/ja/onboarding.json`
- `apps/mobile/src/i18n/locales/ja/errors.json`
- `apps/mobile/src/i18n/resolveLanguage.test.ts` (mô phỏng thiếu bản dịch để kiểm tra fallback)

## Notes
- Bản dịch máy cần người bản ngữ soát trước Release (Layer 14) — ghi residual risk.

## Verification summary (dispatcher, 2026-12-01)
- Code: team (PR #2, commit fd40fa6), import vào staging @369edd2.
- Review độc lập: NORMAL PASS round 1 (`.context/review-reports/build-weather-app-layer-5-task-05-round-1-review.md`) — parity ru/ja, plural ru không rủi ro. MINOR: chuỗi ru dài (`metrics.json:47` pill AQI, `onboarding.json:16`, `locations.json:5`) cần kiểm màn 360dp.
- Verify cây gộp: typecheck 0, lint 0, jest 32/32 suite 740/740.
