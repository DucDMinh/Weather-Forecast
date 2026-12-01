# Task 03: i18n: dịch đủ pt, es (mọi namespace demo)

## Layer
5

## Lane
A

## Mapped from
- L5-T04 cũ (chuyển sang lane A để cân tải)
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-32, R-20 (9 ngôn ngữ)

## OQ Gate
none

## Description
Dịch toàn bộ namespace demo (14 namespace) sang pt, es từ bản en, đặt `complete: true` trong `index.ts` của từng ngôn ngữ để parity test bắt buộc đủ key.

## Dependencies
- layer-4 (copy en/vi đã ổn định sau demo, gồm key a11y chất ô nhiễm của layer-4-task-05)

## Acceptance Criteria
- [x] Parity test pass cho pt, es (đủ key so với en ở mọi namespace)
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
- `apps/mobile/src/i18n/locales/pt/index.ts`
- `apps/mobile/src/i18n/locales/pt/common.json`
- `apps/mobile/src/i18n/locales/pt/units.json`
- `apps/mobile/src/i18n/locales/pt/metrics.json`
- `apps/mobile/src/i18n/locales/pt/home.json`
- `apps/mobile/src/i18n/locales/pt/forecast.json`
- `apps/mobile/src/i18n/locales/pt/astro.json`
- `apps/mobile/src/i18n/locales/pt/hourly.json`
- `apps/mobile/src/i18n/locales/pt/daily.json`
- `apps/mobile/src/i18n/locales/pt/locations.json`
- `apps/mobile/src/i18n/locales/pt/addLocation.json`
- `apps/mobile/src/i18n/locales/pt/settings.json`
- `apps/mobile/src/i18n/locales/pt/drawer.json`
- `apps/mobile/src/i18n/locales/pt/onboarding.json`
- `apps/mobile/src/i18n/locales/pt/errors.json`
- `apps/mobile/src/i18n/locales/es/index.ts`
- `apps/mobile/src/i18n/locales/es/common.json`
- `apps/mobile/src/i18n/locales/es/units.json`
- `apps/mobile/src/i18n/locales/es/metrics.json`
- `apps/mobile/src/i18n/locales/es/home.json`
- `apps/mobile/src/i18n/locales/es/forecast.json`
- `apps/mobile/src/i18n/locales/es/astro.json`
- `apps/mobile/src/i18n/locales/es/hourly.json`
- `apps/mobile/src/i18n/locales/es/daily.json`
- `apps/mobile/src/i18n/locales/es/locations.json`
- `apps/mobile/src/i18n/locales/es/addLocation.json`
- `apps/mobile/src/i18n/locales/es/settings.json`
- `apps/mobile/src/i18n/locales/es/drawer.json`
- `apps/mobile/src/i18n/locales/es/onboarding.json`
- `apps/mobile/src/i18n/locales/es/errors.json`
- `apps/mobile/src/features/onboarding/OnboardingScreen.test.tsx` (ngoài scope, dispatcher duyệt 2026-12-01: test mock máy pt-BR và chờ UI en, pt complete thì vỡ → mock mặc định fr-FR + case riêng pt-BR)

## Notes
- Bản dịch máy cần người bản ngữ soát trước Release (Layer 14) — ghi residual risk.
- Replan: chỉ sửa `locales/pt/*`, `locales/es/*`. KHÔNG sửa `src/i18n/languages.ts` / `parity.test.ts` (lane B — layer-5-task-04 sở hữu).

## Verification summary (2026-12-01)
- Parity: `jest src/i18n` 87/87 (describe.each 4 ngôn ngữ complete en/vi/pt/es); script kiểm tạm: 0 key thiếu/thừa, placeholder khớp, dấu gạch dài chỉ ở `home.offline.banner`, `home.updateFailed.banner` như en. hi không thuộc task này (lineHeight N/A). Chưa kiểm trên thiết bị.
- Verify tổng trên cây gộp lane A: typecheck 0, lint 0, jest 31/31 suite 641/641.
- Review: NORMAL PASS round 1 (`.context/review-reports/build-weather-app-layer-5-task-03-round-1-review.md`); MINOR 1–2 (test onboarding) đã sửa.
- Giả định chưa có decision: pt = pt-BR; es trộn es-ES/es-419 (reviewer MINOR 3–4) → user chốt trước khi người bản ngữ duyệt (Layer 14).
