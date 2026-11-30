# Task 02: App billing: SDK wrapper (file DUY NHẤT import SDK billing) — connect + products

## Layer
10

## Type
build (initial)

## Requirements
R-50 (connect/products), R-60 (step 2 chuẩn bị)

## OQ Gate
**OQ#8** (token đã gắn install khác) + **OQ#9** (RTDN hay re-query) + OQ#5 (product/offer trên Play Console)

## Description
Cài SDK Play Billing cho RN; `billing/billingSdk.ts` là file duy nhất import SDK: connect, lấy products (weekly/yearly/monthly theo env; monthly bỏ khi env trống), purchases đang giữ.

## Dependencies
- layer-6-task-01 (package thật)

## Acceptance Criteria
- [ ] Jest (mock SDK): monthly trống → không query
- [ ] Grep: chỉ 1 file import SDK billing
- [ ] install frozen + typecheck/lint/test pass

## Verify
- `pnpm --dir apps/mobile install --frozen-lockfile` (install, vì task đổi package.json/lockfile)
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
- `apps/mobile/package.json`
- `apps/mobile/pnpm-lock.yaml`
- `apps/mobile/src/billing/billingSdk.ts`
- `apps/mobile/src/billing/billingSdk.test.ts`

## Notes
- (none)
