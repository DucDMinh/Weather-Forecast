# Task 02: Onboarding 3 bước: Ngôn ngữ → Quyền vị trí → °C/°F

## Layer
4

## Type
build (initial)

## Requirements
R-20, R-22 (từ chối → chọn thành phố tay), R-23 (Tự động)

## OQ Gate
none

## Description
Route `/onboarding` (S1, S1b, S1c + ProgressSteps): (1) Ngôn ngữ — mục đầu "Tự động (<ngôn ngữ đang áp dụng>)" chọn sẵn, lưu `auto`; 9 ngôn ngữ tên bản ngữ; (2) Quyền vị trí — cho phép → GPS; từ chối/tự chọn → `/add-location` rồi quay lại; (3) Đơn vị — chọn sẵn °F khi vùng máy US, còn lại °C → lưu `onboardingDone` → Home. Có BannerSlot (cao 0 ở demo), **không** interstitial/paywall.

## Dependencies
- layer-3-task-08 (màn Thêm vị trí)
- layer-3-task-10 (cổng onboarding)
- layer-2-task-08 (gps, store)
- layer-1-task-06 (settings)
- layer-1-task-07 (i18n)

## Acceptance Criteria
- [ ] Render test: mục đầu "Tự động (…)" chọn sẵn; chọn ngôn ngữ khác → lưu mã cố định
- [ ] Mock quyền từ chối → điều hướng `/add-location`; sau khi có vị trí → sang bước 3
- [ ] Mock region `US` → °F chọn sẵn; region khác → °C
- [ ] Hoàn tất → `onboardingDone=true`; mở lại app vào thẳng Home (R-20 AC)

- [ ] Ghi chú (spec-validator L3), decision #33: gate chỉ phủ `/`; deep link thẳng vào màn khác bỏ qua onboarding được CHẤP NHẬN tạm — KHÔNG chặn ở task này (chủ: layer-13-task-04).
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
- `apps/mobile/app/onboarding.tsx`
- `apps/mobile/src/features/onboarding/OnboardingScreen.tsx`
- `apps/mobile/src/features/onboarding/ProgressSteps.tsx`
- `apps/mobile/src/features/onboarding/OnboardingScreen.test.tsx`
- `apps/mobile/src/i18n/locales/en/onboarding.json`
- `apps/mobile/src/i18n/locales/vi/onboarding.json`

## Notes
- Hình thức bước 2–3 là ĐX (design-spec §8).
