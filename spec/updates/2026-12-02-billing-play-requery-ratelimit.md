# Spec Update — 2026-12-02 billing-play-requery-ratelimit
**spec_version:** 1.4.0 → 1.5.0 (MINOR)
**Trigger:** bug-fix + feature-update (CR-010, review độc lập L8-T01 M1/M2)
**Requirements:** SỬA R-04 (thêm rate limit riêng cho `POST /v1/billing/verify` và `GET /v1/me`, vượt → 429 và không gọi Play); SỬA R-07 (re-query Play chỉ khi bản ghi hết hạn chưa xác nhận sau lúc hết hạn hoặc quá TTL; backoff khi Play lỗi; single-flight; deadline ngắn cho `/v1/me`); SỬA R-70 (thêm env `PLAY_REQUERY_TTL_SECS`, mặc định 21600, > 0). Decision 52 được tinh chỉnh bởi decision #58. Contract response của `/v1/me` và `/v1/billing/verify` giữ nguyên; thêm khả năng trả 429 `rate_limited`.
**Ảnh hưởng:** backend `me.rs`, `lib.rs`, `config.rs`, `billing/{verify,play,mod}.rs`, `ratelimit`; `docs/API_SPEC.md`; test billing/me/ratelimit.
