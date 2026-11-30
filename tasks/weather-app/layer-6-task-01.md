# Task 01: Postgres foundation (sqlx) + migration `installs` + stub module Phase 4/5

## Layer
6

## Lane
A

## Mapped from
- L5-T09 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-11 (phần `installs`), R-06 (chuẩn bị), R-71 (CI có Postgres)

## OQ Gate
none (chỉ bảng `installs`; bảng billing chờ OQ#8/#9)

## Description
Thêm sqlx + Postgres pool **tuỳ chọn** (chỉ kết nối khi có `DATABASE_URL` → demo fixture vẫn chạy không cần DB), thư mục migrations, migration `0001_installs.sql`. Tạo stub module (rỗng, đã mount) cho Phase 4/5: `me.rs`, `installs.rs`, `billing/{mod,play,verify}.rs`, `notify/{mod,push_routes,select,fcm,cron}.rs` để các layer sau chạy song song không đụng `lib.rs`. Thêm Postgres service vào CI.

## Dependencies
- layer-2-task-01 (backend demo ổn định)
- layer-1-task-10 (CI)
- layer-5 (checkpoint CORE HOÀN CHỈNH)

## Acceptance Criteria
- [ ] `sqlx migrate run` sạch trên DB rỗng (R-11 AC); migration versioned, không destructive
- [ ] Không có `DATABASE_URL` → server vẫn khởi động, route weather/geo chạy
- [ ] Stub module compile, router rỗng mount dưới `/v1`
- [ ] CI job api có service Postgres + chạy migration trước test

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
- `crates/api/Cargo.toml`
- `Cargo.lock`
- `crates/api/src/lib.rs`
- `crates/api/src/config.rs`
- `crates/api/src/db.rs`
- `crates/api/migrations/0001_installs.sql`
- `crates/api/tests/db_migrate.rs`
- `crates/api/src/me.rs`
- `crates/api/src/installs.rs`
- `crates/api/src/billing/mod.rs`
- `crates/api/src/billing/play.rs`
- `crates/api/src/billing/verify.rs`
- `crates/api/src/notify/mod.rs`
- `crates/api/src/notify/push_routes.rs`
- `crates/api/src/notify/select.rs`
- `crates/api/src/notify/fcm.rs`
- `crates/api/src/notify/cron.rs`
- `.github/workflows/ci.yml`

## Notes
- Migration gate áp dụng (`db_tool: other`, `migration_required: true`). Số migration giữ chỗ: 0002 billing (L10), 0003 push (L13).
- Worktree cần DB riêng → cân nhắc điền `worktree_setup_cmd` (project-config) trước khi chạy layer này.
- Replan: khai báo trước MỌI crate backend Phase 4/5 (vd `jsonwebtoken`/auth service account cho Play Developer API + FCM HTTP v1). Sau Layer 6 không task nào sửa `Cargo.toml`/`Cargo.lock`.
