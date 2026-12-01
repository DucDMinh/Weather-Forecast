# Task 04: i18n: dịch đủ id, hi, zh (mọi namespace demo)

## Layer
5

## Lane
B

## Mapped from
- L5-T02 cũ — **trừ AC G8** (G8 chuyển sang layer-5-task-02)
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-32, R-20 (9 ngôn ngữ)

## OQ Gate
none

## Description
Dịch toàn bộ namespace demo (14 namespace) sang id, hi, zh từ bản en, đặt `complete: true` trong `index.ts` của từng ngôn ngữ để parity test bắt buộc đủ key.

## Dependencies
- layer-4 (copy en/vi đã ổn định sau demo, gồm key a11y chất ô nhiễm của layer-4-task-05)

## Acceptance Criteria
- [x] Parity test pass cho id, hi, zh (đủ key so với en ở mọi namespace)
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
- `apps/mobile/src/i18n/languages.ts` (bổ sung replan 2026-11-30)
- `apps/mobile/src/i18n/parity.test.ts` (bổ sung replan 2026-11-30)
- `apps/mobile/src/features/onboarding/OnboardingScreen.tsx`
- `apps/mobile/src/features/onboarding/OnboardingScreen.test.tsx`
- `apps/mobile/src/features/onboarding/ProgressSteps.tsx`
- `apps/mobile/src/ui/PillButton.tsx` (kiểu chữ nút Tiếp tục trên màn chọn ngôn ngữ)

## Notes
- Bản dịch máy cần người bản ngữ soát trước Release (Layer 14) — ghi residual risk.
- Replan: task này sở hữu `src/i18n/languages.ts` + `parity.test.ts` trong Layer 5 (chỉ sửa nếu cần); task dịch khác không đụng.

## Verification summary (dispatcher, 2026-12-01)
- Code: team (PR #2, commit cfa6f3f), import vào staging @369edd2.
- Review độc lập: STRICT PASS round 1 (`.context/review-reports/build-weather-app-layer-5-task-04-round-1-review.md`) — parity id/hi/zh, zh giản thể, hi lineHeight ≥ 1.35 trên màn onboarding ngôn ngữ. MINOR: lineHeight hi mới áp 1 màn (design-spec §0.8 yêu cầu toàn app → cần task theme); `PillButton.labelStyle` chưa có comment giới hạn.
- Verify cây gộp: typecheck 0, lint 0, jest 32/32 suite 740/740.
