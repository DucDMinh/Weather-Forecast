# Task 01: `firstPurchase` theo INSTALL (không theo token) trong `POST /v1/billing/verify` (CR-011)

## Type
bug (hành vi lệch SPECIFICATIONS R-46) + làm rõ spec (1.5.1, decision #60)

## Classification / Risk
- Work item type: BUG · Severity: MEDIUM (số liệu attribution Adjust bị đếm thừa; không ảnh hưởng quyền VIP)
- Scope: backend `crates/api/src/billing/verify.rs` (+ `billing/tests.rs`) + `docs/API_SPEC.md` §4B
- Root cause category: cờ suy ra từ sự kiện idempotency của TOKEN thay vì từ "install đã từng được báo mua chưa"
- Review level expected: STRICT (payment/attribution, transaction + concurrency)
- Blast radius: `POST /v1/billing/verify` (chỉ field `firstPurchase`). KHÔNG đổi shape response, KHÔNG migration, KHÔNG đụng `me.rs`, rate limit, backoff của CR-010, mobile.
- Doc impact: `docs/API_SPEC.md` §4B (dòng ~554). `SPECIFICATIONS.md` (R-07/R-46) + `.context/decisions.md` (#60) đã cập nhật ở session chính.
- Decision impact: decision #60 (đã ghi)
- Ghi chú: code billing là lane A của TEAM + CR-010 vừa sửa quanh đây; đọc `git diff`/file hiện tại trước, giữ nguyên mọi hành vi khác.

## Phase
1

## Bằng chứng root cause (đã kiểm, KHÔNG cần điều tra lại)
- `crates/api/src/billing/verify.rs` (nhánh có subscription hợp lệ, ~dòng 140-170): `INSERT INTO billing_events (event_key = event_key("verify", token), kind 'verify', purchase_token, install_id) SELECT ... ON CONFLICT (event_key) DO NOTHING` rồi `first_purchase: reported.rows_affected() == 1` ⇒ `true` một lần MỖI TOKEN.
- Nhánh không có subscription hợp lệ (cuối hàm) trả `first_purchase: false`.
- `billing_events.install_id` đã tồn tại (migration 0002), có sẵn dữ liệu của mọi sự kiện `verify` cũ.
- Change doc: `spec/changes/2026-12-02-first-purchase-per-install.md`.

## Thiết kế (đã chốt, KHÔNG tự đổi)
1. Trong CÙNG transaction của `verify()`, TRƯỚC khi INSERT sự kiện `verify`: lấy khoá theo install (đọc phần transaction hiện có để tái dùng khoá nếu đã có; nếu chưa thì `SELECT 1 FROM installs WHERE install_id = $3 FOR UPDATE` hoặc `pg_advisory_xact_lock` theo `install_id`) để hai token khác nhau của cùng install verify đồng thời không cùng thấy "chưa có".
2. Kiểm `EXISTS (SELECT 1 FROM billing_events WHERE kind = 'verify' AND install_id = $3 AND purchase_token IS DISTINCT FROM $2)` ⇒ `install_da_mua`.
3. `first_purchase = (INSERT sự kiện affected == 1) AND NOT install_da_mua`. Nhớ: sự kiện chỉ được INSERT khi hàng `play_subscriptions` thuộc install, `superseded_by IS NULL` và `expires_at > now()` (điều kiện hiện có — GIỮ NGUYÊN) nên token pending/không hợp lệ/hết hạn không ghi sự kiện và không "ăn" lượt đầu.
4. Hành vi phải giữ: replay cùng token cùng install → `false`; token chuyển sang install mới theo OQ#8 (sự kiện `verify:<token>` đã có) → `false`; install KHÁC verify token của chính nó lần đầu → `true`; cài lại app (install id mới) mua token MỚI → `true` (giới hạn đã chấp nhận, ghi vào docs).
5. KHÔNG migration, KHÔNG đổi chữ ký hàm công khai, KHÔNG refactor `verify()` (đã dài — chỉ thêm tối thiểu; nếu cần có thể rút phần mới thành hàm nhỏ `install_already_reported(tx, install_id, token)`).

## Test bắt buộc (cần DB)
Postgres tạm đã dựng sẵn: `TEST_DATABASE_URL='postgres://weather:weather@127.0.0.1:55433/weather?sslmode=disable'` (đã áp migration 0001+0002; các test billing tự tạo schema riêng qua `schema::migrated_schema`). Chạy `cargo test -p weather-api --no-fail-fast -- --nocapture` với biến này; KHÔNG được còn dòng `SKIPPED` cho test mới. Viết test (wiremock Play, theo mẫu `billing/tests.rs`):
- install mới + token hợp lệ đầu → `firstPurchase: true`.
- verify lại cùng token → `false`.
- token thứ hai cùng install (có `linkedPurchaseToken` trỏ token đầu; và một ca token mới không link) → `false`, VIP vẫn đúng.
- install khác, token riêng → `true`.
- restore token cũ trên install mới (OQ#8) → `false` (test cũ có thể đã bao phủ — kiểm và bổ sung assert nếu thiếu).
- hai token khác nhau, CÙNG install, verify ĐỒNG THỜI (`tokio::join!`) → tối đa MỘT `true`.
- token pending / không hợp lệ rồi token hợp lệ → token hợp lệ vẫn `true`.
- Chứng minh test FAIL trước fix (ít nhất ca "token thứ hai cùng install" và ca đồng thời) rồi PASS sau fix; ghi vào Repro Verification.
- Test cũ của billing/me/ratelimit/weather giữ nguyên PASS (chỉ chỉnh assert `firstPurchase` cũ nếu chúng khẳng định "mỗi token một lần" — ghi rõ chỗ đã chỉnh).

## Acceptance Criteria
- [ ] Các hành vi ở bảng "Thiết kế" mục 3–4 đúng, có test DB thật chạy PASS (không SKIPPED).
- [ ] Hai token khác nhau cùng install verify đồng thời → tối đa 1 `true`.
- [ ] Không migration; shape response `/v1/billing/verify` không đổi; không đụng `me.rs`/rate limit/backoff.
- [ ] `cargo fmt --all --check`, `cargo clippy -p weather-api --all-targets -- -D warnings`, `cargo test -p weather-api --no-fail-fast` PASS (với TEST_DATABASE_URL ở trên).
- [ ] `docs/API_SPEC.md` §4B: định nghĩa mới của `firstPurchase` (theo install; replay/resubscribe/restore → false; giới hạn "install mới mua token mới = true"), bỏ câu "một lần trên mỗi token".

## Files được phép sửa (manifest)
`crates/api/src/billing/verify.rs`, `crates/api/src/billing/tests.rs`, `docs/API_SPEC.md`.
KHÔNG sửa: `SPECIFICATIONS.md`, `.context/*`, `spec/*`, `Cargo.toml`/`Cargo.lock`, migrations, `me.rs`, `play.rs` (trừ khi bắt buộc — nếu cần, DỪNG và báo), `apps/mobile/*`, `.github/*`. KHÔNG đọc/in `.env.local`. KHÔNG gọi Google/OWM thật. KHÔNG dừng server cổng 8080. KHÔNG xoá/đụng container Docker khác ngoài `weather-cr011-pg` (session chính sẽ xoá).

## Verification summary
- Code: `verify.rs` thêm `lock_install` (advisory lock `install:<id>`, lấy TRƯỚC `upsert_install`), `install_reported_other` (EXISTS verify event của token khác cùng install), `first_purchase = inserted && !install_reported_other`. Không migration, không đổi shape, không đụng `me.rs`/`play.rs`.
- `cargo fmt --all --check`: PASS.
- `cargo clippy -p weather-api --all-targets -- -D warnings`: PASS (exit 0).
- `cargo test -p weather-api --no-fail-fast` với `TEST_DATABASE_URL`: 132 passed, 0 failed, 0 SKIPPED.
- `cargo test -p weather-api --no-fail-fast` không có `TEST_DATABASE_URL`: 132 passed, 0 failed (các test DB return sớm, không kiểm chứng; chỉ có tác dụng khi có DB).
- Test mới (DB thật): `first_purchase_is_reported_once_per_install`, `second_token_waits_for_install_lock_then_sees_first_report`, `simultaneous_tokens_of_one_install_report_first_purchase_at_most_once`. Test cũ không đổi assert.
- Round 2 (sửa theo review round 1): MINOR-1 khôi phục `docs/API_SPEC.md` dòng 117 về nguyên văn HEAD (diff chỉ còn §4B). MINOR-3: test đồng thời assert đúng `reported == 1` + `vip.active` cả hai response; Play mock có delay 200 ms để hai request chồng nhau (không đảm bảo tuyệt đối — exact-one đúng mọi trường hợp, serialization chứng minh bởi `second_token_waits_for_install_lock...`). Bỏ qua MINOR-2, MINOR-4 theo chỉ đạo.
- Round 2 kết quả: `cargo fmt --all --check` PASS; `cargo clippy -p weather-api --all-targets -- -D warnings` PASS; `cargo test -p weather-api --no-fail-fast -- --nocapture --test-threads=1` với TEST_DATABASE_URL chạy 5 lần liên tiếp: mỗi lần 132 passed, 0 failed, 0 SKIPPED (không flaky).
- Phát hiện thêm (pre-existing): `upsert_install` (`ON CONFLICT (install_id) DO NOTHING`) không chặn được race khi hai verify đồng thời cho install MỚI: request thứ hai va chạm UNIQUE `installs_billing_ref_key` → 503 `database unavailable` (đã xác nhận bằng log lỗi tạm, đã gỡ). Lock theo install lấy trước upsert đã chặn race này.

## Repro Verification
- Original repro: install A verify token T1 (→ `true`), huỷ rồi resubscribe/đổi gói, Play cấp T2 → verify T2 cùng install A → `true` lần nữa ⇒ `Aj_Purchase` bắn thừa.
- Expected: T2 cùng install → `false`.
- Actual before fix: `true` (cờ theo token: `rows_affected() == 1`). Test `first_purchase_is_reported_once_per_install` FAIL: `resubscribe-token on <install A>` → `left: true, right: false`.
- Actual after fix: `false` cho `resubscribe-token` và `unlinked-token` cùng install A; VIP vẫn active; test PASS.
- Evidence:
  - FAIL trước fix: `first_purchase_is_reported_once_per_install` (tests.rs, assert firstPurchase của resubscribe-token); `second_token_waits_for_install_lock_then_sees_first_report` panic ở `assert!(!racing.is_finished())` — verify token-b không chờ install lock (deterministic); `simultaneous_tokens...` FAIL 503 do race upsert (lỗi có sẵn, xem trên).
  - PASS sau fix: cả 3 test mới PASS trong lần chạy full với DB (132/132).
- Status: PASS (test DB thật đã chạy PASS, không SKIPPED).
- Residual risk: (1) giới hạn đã chấp nhận: cài lại app (install id mới) + token mới → `true`, đã ghi API_SPEC §4B; (2) test khoá phụ thuộc `install_lock_key` (cùng module), đổi key phải đổi test; (3) `upsert_install` vẫn có race cho các install khác nhau có billing_ref trùng (không thể xảy ra vì billing_ref là HMAC theo install); (4) chưa review độc lập, STRICT reviewer cần xem thứ tự lock (token locks → install lock → upsert) để chắc không deadlock.
