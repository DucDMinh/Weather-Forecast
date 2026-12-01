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

## Contract `/v1/me` (chốt 2026-12-01, decision #52 — dùng CHUNG cho layer-7-task-01 và layer-7-task-02)
- `GET /v1/me`, header `X-Install-Id` (UUID). Thiếu/sai định dạng → **400 `invalid_params`** (envelope R-10).
- 200: `{ "vip": { "active": bool, "productId"?: string, "expiresAt"?: number, "willRenew"?: bool }, "billingRef": string }` — camelCase (đóng gap G6). `expiresAt` = unix **giây**. `productId`/`expiresAt`/`willRenew` vắng khi install chưa có subscription; `willRenew` vắng khi chưa biết.
- Install chưa có trong DB → upsert `installs` rồi trả `vip.active=false`. `billingRef = hex(HMAC-SHA256(BILLING_REF_SECRET, install_id))`, ổn định cho cùng install.
- Chọn subscription: bản ghi của install có `superseded_by IS NULL`, `expires_at` lớn nhất. `active = expires_at > now()` (OQ#8: install verify sau cùng sở hữu token — chuyển = UPDATE install_id, làm ở L8 verify; `superseded_by` chỉ cho chuỗi linkedPurchaseToken).
- Backend không cấu hình `DATABASE_URL` hoặc lỗi DB → **503 `upstream_unavailable`** (không thêm code lỗi mới).
- App (task-02): mọi response ≠ 200 hoặc lỗi mạng → giữ giá trị cache (nếu có) hoặc ở `unknown`; không bao giờ suy ra VIP=false từ lỗi.

## Dependencies
- layer-6-task-01 (Postgres + stub `installs.rs`/`me.rs`)

## Acceptance Criteria
- [x] `sqlx migrate run` sạch trên DB rỗng và trên DB có 0001 — sqlx CLI không có local; thay bằng test `migrations_apply_cleanly_on_empty_schema` + `migration_0002_applies_on_database_already_at_0001_and_keeps_installs` (chạy `raw_sql` 0001→0002 trong schema riêng) — PASS với TEST_DATABASE_URL
- [x] Test: billingRef ổn định cho cùng install_id; install mới upsert idempotent — `billing_ref_is_stable_per_install_and_differs_across_installs_and_secrets`, `upsert_install_is_idempotent` — PASS
- [x] Inspect migration: không destructive — `0002_billing.sql` chỉ `CREATE TABLE` + `CREATE INDEX`, không DROP/ALTER
- [x] Test: install mới → active=false + billingRef ổn định — `new_install_is_inactive_with_billing_ref_and_no_subscription_fields` — PASS
- [x] Test: subscription hết hạn → active=false — `expired_subscription_is_inactive_and_unknown_renewal_is_omitted` (expires_at = now() - 1 day, không sleep) — PASS
- [x] Field mới optional (R-10) — `productId`/`expiresAt`/`willRenew` `skip_serializing_if`; test `new_install_...` đối chiếu JSON chính xác `{"vip":{"active":false},...}`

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

## Chốt thêm cho builder (session chính, 2026-12-01)
- OQ Gate: **đã chốt** (decision #52) — OQ#8 chuyển token sang install mới; OQ#9 re-query Play API (không RTDN). Phần gọi Play ở layer-8-task-01.
- Migration `0002_billing.sql` **chỉ additive**: `play_subscriptions(token TEXT PK, product_id TEXT NOT NULL, install_id UUID NOT NULL REFERENCES installs, expires_at TIMESTAMPTZ NOT NULL, will_renew BOOLEAN NULL, acknowledged BOOLEAN NOT NULL DEFAULT false, superseded_by TEXT NULL, last_verified_at TIMESTAMPTZ NOT NULL DEFAULT now(), created_at, updated_at)` + index `install_id`; `billing_events(id BIGSERIAL PK, event_key TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, purchase_token TEXT NULL, install_id UUID NULL, created_at)`. Không DROP/ALTER bảng cũ.
- sqlx: dùng **runtime** `sqlx::query`/`query_as` (KHÔNG `query!` macro — cargo check/clippy phải chạy được khi không có DATABASE_URL).
- `BILLING_REF_SECRET`: thêm vào `config.rs` (Debug redacted như `OwmApiKey`), **bắt buộc chỉ khi `DATABASE_URL` có giá trị**; thiếu khi có DB → lỗi khởi động rõ ràng. Cập nhật bảng env đầu `config.rs` + `crates/api/README.md`.
- Files bổ sung: `crates/api/src/config.rs`, `crates/api/README.md`, `crates/api/src/lib.rs` (nếu cần truyền secret/pool cho router me), `crates/api/src/error.rs` (nếu cần), `.context/decisions.md` đã ghi.
- `docs/API_SPEC.md`: thêm mục `/v1/me` as-built theo Contract trên; dòng bảng §5 `POST /v1/billing/verify` bỏ "(OQ#8, OQ#9)" thay bằng "decision #52"; gap G6 → đã chốt camelCase.

## Verification summary (builder, 2026-12-01)
Env: `TEST_DATABASE_URL=postgres://weather:weather@127.0.0.1:5432/weather?sslmode=disable`.
- `cargo fmt --all --check` → exit 0
- `cargo clippy -p weather-api --all-targets -- -D warnings` → Finished, 0 warning (chỉ warning workspace `repository` có sẵn)
- `cargo check -p weather-api --all-targets` → Finished
- `cargo test -p weather-api` WITH TEST_DATABASE_URL → lib 50 pass; `db_migrate` 3 pass; `installs_repo` 4 pass; `me_api` 7 pass; các test khác pass; 0 fail
- `cargo test -p weather-api` WITHOUT TEST_DATABASE_URL → lib 50 pass; `installs_repo` 4 pass (DB case skip sớm); `me_api` 7 pass (no-DB cases chạy thật: 400 + 503 qua `app()`); 0 fail
- `me.rs` unit: 2 pass (shape JSON: field optional vắng, camelCase)
- Migration inspect: `0002_billing.sql` chỉ `CREATE TABLE` / `CREATE INDEX`, không DROP/ALTER/DELETE → không HIGH_RISK_MIGRATION
- sqlx CLI không có local → không chạy `sqlx migrate run`. Thay vào đó: test chạy `raw_sql` 0001→0002 trong schema riêng; test DB public schema được áp 0001+0002 một lần bằng raw SQL để `db_migrate` (đã có sẵn, cần bảng `installs`) chạy được.

## Residual risk
- Public schema của `TEST_DATABASE_URL` đã có bảng `installs`/`play_subscriptions`/`billing_events` nhưng KHÔNG có bản ghi `_sqlx_migrations` (áp bằng raw SQL). `sqlx migrate run` sau này trên DB này sẽ lỗi "relation already exists" — cần reset DB test hoặc `sqlx migrate` trên DB sạch trước CI.
- Bảng `installs` lưu `billing_ref` lúc tạo; `ON CONFLICT DO NOTHING` nghĩa là đổi `BILLING_REF_SECRET` không cập nhật hàng cũ, còn response `billingRef` luôn tính lại từ secret hiện tại → lệch nếu rotate secret (cần quyết định khi rotate).
- `db_migrate::migration_creates_installs...` phụ thuộc DB đã migrate (hành vi có sẵn, không đổi).
- `/v1/me` chỉ đọc DB; gọi Play re-query (OQ#9) và verify token (OQ#8 chuyển install) để layer-8.
- Test DB cases không tự skip khi DB chưa migrate public: chúng dùng schema riêng nên không phụ thuộc public.

## Deviations
- `crates/api/Cargo.toml`: thêm feature `v4` cho `uuid` (test dùng `Uuid::new_v4`); không thêm crate mới, `Cargo.lock` chỉ thêm 1 edge `uuid → getrandom 0.4.3`.
- `crates/api/tests/common/schema.rs` (file mới) + `pub mod schema;` trong `tests/common/mod.rs`: helper schema riêng cho DB test.
- `crates/api/tests/db_migrate.rs`: helper `test_config` thêm `BILLING_REF_SECRET` (bắt buộc khi có DATABASE_URL). Không đổi assertion.
- Migration tests đặt trong `installs_repo.rs` (đúng file trong scope), không tạo file test mới ngoài danh sách.

## Review
- Round 1 STRICT **PASS** (`.context/review-reports/build-weather-app-layer-7-task-01-round-1-review.md`): 0 CRITICAL/MAJOR. MINOR F1–F9 chuyển thành hand-off ở `tasks/weather-app/layer-8-task-01.md` (F1, F3, F4, F9). F2 (`uuid` v4 nên để ở dev-deps) và F5–F8 để residual.
- Session chính chạy lại với Postgres thật (`TEST_DATABASE_URL`): installs_repo 4 PASS (0.60s), me_api 7 PASS (1.01s), db_migrate 3 PASS. Mọi suite khác PASS.
