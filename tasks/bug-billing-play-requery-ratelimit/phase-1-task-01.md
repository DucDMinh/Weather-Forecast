# Task 01: Giới hạn gọi Play ở `/v1/me` + rate limit cho `/v1/billing/verify` và `/v1/me` (CR-010)

## Type
bug (+ spec delta nhỏ R-04/R-07/R-70, spec 1.5.0, decision #58)

## Classification / Risk
- Work item type: BUG · Severity: HIGH (quota Play dùng chung, người mua thật có thể nhận 503; `/v1/me` treo ~16 s)
- Scope: backend billing/me (`crates/api`) + `docs/API_SPEC.md` + `crates/api/README.md`
- Root cause category: thiếu giới hạn tài nguyên ngoài (quota/timeout/retry) + điều kiện re-query quá rộng
- Review level expected: STRICT (payment/subscription, API dùng chung, concurrency)
- Blast radius: `GET /v1/me`, `POST /v1/billing/verify`, `PlayClient`, `ratelimit`, config. Không đổi contract response; thêm khả năng trả 429. KHÔNG đụng weather/geo/notify, mobile app, migrations.
- Doc impact: `docs/API_SPEC.md` (429 trên 2 route + ngữ nghĩa re-query), `crates/api/README.md` (env). `SPECIFICATIONS.md`/`decisions.md` (#58) đã cập nhật ở session chính.
- Decision impact: decision #58 (đã ghi)
- Ghi chú: code lane A L8 do TEAM viết (PR #5); đọc kỹ trước khi sửa, giữ nguyên hành vi hợp lệ.

## Phase
1

## Bằng chứng root cause (đã kiểm bằng code, KHÔNG cần điều tra lại)
- M1a `crates/api/src/me.rs:~63-72`: `if (!current.active || stale) && refresh_subscription(...)` → bản ghi hết hạn bị re-query Play ở MỌI request.
- M1b `crates/api/src/billing/verify.rs:~171-182` `refresh_subscription`: Play lỗi/không parse được → `Ok(false)` mà không ghi nhận lần thử.
- M1c `crates/api/src/billing/play.rs:19,167,196`: `TIMEOUT = 8s` cho OAuth token + 8s cho request → `/v1/me` có thể chờ ~16 s.
- M2 `crates/api/src/lib.rs:40-51` (`assemble_app`): chỉ router weather có `route_layer(rate_limit)`; `me::router()`/`billing::router()` không có.
- m8 `crates/api/src/config.rs:~201-206`: `PLAY_REQUERY_TTL_SECS` parse "non-negative" → 0 hợp lệ (= gọi Play mọi `/v1/me`).
- Review: `.context/review-reports/build-weather-app-layer-8-task-01-independent-review.md` (M1, M2, m8).

## Thiết kế (đã chốt với user — decision #58; KHÔNG tự đổi; con số là mặc định, đặt thành hằng/config ở MỘT chỗ)
1. **Điều kiện re-query** (hàm thuần, nhận `now`, unit test): re-query khi `stale` (`age >= requery_ttl_secs`) HOẶC (`!active` VÀ `last_verified_at < expires_at`, tức chưa từng xác nhận sau lúc hết hạn). Bản ghi hết hạn đã xác nhận sau lúc hết hạn → chỉ theo TTL. Play trả "token không còn / hết hạn lâu" (404/410/InvalidPurchase khi re-query) = xác nhận hết hạn: ghi `last_verified_at = now` (KHÔNG đổi trạng thái/expiry/active) để không hỏi lại trước TTL. Kiểm cách `play.rs` ánh xạ status → `PlayError` trước khi chọn; nếu 400/404/410 cùng thành `InvalidPurchase` thì xử lý chung và ghi chú lý do.
2. **Backoff khi Play lỗi** (Unavailable/timeout/không parse): ghi nhận lần thử thất bại theo token trong `PlayClient` (in-memory, KHÔNG migration), chặn thử lại token đó 300 s (hằng `REQUERY_FAILURE_BACKOFF`). Map phải có chặn kích thước/evict mục hết hạn; không log token; ưu tiên lưu hash của token nếu đã có crate sẵn (KHÔNG thêm crate mới vào Cargo.toml).
3. **Single-flight**: tại một thời điểm chỉ 1 lời gọi re-query Play cho mỗi token; request đồng thời khác bỏ qua Play và trả dữ liệu DB. Dùng RAII guard để nhả khoá kể cả khi future bị huỷ/timeout.
4. **Deadline `/v1/me`**: bọc re-query bằng `tokio::time::timeout(ME_REQUERY_DEADLINE = 3 s)`; quá hạn → coi như thất bại (ghi backoff) và trả dữ liệu DB (Decision 52 bổ sung). `/v1/billing/verify` GIỮ nguyên timeout hiện tại.
5. **Rate limit**: dùng lại `RateLimiter` + middleware `rate_limit` (`route_layer`, giống weather) với instance RIÊNG cho mỗi nhóm: `POST /v1/billing/verify` = 10 req/phút/install, `GET /v1/me` = 60 req/phút/install; cả hai `.with_ip_limit(config.rate_limit_ip_per_min.get())`. Cần đưa `Config` vào `billing::router(..)`/`me::router(..)` và cập nhật `lib.rs::assemble_app`. Vượt → 429 `rate_limited` và KHÔNG tới handler (không gọi Play). Budget tách khỏi `/v1/weather`.
6. **`PLAY_REQUERY_TTL_SECS` phải > 0**: 0 → `ConfigError::Invalid { var: "PLAY_REQUERY_TTL_SECS", expected: "positive integer (seconds)" }`. Giữ mặc định 21600 và kiểu field hiện có để giảm churn.
7. Không đổi: `firstPurchase`, `billingRef` (F1), logic chuyển token OQ#8, idempotency, `verify()` (không refactor tách hàm trong task này), contract response.

## Test bắt buộc
- Unit: hàm điều kiện re-query (active+fresh, active+stale, expired-chưa-xác-nhận, expired-đã-xác-nhận trong TTL, expired-đã-xác-nhận quá TTL); backoff (thất bại → chặn → hết hạn backoff); single-flight guard (nhả khi drop); config `PLAY_REQUERY_TTL_SECS=0` → Invalid, mặc định 21600 vẫn đúng.
- Rate limit không cần DB: `POST /v1/billing/verify` vượt 10/phút và `GET /v1/me` vượt 60/phút → 429 `rate_limited`, wiremock Play `.expect(0)` cho các request bị chặn; budget weather không bị ảnh hưởng (limiter độc lập); IP ceiling áp dụng.
- Cần DB (CI có `TEST_DATABASE_URL`): nhiều `GET /v1/me` liên tiếp với bản ghi hết hạn đã xác nhận → wiremock `.expect(1)` (hoặc 0 nếu trong TTL); Play lỗi → `/v1/me` vẫn trả DB và request kế trong cửa sổ backoff không gọi Play (`.expect(1)` tổng); Play treo > deadline → `/v1/me` trả DB trong ≤ ~3–4 s; đồng thời N request cùng token → 1 lời gọi. Test DB mới PHẢI in dòng `SKIPPED: TEST_DATABASE_URL not set` khi bỏ qua (không return im lặng).
- Test cũ của billing/me/ratelimit/weather phải PASS không đổi hành vi (ngoại trừ chỉnh cần thiết cho chữ ký router).

## Acceptance Criteria
- [ ] Nhiều `GET /v1/me` liên tiếp cho subscription hết hạn đã xác nhận → Play tối đa 1 lần.
- [ ] Play lỗi/5xx/timeout khi re-query → `/v1/me` trả dữ liệu DB trong ≤ deadline; không gọi lại Play trong cửa sổ backoff.
- [ ] Đồng thời nhiều `/v1/me` cùng token → 1 lời gọi Play (single-flight).
- [ ] `POST /v1/billing/verify` và `GET /v1/me` có rate limit riêng; vượt → 429 `rate_limited`, 0 lời gọi Play.
- [ ] Budget `/v1/weather` độc lập với billing/me.
- [ ] Hành vi hợp lệ cũ không đổi (verify hợp lệ/không hợp lệ, OQ#8, idempotency).
- [ ] `PLAY_REQUERY_TTL_SECS=0` → lỗi khởi động rõ; mặc định 21600.
- [ ] `cargo fmt --all --check`, `cargo clippy -p weather-api --all-targets -- -D warnings`, `cargo test -p weather-api --no-fail-fast` PASS (test cần DB: ghi rõ cái nào không chạy được local; CI chạy).
- [ ] `docs/API_SPEC.md`: 429 `rate_limited` cho `/v1/me` + `/v1/billing/verify` (bảng lỗi §2, mục rate limit §3.3, §4A, §4B), mô tả re-query (hết hạn chưa xác nhận / TTL / backoff / deadline); `crates/api/README.md`: env `PLAY_REQUERY_TTL_SECS`, `GOOGLE_PLAY_PACKAGE`, `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, và 2 hằng giới hạn. Không để dòng cũ còn nói "Phase 4" sai sự thật nếu nằm trong đoạn bạn sửa.

## Files được phép sửa (manifest)
`crates/api/src/{me.rs, lib.rs, config.rs, ratelimit.rs}`, `crates/api/src/billing/{mod.rs, verify.rs, play.rs, tests.rs}`, `crates/api/tests/{me_api.rs, ratelimit.rs}` (+ file test mới trong `crates/api/tests/` hoặc module test trong `crates/api/src`), `docs/API_SPEC.md`, `crates/api/README.md`.
KHÔNG sửa: `SPECIFICATIONS.md`, `.context/*`, `spec/*`, `Cargo.toml`/`Cargo.lock` (không thêm crate), migrations, `apps/mobile/*`, `crates/api/src/weather/*`, `.github/*`, `crates/api/Dockerfile`. KHÔNG đọc/in `.env.local`. KHÔNG gọi Google/OWM thật. KHÔNG dừng server cổng 8080 của user.

## Verification summary
- `cargo fmt --all --check`: PASS (exit 0).
- `cargo clippy -p weather-api --all-targets -- -D warnings`: PASS (only the unrelated workspace `repository` manifest warning).
- `cargo test -p weather-api --no-fail-fast`: PASS. 129 tests passed across all binaries (lib 66, integration 63), 0 failed. Doc tests: 0 run, 1 ignored (pre-existing).
- Round 1 MINOR fixes (reviewer STRICT round 1, no BLOCKER/MAJOR):
  - m2: `crates/api/README.md` `RATE_LIMIT_IP_PER_MIN` row now says it applies to `/v1/weather`, `/v1/billing/verify`, `/v1/me`, each with its own bucket.
  - m3: `concurrent_me_requests_for_one_token_share_one_play_call` raises the Play delay from 500 ms to 2 s so the three requests overlap the in-flight call (still under the 3 s deadline).
  - m4: `expired_row_is_asked_once_and_then_served_from_db` now reads `expiresAt` and `last_verified_at` from the DB before and after, asserting `expiresAt` is unchanged and `last_verified_at` advanced.
  - m5: `docs/API_SPEC.md` §4A (câu ở dòng ~546, mô tả verify) states each Play call has an 8 s timeout; verify worst case is 8 s for the OAuth token plus 8 s for the request.
  - m1 (splitting the test file) and m6 are deliberately skipped.
  - Re-run after the fixes: `cargo fmt --all --check` exit 0; `cargo clippy -p weather-api --all-targets -- -D warnings` exit 0; `cargo test -p weather-api --no-fail-fast` 129 passed, 0 failed (lib 66, integration 63), doc tests 1 ignored.
- New DB-gated tests are NOT run locally (no `TEST_DATABASE_URL`). They print `SKIPPED: TEST_DATABASE_URL not set`, visible only with `--nocapture` because cargo hides passing-test stdout. CI runs them (`.github/workflows/ci.yml` sets `TEST_DATABASE_URL`).
  - `billing::tests::expired_row_is_asked_once_and_then_served_from_db`
  - `billing::tests::play_outage_serves_db_and_backs_off_the_token`
  - `billing::tests::slow_play_is_cut_off_by_the_me_deadline`
  - `billing::tests::concurrent_me_requests_for_one_token_share_one_play_call`
  - `billing::tests::verifies_and_transfers_tokens_and_refreshes_vip`, updated (see Residual risk)

## Repro Verification
- Original repro: install có subscription hết hạn + Play lỗi/chậm → mỗi `GET /v1/me` gọi Play lại và chờ tới ~16 s; lặp `POST /v1/billing/verify` token rác từ nhiều UUID không bao giờ 429.
- Expected: Play gọi tối đa 1 lần/token/TTL (hoặc backoff khi lỗi); `/me` trả DB trong deadline; verify/me bị 429 khi vượt, không gọi Play.
- Actual before fix (captured locally, same tests that now pass):
  - M2: `verify_is_rate_limited_per_install_before_play_is_called` → 11th request returned 400, expected 429.
  - M2: `me_is_rate_limited_per_install_and_billing_budgets_do_not_touch_weather` → 61st `/v1/me` returned 503, expected 429.
  - M2: `verify_ip_ceiling_caps_rotating_install_ids` → 3rd request returned 400, expected 429.
  - m8: `config::tests::play_requery_ttl_defaults_to_six_hours_and_rejects_zero` → `PLAY_REQUERY_TTL_SECS=0` returned Ok, expected `Invalid`.
  - M1: no DB-free test can reproduce it before the fix. The DB-gated re-query tests are not runnable locally (see below).
- Actual after fix: toàn bộ test PASS với Postgres THẬT (xem Evidence): 129 passed, 0 failed, 0 dòng `SKIPPED`.
- Evidence:
  - Ngày 2026-12-02, session chính dựng container `postgres:18` tạm (user/db `weather`, cổng 55432, cùng cấu hình job `api` của CI), áp `crates/api/migrations/0001_installs.sql` + `0002_billing.sql` bằng psql (CI dùng `sqlx migrate run`), rồi `TEST_DATABASE_URL=… cargo test -p weather-api --no-fail-fast -- --nocapture --test-threads=1` → **129 passed, 0 failed**, `grep -c SKIPPED` = 0. Container đã xoá.
  - 5 test DB-gated đã CHẠY THẬT và PASS: `expired_row_is_asked_once_and_then_served_from_db` (Play ≤ 1 lần, `expiresAt` không đổi, `last_verified_at` tăng), `play_outage_serves_db_and_backs_off_the_token` (Play lỗi → trả DB, không gọi lại trong backoff), `slow_play_is_cut_off_by_the_me_deadline` (≤ deadline 3 s), `concurrent_me_requests_for_one_token_share_one_play_call` (single-flight, `.expect(1)`), `verifies_and_transfers_tokens_and_refreshes_vip` (OQ#8 + idempotency không đổi).
  - Test của team cần DB cũng PASS (`installs_repo`, `me_api`, `db_migrate::migration_creates_installs_and_configured_server_starts` sau khi migrate).
  - Lần chạy đầu `db_migrate` FAIL (`relation "installs" does not exist`) vì DB tạm chưa migrate — test ghi rõ "CI runs `sqlx migrate run` before this test"; không liên quan CR-010. Chạy lại sau migrate: PASS.
  - M2/m8 (không cần DB): `verify_is_rate_limited_per_install_before_play_is_called` (Play đúng 10 lần, request thứ 11 → 429), `me_is_rate_limited_per_install_and_billing_budgets_do_not_touch_weather` (61st → 429), `verify_ip_ceiling_caps_rotating_install_ids`, `config::tests::play_requery_ttl_defaults_to_six_hours_and_rejects_zero`.
  - Chưa có: log CI thật trên dev (sẽ có sau khi user duyệt commit + export).
- Status: **PASS** (M1, M2, m8 đều có bằng chứng chạy thật; chờ CI xác nhận lại sau export)

## Lệch thiết kế / ghi chú
- Chốt 1: `needs_requery` trừ đệm 1 s khi so `last_verified_at` với `expires_at`, vì `expires_at_unix` làm tròn tới giây. Không có đệm, một lần check ghi ngay sau lúc hết hạn có thể bị coi là chưa xác nhận và gây re-query mỗi request. Hệ quả: chỉ cửa sổ ≤ 1 s cuối trước khi hết hạn bị coi là đã xác nhận, nên gia hạn được phát hiện theo TTL.
- Chốt 2: `Ok(None)` (ví dụ PENDING) và lỗi parse cũng bật backoff 300 s, không chỉ lỗi Play. Lý do: tránh gọi Play lặp mỗi request.
- Chốt 2: giới hạn bảng backoff 4096 token. Khi đầy, không ghi lần lỗi mới (không evict cưỡng bức). Token nằm ngoài bảng vẫn bị gọi Play mỗi request, giới hạn bởi số hàng subscription thật.
- Chốt 3: single-flight giữ `RequeryTicket` (RAII) qua cả `tokio::time::timeout`. Future bị huỷ cũng nhả slot.
- Verify KHÔNG dùng backoff hay deadline 3 s (đúng thiết kế); `verify()` không refactor.
- Test cũ `verifies_and_transfers_tokens_and_refreshes_vip` bị đổi, cần thiết theo thiết kế:
  - Trước lần refresh thành công sau 503 thêm `play.forget_requery_backoff()` (test-only seam). Backoff 300 s sẽ chặn đúng lần đó.
  - Fixture "expired" thêm `last_verified_at = now() - 2 minutes` để mô tả "xác minh trước khi hết hạn". Nếu không, `last_verified_at` mới hơn `expires_at` và row được coi là đã xác nhận.
  - Test này cũng là DB-gated, chưa chạy local.
- Các test DB mới in `SKIPPED: TEST_DATABASE_URL not set` thay vì return im lặng. Test cũ vẫn return im lặng như trước (không thuộc phạm vi đổi).
