# Task 01: Migration billing (`play_subscriptions`, `billing_events`) + repo installs + `GET /v1/me`

## Layer
7

## Lane
A

## Mapped from
- L10-T01 cũ + L11-T01 cũ (**gộp**: `/v1/me` phụ thuộc repo installs, không chạy song song được trong cùng layer)
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-11, R-06; R-06

## OQ Gate
**OQ#8** (token đã gắn install khác) + **OQ#9** (RTDN hay re-query)

## Description
**Từ L10-T01 cũ:** 
Migration `0002_billing.sql` theo R-11 (cột `superseded_by` theo quyết định OQ#8); `installs.rs`: upsert install + `billing_ref = HMAC(install_id, BILLING_REF_SECRET)`.

**Từ L11-T01 cũ:** 
Trả `{ vip: {active, productId, expiresAt, willRenew}, billingRef }` theo install từ header; install mới → `vip.active=false`. Cập nhật trạng thái theo cơ chế OQ#9 nếu là re-query.

## Dependencies
- layer-6-task-01 (Postgres + stub `installs.rs`/`me.rs`)

## Acceptance Criteria
- [ ] `sqlx migrate run` sạch trên DB rỗng và trên DB có 0001
- [ ] Test: billingRef ổn định cho cùng install_id; install mới upsert idempotent
- [ ] Inspect migration: không destructive (nếu có → `HIGH_RISK_MIGRATION`)
- [ ] Test: install mới → active=false + billingRef ổn định
- [ ] Test: subscription hết hạn → active=false
- [ ] Field mới optional (R-10)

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
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `crates/api/migrations/0002_billing.sql`
- `crates/api/src/installs.rs`
- `crates/api/tests/installs_repo.rs`
- `crates/api/src/me.rs`
- `crates/api/tests/me_api.rs`
- `docs/API_SPEC.md`

## Notes
- Replan: nếu OQ#9 chốt "re-query Play API khi gọi `/v1/me`" thì phần gọi Play được nối ở layer-8-task-01 (task đó sở hữu `me.rs` ở Layer 8).
