# Task 02: Paywall triggers never-when (logic thuần)

## Layer
6

## Lane
A

## Mapped from
- L5-T07 cũ (về lane A — mạch Paywall/billing)
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-44

## OQ Gate
none

## Description
Hàm thuần quyết định tự mở paywall: startup step 3 và mỗi lần quay lại từ nền ≥ 10 s, không cooldown; lần cài đầu chỉ sau khi xong onboarding và vào Home. Never-when: external-activity, full-screen ad mở, sheet mở, VIP/unknown, billing off, onboarding.

## Dependencies
- layer-5 (route names ổn định)

## Acceptance Criteria
- [ ] Jest never-when: từng điều kiện chặn riêng lẻ
- [ ] Jest: quay lại < 10 s → không; ≥ 10 s → có
- [ ] Jest: quay lại từ Đánh giá/Chia sẻ → không (R-25)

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
- `apps/mobile/src/premium/paywallTriggers.ts`
- `apps/mobile/src/premium/paywallTriggers.test.ts`

## Notes
- (none)
