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

## Notes
- Repo có sẵn `.github/` của template — chỉ thêm `ci.yml`, không sửa workflow template khác.
- Postgres service cho CI thêm ở Layer 5 (task 09).
