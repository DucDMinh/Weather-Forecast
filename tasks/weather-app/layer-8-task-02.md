# Task 02: App billing: SDK wrapper (file DUY NHẤT import SDK billing) — connect + products

## Layer
8

## Lane
A

## Mapped from
- L10-T02 cũ — **trừ phần cài lib** vào `package.json`/lockfile + AC "install frozen…" (đã chuyển sang layer-7-task-03)
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-50 (connect/products), R-60 (step 2 chuẩn bị)

## OQ Gate
**Đã chốt** OQ#8/#9 (decision #52) và cách tích hợp OQ#5 (decision #56). Product ID lấy từ env; giá và trial lấy từ Play.

## Description
SDK Play Billing (`react-native-iap` 17.6.1) đã cài ở L7-B1, KHÔNG sửa `package.json`/lockfile (decision #54); `billing/billingSdk.ts` là file duy nhất import SDK: connect, lấy products (weekly/yearly/monthly theo env; monthly bỏ khi env trống), purchases đang giữ.

## Dependencies
- layer-7-task-03 (package thật + lib billing đã cài)

## Acceptance Criteria
- [ ] Jest (mock SDK): monthly trống → không query
- [ ] Grep: chỉ 1 file import SDK billing

## Verify
- `pnpm --dir apps/mobile install --frozen-lockfile` (kiểm tra lockfile không đổi; task KHÔNG được sửa package.json/lockfile)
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
- `apps/mobile/src/billing/billingSdk.ts`
- `apps/mobile/src/billing/billingSdk.test.ts`

## Notes
- (none)
