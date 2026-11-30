# Task 06: Banner policy (logic thuần)

## Layer
5

## Type
build (initial)

## Requirements
R-41, R-45 (VIP/unknown)

## OQ Gate
none

## Description
Hàm thuần trả trạng thái banner: `hidden` (VIP / ads off → unmount), `collapsed` (paywall, consent, bàn phím mở, dưới full-screen ad → cao 0, `autoRefresh=false`, không unmount), `visible` (chỉ sau `onAdLoaded` đầu tiên). VIP unknown → không hiện, trừ banner onboarding.

## Dependencies
- layer-4

## Acceptance Criteria
- [ ] Jest bảng trạng thái đủ các tổ hợp trên
- [ ] Jest: chưa `onAdLoaded` lần nào → chiều cao 0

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
- `apps/mobile/src/ads/bannerPolicy.ts`
- `apps/mobile/src/ads/bannerPolicy.test.ts`

## Notes
- (none)
