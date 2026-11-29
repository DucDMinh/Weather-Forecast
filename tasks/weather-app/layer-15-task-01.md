# Task 01: Bảo mật & quyền riêng tư: audit key/secret + nội dung Privacy Policy

## Layer
15

## Type
build (initial)

## Requirements
R-70

## OQ Gate
**OQ#1** (package), **OQ#2** (nơi deploy backend), **OQ#3** (OWM live), **OQ#6** (Privacy/Terms URL), OQ#5 (giá)

## Description
Audit: không `OWM_API_KEY` trong APK/AAB (grep bundle), secret chỉ qua env, file nhạy cảm git-ignored; nội dung Privacy Policy nêu FCM token + toạ độ làm tròn lưu server, Adjust/Firebase/MAX.

## Dependencies
- layer-14 (đủ tính năng)

## Acceptance Criteria
- [ ] Grep AAB/APK không có key OWM/secret backend
- [ ] Privacy Policy có mục FCM token + toạ độ làm tròn
- [ ] Checklist R-70 tick đủ

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test` (phần pnpm của test_command)
- `cargo check -p weather-api --all-targets` (api_typecheck)
- `cargo fmt --all --check && cargo clippy -p weather-api --all-targets -- -D warnings` (api_lint)
- `cargo test -p weather-api` (phần cargo của test_command)

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed

## Files to Create/Modify
- `docs/legal/PRIVACY_POLICY.md`
- `docs/RELEASE_CHECKLIST.md`

## Notes
- Skill `security` cho audit.
- **Residual từ layer-1-task-04:** attribution GeoNames CC-BY 4.0 trong README + màn About/Privacy.
