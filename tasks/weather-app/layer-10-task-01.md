# Task 01: Migration billing (`play_subscriptions`, `billing_events`) + repo installs

## Layer
10

## Type
build (initial)

## Requirements
R-11, R-06

## OQ Gate
**OQ#8** (token đã gắn install khác) + **OQ#9** (RTDN hay re-query)

## Description
Migration `0002_billing.sql` theo R-11 (cột `superseded_by` theo quyết định OQ#8); `installs.rs`: upsert install + `billing_ref = HMAC(install_id, BILLING_REF_SECRET)`.

## Dependencies
- layer-5-task-09 (Postgres + stub)

## Acceptance Criteria
- [ ] `sqlx migrate run` sạch trên DB rỗng và trên DB có 0001
- [ ] Test: billingRef ổn định cho cùng install_id; install mới upsert idempotent
- [ ] Inspect migration: không destructive (nếu có → `HIGH_RISK_MIGRATION`)

## Verify
- `cargo check -p weather-api --all-targets` (api_typecheck)
- `cargo fmt --all --check && cargo clippy -p weather-api --all-targets -- -D warnings` (api_lint)
- `cargo test -p weather-api` (phần cargo của test_command)
- `sqlx migrate run --source crates/api/migrations` (migration, trên DB dev/worktree riêng; migration gate theo project-config)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed

## Files to Create/Modify
- `crates/api/migrations/0002_billing.sql`
- `crates/api/src/installs.rs`
- `crates/api/tests/installs_repo.rs`

## Notes
- (none)
