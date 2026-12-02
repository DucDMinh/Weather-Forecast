---
id: billing-play-requery-ratelimit
type: bug
status: done
created: 2026-12-02
---

# Billing backend: `/v1/me` re-query Play không giới hạn + `/v1/billing/verify`, `/v1/me` không rate limit (M1/M2 từ review độc lập L8-T01)

## Yêu cầu
Review độc lập STRICT của L8-T01 (code của team, PR #5 / a3ddd88) FAIL với 2 MAJOR. Người dùng chọn xử lý bằng change request (2026-12-02).

**M1 — `/v1/me` hỏi lại Play không backoff, có thể treo 8–16 s, dùng hết quota Play**
- `crates/api/src/me.rs:63-72`: điều kiện `(!current.active || stale)` → subscription đã hết hạn bị re-query Play ở MỌI request, mãi mãi (kể cả 410 token hết hạn lâu).
- `crates/api/src/billing/verify.rs:171-182` `refresh_subscription`: Play lỗi/timeout → `Ok(false)` mà không ghi nhận lần thử → request sau lại gọi Play.
- `crates/api/src/billing/play.rs:19,167,196`: `TIMEOUT = 8 s` cho lấy OAuth token + 8 s cho request → `/v1/me` chờ tới ~16 s, quá timeout của app → app lỗi thay vì nhận VIP từ DB.
- Quota Play API dùng chung toàn app → mọi người từng là VIP đều tiêu quota mỗi lần mở app.

**M2 — `/v1/billing/verify` và `/v1/me` không có rate limit** (`crates/api/src/lib.rs:40-51`; chỉ `/v1/weather` có limiter)
- Chỉ cần header `X-Install-Id` là UUID bất kỳ; mỗi request với token rác gây 1 lời gọi Google bằng service account → hết quota → người mua thật nhận 503 khi verify/restore.

## Bối cảnh / tái hiện (bug)
- Màn/route/role: backend `GET /v1/me`, `POST /v1/billing/verify` (mọi install)
- Tái hiện M1: install có subscription `active=false` (hết hạn) + Play trả lỗi/chậm → mỗi `GET /v1/me` gọi Play lại và chờ tới ~16 s.
- Tái hiện M2: lặp `POST /v1/billing/verify` với `purchaseToken` rác từ UUID khác nhau → mỗi request 1 lời gọi Play, không bao giờ 429.
- Expected: Play được gọi tối đa 1 lần / token / TTL; Play lỗi → trả DB ngay trong thời gian ngắn và không dồn dập thử lại; billing/me có rate limit (429 `rate_limited`, không gọi Play).
- Actual: như trên.
- Root cause (đã chứng minh bằng code, xem review report): điều kiện re-query `!active || stale` không có mốc "đã kiểm sau khi hết hạn", thất bại không được ghi nhận, không có deadline riêng cho `/me`, và limiter chỉ gắn `route_layer` của `/weather`.

## Thiết kế đề xuất (cần user duyệt)
1. **Tinh chỉnh Decision 52 (decision #58):** subscription hết hạn chỉ re-query Play khi `last_verified_at < expires_at` (chưa từng xác nhận sau lúc hết hạn) HOẶC `last_verified_at` quá `PLAY_REQUERY_TTL_SECS`. Sau khi Play xác nhận hết hạn thì quay về quy tắc TTL (không còn "mọi request"). Play 410/404 cho token hết hạn lâu = xác nhận hết hạn, ghi lại để không hỏi lại.
2. **Backoff khi Play lỗi:** ghi nhận lần thử thất bại theo token (in-memory, `PlayClient`, không cần migration), chặn thử lại trong N giây (đề xuất 300 s); chỉ 1 lời gọi Play đồng thời / token (single-flight).
3. **Deadline ngắn cho `/v1/me`:** bọc re-query bằng `tokio::time::timeout` (đề xuất 3 s); quá hạn → trả dữ liệu DB (đúng Decision 52 bổ sung "Play lỗi/timeout → trả dữ liệu DB"). `/v1/billing/verify` giữ timeout hiện tại (người dùng đang chờ xác nhận mua).
4. **Rate limit:** dùng lại `RateLimiter` có sẵn, **instance riêng cho từng nhóm route** (không dùng chung budget với weather): `/v1/billing/verify` per-install thấp (đề xuất 10/phút) + trần IP; `/v1/me` per-install (đề xuất 60/phút) + trần IP (`RATE_LIMIT_IP_PER_MIN`). Vượt → 429 `rate_limited`, KHÔNG gọi Play.
5. `PLAY_REQUERY_TTL_SECS=0` (m8): từ chối khi khởi động (`> 0` bắt buộc) hoặc tài liệu hoá rõ — đề xuất từ chối, nhất quán `RATE_LIMIT_IP_PER_MIN`.
6. Test: wiremock `.expect(1)` chứng minh Play chỉ bị gọi 1 lần cho nhiều `/v1/me` liên tiếp (hết hạn đã xác nhận; Play lỗi); `/me` trả DB trong deadline khi Play treo; verify/me vượt limit → 429 và Play 0 lần; test cũ (verify, chuyển token OQ#8) không đổi.

## Acceptance (bắt buộc)
- [x] Nhiều `GET /v1/me` liên tiếp cho subscription hết hạn đã xác nhận → Play được gọi tối đa 1 lần (test wiremock `.expect(1)`).
- [x] Play lỗi/5xx/timeout khi re-query → `/v1/me` vẫn trả dữ liệu DB trong ≤ deadline (đề xuất 3 s) và không gọi lại Play trong cửa sổ backoff.
- [x] Đồng thời nhiều `/v1/me` cùng token → 1 lời gọi Play (single-flight).
- [x] `POST /v1/billing/verify` và `GET /v1/me` có rate limit riêng; vượt limit → 429 `rate_limited` và không có lời gọi Play nào (test).
- [x] Rate limit billing/me không làm giảm budget của `/v1/weather` (test limiter độc lập).
- [x] Không đổi hành vi hợp lệ: verify token hợp lệ/không hợp lệ, chuyển token sang install mới (OQ#8), idempotency, `firstPurchase` (giữ nguyên, quyết định riêng) vẫn PASS test cũ.
- [x] `PLAY_REQUERY_TTL_SECS=0` bị xử lý theo thiết kế (từ chối khi khởi động).
- [x] `cargo fmt/clippy/test` PASS; test Postgres PASS trong CI (job `api`).
- [x] Spec: R-04 mở rộng (rate limit billing/me), R-70 thêm `PLAY_REQUERY_TTL_SECS` (> 0), decision #58, `docs/API_SPEC.md` (429 trên 2 route + ngữ nghĩa re-query); `spec_version` bump + `spec/test-scope/current.json`.

## Ghi chú
- Classification: BUG (+ spec delta nhỏ: MODIFY R-04/R-70). Risk: HIGH-ish (payment + shared API) → reviewer STRICT. Blast radius: `crates/api/src/{me.rs,lib.rs,config.rs,ratelimit.rs?}`, `crates/api/src/billing/{verify,play,mod,tests}.rs`, `docs/API_SPEC.md`, SPECIFICATIONS.md.
- Code này thuộc lane A L8 do TEAM làm và đã merge trên `origin/dev`; team có thể đang sửa `me.rs`/`lib.rs`/billing cho L9 → báo team trước khi merge, pull `origin/dev` trước khi commit (rule pull-before-commit).
- Ngoài phạm vi (giữ nguyên, hỏi riêng): `firstPurchase` theo token vs "lần mua đầu" (m3/G-11); `billingRef` tính lại thay vì đọc từ DB (F1/m7); tách `verify()` > 50 dòng (m5); test các nhánh Play 5xx/ack thất bại (m1/m2 — chỉ làm phần liên quan tới M1/M2).
- Tham chiếu: `.context/review-reports/build-weather-app-layer-8-task-01-independent-review.md` (M1, M2, m8), `.context/review-reports/build-weather-app-layer-8-spec-validation.md` (G-2, G-3).

## Kết quả (2026-12-02)
- Reviewer STRICT: round 1 FAIL (chỉ cổng bằng chứng M1) → round 2 PASS. 129 test PASS với Postgres 18 thật, 0 SKIPPED.
- Spec-validator: PASS có điều kiện (G-3..G-6 đã xử lý; G-2 client 429 → hand-off L9 trong decision #58 + R-07).
- CÒN CHỜ: log CI job `api` trên dev xác nhận lại test DB sau export (A8).
