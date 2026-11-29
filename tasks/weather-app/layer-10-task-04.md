# Task 04: VIP store (cache local `/v1/me`, trạng thái unknown) + client `/v1/me`

## Layer
10

## Type
build (initial)

## Requirements
R-45, R-06 (client)

## OQ Gate
**OQ#8** (token đã gắn install khác) + **OQ#9** (RTDN hay re-query)

## Description
Store VIP: `unknown` lúc đầu, cache `/v1/me` local; `setVipFromVerify()` ghi VIP ngay (ads dừng lập tức) rồi refetch.

## Dependencies
- layer-1-task-08 (api client)

## Acceptance Criteria
- [ ] Jest: unknown → không ads (trừ banner onboarding) — qua selector
- [ ] Jest: verify OK → VIP true ngay, rồi refetch
- [ ] Persist + rehydrate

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
- `apps/mobile/src/premium/vipStore.ts`
- `apps/mobile/src/api/me.ts`
- `apps/mobile/src/premium/vipStore.test.ts`

## Notes
- (none)
