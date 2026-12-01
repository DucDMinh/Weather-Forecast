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
**OQ#8 + OQ#9: ĐÃ CHỐT 2026-12-01 (decision #52)**: OQ#8 chuyển token sang install mới; OQ#9 re-query Play API, không RTDN. Task này nối Play client vào `me.rs` (`GET /v1/me`) để re-query.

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

## Hand-off từ layer-7-task-01 (STRICT review round 1, 2026-12-01)
- F1: `/v1/me` tính lại `billingRef` từ secret hiện tại, trong khi `installs.billing_ref` giữ giá trị lúc tạo (`ON CONFLICT DO NOTHING`). Nếu sau này đổi `BILLING_REF_SECRET` thì 2 nguồn lệch nhau. Khi đụng `me.rs` ở L8, cân nhắc trả giá trị đã lưu (`SELECT billing_ref`, không dùng `DO UPDATE ... RETURNING`).
- F9: `play_subscriptions.updated_at` không có trigger, code verify/re-query phải tự set `updated_at = now()`.
- F3: `/v1/me` upsert install cho mọi UUID và không có rate limit (R-04 chỉ áp cho `/v1/weather`). Nên thêm giới hạn theo IP qua change request trước release.
- F4: chưa có test cho "có pool nhưng DB lỗi → 503". Bổ sung khi mở rộng `me.rs`.
- (L7 phase validation G-1) Chuyển token sang install mới (OQ#8) = `UPDATE play_subscriptions SET install_id = <mới>, updated_at = now()` trên chính bản ghi token (token là PK). `superseded_by` CHỈ dùng cho chuỗi `linkedPurchaseToken` (đặt trên bản ghi token cũ). Upsert `installs` trước khi insert subscription (FK).
- (G-3, decision #52 bổ sung) TTL re-query: env `PLAY_REQUERY_TTL_SECS`, mặc định **21600 (6 giờ)**. `/v1/me` re-query Play khi bản ghi hết hạn hoặc `now - last_verified_at > TTL`; Play lỗi/timeout → trả dữ liệu DB hiện có (không 503).
- (G-6) `installs::current_subscription` chưa trả `token`/`last_verified_at`, cần mở rộng cho re-query.
