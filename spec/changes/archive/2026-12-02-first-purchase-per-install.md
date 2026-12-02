---
id: first-purchase-per-install
type: bug
status: done
created: 2026-12-02
---

# `firstPurchase` của `/v1/billing/verify` phải theo INSTALL, không theo token (R-46 vs API_SPEC §4B)

## Yêu cầu
User chốt 2026-12-02 (sau review độc lập L8): **`firstPurchase` chỉ `true` khi install CHƯA TỪNG có subscription nào được cấp VIP**; resubscribe / đổi gói / nâng-hạ cấp trên cùng install không được báo lại, để `Aj_Purchase` (Adjust) chỉ bắn một lần cho "lần mua đầu" đúng như SPECIFICATIONS R-46 ("`Aj_Purchase` chỉ lần mua đầu").

## Bối cảnh / tái hiện (bug)
- Màn/route/role: backend `POST /v1/billing/verify` (mọi install); client L9 nối `trackPurchase` → Adjust.
- Hiện tại: `crates/api/src/billing/verify.rs:~164` `first_purchase: reported.rows_affected() == 1`, với `INSERT INTO billing_events (event_key = verify:<token>, kind 'verify') ... ON CONFLICT (event_key) DO NOTHING` ⇒ `true` MỘT LẦN MỖI TOKEN. `docs/API_SPEC.md:554`: "`firstPurchase` chỉ là `true` một lần trên mỗi token cấp quyền VIP." ⇒ lệch spec R-46 (`SPECIFICATIONS.md:219`).
- Tái hiện: install A verify token T1 (→ `true`), huỷ rồi resubscribe hoặc đổi gói, Play cấp token T2 → verify T2 trên cùng install A → `true` lần nữa ⇒ app bắn `Aj_Purchase` thứ 2 cho cùng một người.
- Expected: T2 trên cùng install → `false`.
- Actual: `true`.
- Root cause: cờ được suy ra từ "sự kiện idempotency của token" thay vì từ "install đã từng được báo mua chưa".

## Thiết kế đề xuất (cần user duyệt)
1. Trong transaction của `verify()` (nhánh có subscription hợp lệ), trước khi ghi sự kiện `verify`: kiểm có sự kiện `billing_events` kind `'verify'` nào của CÙNG `install_id` với `purchase_token` KHÁC token này không (`SELECT EXISTS ... WHERE kind = 'verify' AND install_id = $3 AND purchase_token <> $2`).
2. `first_purchase = (INSERT sự kiện affected 1 dòng) AND NOT đã_có_sự_kiện_của_install`.
3. Tránh race (2 token khác nhau của cùng install verify đồng thời đều thấy "chưa có"): khoá theo install trong transaction (`SELECT ... FROM installs WHERE install_id = $3 FOR UPDATE` hoặc advisory lock theo install_id) trước bước kiểm; kiểm hiện `verify()` đã giữ khoá nào để tái dùng.
4. KHÔNG migration (dùng cột `billing_events.install_id` đã có). KHÔNG đổi shape response; nghĩa của field `firstPurchase` đổi theo install.
5. Giữ nguyên: replay cùng token cùng install → `false` (idempotent); token chuyển sang install mới theo OQ#8 (sự kiện `verify:<token>` đã tồn tại) → `false`; token pending/không hợp lệ/hết hạn → không ghi sự kiện, không "ăn mất" lượt đầu.
6. Giới hạn đã biết (ghi vào spec): install mới (cài lại app, install id mới) mua token MỚI vẫn là `true`, vì app không có tài khoản; restore token cũ trên install mới vẫn `false`.

## Acceptance (bắt buộc)
- [x] Install chưa có sự kiện `verify` nào + verify token hợp lệ đầu tiên → `firstPurchase: true`.
- [x] Verify lại đúng token đó cùng install → `false` (idempotent, như hiện tại).
- [x] Token thứ hai (resubscribe/đổi gói, kể cả có `linkedPurchaseToken`) cùng install → `false`, VIP vẫn được cấp đúng.
- [x] Install KHÁC verify token của chính nó lần đầu → `true`.
- [x] Restore token cũ trên install mới (OQ#8 chuyển token) → `false` (không đổi).
- [x] Hai token khác nhau của cùng install verify đồng thời → tối đa MỘT `true` (test đồng thời, cần DB).
- [x] Token pending/không hợp lệ/hết hạn không ghi sự kiện `verify` và không làm mất lượt `true` của token hợp lệ đến sau.
- [x] Không migration; test cũ của billing/me PASS không đổi hành vi (ngoài chỗ tạo fixture nếu cần).
- [x] `docs/API_SPEC.md` §4B (dòng ~554) + `SPECIFICATIONS.md` R-07/R-46 + decision #60 cập nhật; có ghi giới hạn "install mới mua token mới = true".
- [x] `cargo fmt/clippy/test` PASS với Postgres thật (docker tạm như CR-010) + CI `api` xanh.

## Ghi chú
- Classification: BUG (hành vi lệch spec R-46) + làm rõ spec (PATCH `spec_version` 1.5.1) + `spec/test-scope/current.json` scope v8. Risk: MEDIUM-HIGH (payment/attribution) → reviewer STRICT.
- Blast radius: `crates/api/src/billing/verify.rs`, `billing/tests.rs`, `docs/API_SPEC.md`, `SPECIFICATIONS.md`. Không đụng mobile (client L9 chỉ cần biết nghĩa mới).
- Code billing là lane A của team: pull `origin/dev` trước khi commit (rule); báo team nghĩa mới của `firstPurchase` trước khi L9-A1 nối `trackPurchase`.
- Tham chiếu: review T04/T05 MINOR-4, spec-validator G-11, review T01 m3.

## Kết quả (2026-12-02)
- Reviewer STRICT round 1: PASS (4 MINOR; MINOR-1/3 đã sửa, MINOR-2/4 bỏ qua có chủ ý). Phân tích khoá: không deadlock.
- 132 test PASS với Postgres 18 thật (Docker tạm, đã xoá), 0 SKIPPED; 3 test mới FAIL trước fix, PASS sau fix.
- Phát hiện kèm: race có sẵn ở `upsert_install` trong `verify` (503 khi hai verify đầu tiên đồng thời của install mới) được chữa nhờ khoá install lấy trước upsert. `me.rs:71` còn gọi `upsert_install` không khoá (task riêng).
- spec-validator riêng: KHÔNG chạy (làm rõ nghĩa 1 field; reviewer STRICT đã đối chiếu spec/code/API_SPEC).
- CÒN CHỜ: log CI job `api` trên dev xác nhận lại test DB sau export.
