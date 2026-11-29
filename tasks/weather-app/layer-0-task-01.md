# Task 01: Backend skeleton `crates/api` (Axum) + /healthz + error contract + module stubs

## Layer
0

## Type
build (initial)

## Requirements
R-00, R-01, R-10, R-71 (fmt/clippy pass)

## OQ Gate
none

## Description
Tạo crate `weather-api` (member Cargo workspace) với Axum + tokio: đọc config từ env, `GET /healthz`, kiểu lỗi chung `{ error: { code, message } }` (R-10), Dockerfile. Tạo sẵn **file stub rỗng** cho mọi module backend của demo (weather/*, geo/*, ratelimit) và mount sẵn `weather::router()` + `geo::router()` (router rỗng) để các task layer sau chỉ sửa file module của mình, không đụng `lib.rs` (tránh conflict khi chạy song song). Khai báo sẵn **mọi dependency demo** trong `crates/api/Cargo.toml` để task sau không phải sửa Cargo.toml/Cargo.lock.

## Dependencies
- none (layer đầu)

## Acceptance Criteria
- [ ] `cargo build -p weather-api` pass; `crates/core`, `crates/tools` không bị sửa
- [ ] Integration test `tests/healthz.rs`: `GET /healthz` → 200
- [ ] Unit test `error.rs`: 6 code R-10 map đúng HTTP status (`invalid_params` 400, `purchase_invalid` 400, `not_found` 404, `rate_limited` 429, `upstream_unavailable` 503, `quota_exceeded` 503) và serialize đúng `{ "error": { "code", "message" } }`
- [ ] Config đọc từ env: `WEATHER_CACHE_TTL_SECS` (mặc định 600), `WEATHER_PROVIDER` (`fixture` | `owm`, mặc định `fixture`), `GEONAMES_PATH`, địa chỉ bind/port; thiếu env bắt buộc → lỗi khởi động rõ ràng, không panic mơ hồ
- [ ] Module stub (rỗng nhưng compile): `weather/{mod,model,normalize,provider,cache,routes}.rs`, `geo/{mod,index}.rs`, `ratelimit.rs`; `lib.rs` mount `weather::router()` + `geo::router()` dưới `/v1`
- [ ] Dependencies khai sẵn: axum, tokio, tower, tower-http, serde, serde_json, reqwest (rustls, json), thiserror, anyhow, tracing, tracing-subscriber, chrono, deunicode (hoặc tương đương fold dấu); dev-deps: tower (ServiceExt), http-body-util, wiremock
- [ ] `docker build -f crates/api/Dockerfile .` pass (nếu máy không có Docker → ghi residual risk, CI sẽ build)

## Verify
- `cargo check -p weather-api --all-targets` (api_typecheck)
- `cargo fmt --all --check && cargo clippy -p weather-api --all-targets -- -D warnings` (api_lint)
- `cargo test -p weather-api` (phần cargo của test_command)

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed

## Files to Create/Modify
- `Cargo.toml`
- `Cargo.lock`
- `crates/api/Cargo.toml`
- `crates/api/src/main.rs`
- `crates/api/src/lib.rs`
- `crates/api/src/config.rs`
- `crates/api/src/error.rs`
- `crates/api/src/weather/mod.rs`
- `crates/api/src/weather/model.rs`
- `crates/api/src/weather/normalize.rs`
- `crates/api/src/weather/provider.rs`
- `crates/api/src/weather/cache.rs`
- `crates/api/src/weather/routes.rs`
- `crates/api/src/ratelimit.rs`
- `crates/api/src/geo/mod.rs`
- `crates/api/src/geo/index.rs`
- `crates/api/tests/healthz.rs`
- `crates/api/Dockerfile`
- `.dockerignore`

## Notes
- Task scaffold → vượt 1–3 file là có chủ đích (stub module giúp layer sau chạy song song không conflict).
- Layer 0: worktree chưa có `apps/mobile` → chỉ chạy phần cargo của `test_command`; đủ lệnh sau merge layer.
- Chưa có Postgres/sqlx ở demo (Phase 4 mới cần) → không thêm sqlx ở đây.
- Tên env mới `WEATHER_PROVIDER`, `GEONAMES_PATH`, bind/port: là **đề xuất của graph** (spec chưa có) → ghi `.context/decisions.md` khi user duyệt plan.
- Rust skill: `.claude/skills/rust-guidelines/SKILL.md` (thiserror/anyhow, tokio, test layout).

## Verification Summary (2026-11-29)
- Builder + reviewer + dispatcher (integration): `cargo fmt --all --check` PASS · `cargo clippy -p weather-api --all-targets -- -D warnings` PASS · `cargo check -p weather-api --all-targets` PASS · `cargo test -p weather-api` PASS (7 unit + 1 integ) · `cargo build -p weather-api --release` PASS.
- Startup: thiếu `GEONAMES_PATH` / `PORT=abc` → exit 1 có message rõ, không panic; smoke `/healthz` = 200 `ok`.
- Review: STRICT PASS round 1 (5 MINOR). Commit 49e1a69.
- Quyết định: `weather::router(&Config)`/`geo::router(&Config)`/`app(&Config)` trả `anyhow::Result<Router>`; `Config::from_lookup`; env mới `GEONAMES_PATH` (required), `WEATHER_PROVIDER` (fixture|owm, default fixture), `WEATHER_CACHE_TTL_SECS` (600), `BIND_ADDR`, `PORT` (8080) — chưa có trong R-70.

## Residual Risk
- `docker build -f crates/api/Dockerfile .` chưa chạy (Docker daemon tắt) → CI (layer-1-task-10).
- `tests/healthz.rs` trỏ `GEONAMES_PATH` tới `tests/fixtures/cities_sample.txt` — file do layer-1-task-04 tạo, phải giữ đúng path.
- Dockerfile default `GEONAMES_PATH=/app/data/cities15000.txt` nhưng chưa COPY data → container sẽ exit khi geo load ở startup (layer-1-task-04 / devops).
- `WEATHER_PROVIDER=owm` chưa bắt buộc `OWM_API_KEY` (layer-1-task-01); `ConfigError::Invalid` echo raw value → không dùng cho env secret.
- `[lints.cargo] unused_dependencies = "allow"` có thể no-op → bỏ khi mọi dep đã dùng.
