# Task 10: CI GitHub Actions (api + mobile)

## Layer
1

## Type
build (initial)

## Requirements
R-71

## OQ Gate
none

## Description
Workflow CI chạy trên push/PR vào `staging`: job `api` (fmt check, clippy -D warnings, check, test, docker build) và job `mobile` (pnpm install frozen, typecheck, lint, test). Lệnh lấy **nguyên văn** từ `.context/project-config.md`.

## Dependencies
- layer-0-task-01 (crate api)
- layer-0-task-02 (app + scripts)

## Acceptance Criteria
- [ ] File YAML hợp lệ (actionlint nếu có; nếu không → review tay + ghi residual)
- [ ] Job api chạy đúng `api_lint`, `api_typecheck`, `cargo test -p weather-api`; job mobile chạy đúng `install`, `web_typecheck`, `web_lint`, `pnpm --dir apps/mobile test`
- [ ] Cache cargo + pnpm store; toolchain theo `rust-toolchain.toml`; Node/pnpm version cố định
- [ ] Không dùng secret ở job test (fixture provider, không gọi OWM)
- [ ] Job api build Docker image (`docker build -f crates/api/Dockerfile .`) — residual layer-0-task-01
- [ ] Job `security` (rustsec/audit-check + cargo-deny) xanh: `cargo deny check` chạy local PASS (user duyệt mở scope `deny.toml` 2026-11-29)
- [ ] Thêm `babel-preset-expo` (~ theo Expo SDK 58) làm devDependency trực tiếp của `apps/mobile` (hiện chỉ resolve nhờ hoisting — residual layer-0-task-02); `pnpm --dir apps/mobile install --frozen-lockfile` sạch

## Verify
- Chạy local tương đương các bước (api + mobile) — đã có ở task khác; xác nhận CI xanh sau khi user push (push không tự động)

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed

## Files to Create/Modify
- `.github/workflows/ci.yml`
- `apps/mobile/package.json` (chỉ thêm devDependency `babel-preset-expo`)
- `apps/mobile/pnpm-lock.yaml`
- `deny.toml` (user duyệt 2026-11-29: allow `CDLA-Permissive-2.0` + xử lý wildcard path-deps để job security xanh)
- `Cargo.toml`, `Cargo.lock`, `crates/{api,core,tools}/Cargo.toml`, `crates/api/src/weather/provider.rs`, `crates/api/tests/weather_normalize.rs` (user duyệt 2026-11-29: `publish = false` + bỏ chrono — decisions #12, #13; làm trên layer-1-integration)

## Notes
- Repo có sẵn `.github/` của template — chỉ thêm `ci.yml`, không sửa workflow template khác.
- Postgres service cho CI thêm ở Layer 5 (task 09).

## Verification Summary (2026-11-29)
- Trên `layer-1-integration` (9 task khác đã merge): `cargo deny check` = advisories/bans/licenses/sources ok; `cargo fmt --all --check`, `cargo clippy -p weather-api --all-targets -- -D warnings`, `cargo check`, `cargo test -p weather-api` PASS (51); `pnpm --dir apps/mobile install --frozen-lockfile/typecheck/lint/test` PASS (151); `cargo build -p weather-api --release` OK.
- Review: r1 PASS w/ MINOR (job security bị xoá) → r2 FAIL (cargo-deny license + wildcard) → escalate user → r3 STRICT PASS.

## Residual Risk
- actionlint + `docker build` chưa chạy local (Docker daemon tắt / bị chặn) → chỉ xác nhận khi CI GitHub chạy sau khi user push.
- First green CI chỉ xác nhận được sau push (không auto push).
- `allow-wildcard-paths = true` + `publish = false`: nếu sau này publish crate nào phải bỏ `publish = false` và thay path-dep bằng version.
- Workspace còn warning manifest cũ (unused `dioxus`, empty `repository`) — không chặn.
