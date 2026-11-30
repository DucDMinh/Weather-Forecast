# Task 01: Play Developer API client + `POST /v1/billing/verify` (idempotent)

## Layer
8

## Lane
A

## Mapped from
- L11-T02 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-07, R-10 (`purchase_invalid`)

## OQ Gate
**OQ#8** (token đã gắn install khác) + **OQ#9** (RTDN hay re-query)
- **OQ#9 (RTDN hay re-query Play API) PHẢI CHỐT TRƯỚC KHI BẮT ĐẦU task này** (Q4 của replan 2026-11-30 còn mở). Nếu chọn re-query → task này nối Play client vào `me.rs` (`GET /v1/me`).

## Description
Client subscriptionsv2 (service account từ env), verify **trước** acknowledge, gắn vào install, trả VIP + `firstPurchase`; idempotent qua `billing_events`; xử lý token đã gắn install khác theo OQ#8.

## Dependencies
- layer-7-task-01 (bảng billing, installs, `/v1/me`)

## Acceptance Criteria
- [ ] Test (Play API mock): valid → VIP active; expired → không; pending → không acknowledge; token lặp → không bản ghi trùng (R-07 AC)
- [ ] Token không hợp lệ → 400 `purchase_invalid`
- [ ] Không log token/secret

## Verify
- `cargo check -p weather-api --all-targets` (api_typecheck)
- `cargo fmt --all --check && cargo clippy -p weather-api --all-targets -- -D warnings` (api_lint)
- `cargo test -p weather-api` (phần cargo của test_command)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `crates/api/src/billing/play.rs`
- `crates/api/src/billing/verify.rs`
- `crates/api/tests/billing_verify.rs`
- `crates/api/src/config.rs` (bổ sung replan 2026-11-30)
- `crates/api/src/me.rs` (bổ sung replan 2026-11-30)
- `docs/API_SPEC.md` (bổ sung replan 2026-11-30)

## Notes
- Không tự thêm endpoint RTDN khi OQ#9 chưa chốt là RTDN (spec R-07).
- Replan: `config.rs` (env service account Play), `me.rs` (chỉ khi OQ#9 = re-query), `docs/API_SPEC.md` (reconcile as-built) thêm vào Files.
