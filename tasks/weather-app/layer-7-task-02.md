# Task 02: VIP store (cache local `/v1/me`, trạng thái unknown) + client `/v1/me`

## Layer
7

## Lane
A

## Mapped from
- L10-T04 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-45, R-06 (client)

## OQ Gate
OQ#8 + OQ#9 — **gate: không chặn (user 2026-11-30)**: gate cũ chỉ theo layer; code theo contract `/v1/me` trong `docs/API_SPEC.md`, mock HTTP, không phụ thuộc nội dung quyết định OQ.

## Description
Store VIP: `unknown` lúc đầu, cache `/v1/me` local; `setVipFromVerify()` ghi VIP ngay (ads dừng lập tức) rồi refetch.

## Dependencies
- layer-1-task-08 (api client)
- Contract `/v1/me` trong `docs/API_SPEC.md` (KHÔNG chờ layer-7-task-01 — test mock HTTP)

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
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/premium/vipStore.ts`
- `apps/mobile/src/api/me.ts`
- `apps/mobile/src/premium/vipStore.test.ts`

## Notes
- (none)
