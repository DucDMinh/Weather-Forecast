# Task 02: VIP store (cache local `/v1/me`, trạng thái unknown) + client `/v1/me`

## Layer
7

## Lane
A

## Mapped from
- L10-T04 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-45, R-06 (client)

## OQ Gate
OQ#8 + OQ#9 — **gate: không chặn (user 2026-11-30)**: gate cũ chỉ theo layer; code theo contract `/v1/me` trong `docs/API_SPEC.md`, mock HTTP, không phụ thuộc nội dung quyết định OQ.

## Description
Store VIP: `unknown` lúc đầu, cache `/v1/me` local; `setVipFromVerify()` ghi VIP ngay (ads dừng lập tức) rồi refetch.

## Contract `/v1/me` (chốt 2026-12-01, decision #52 — dùng CHUNG cho layer-7-task-01 và layer-7-task-02)
- `GET /v1/me`, header `X-Install-Id` (UUID). Thiếu/sai định dạng → **400 `invalid_params`** (envelope R-10).
- 200: `{ "vip": { "active": bool, "productId"?: string, "expiresAt"?: number, "willRenew"?: bool }, "billingRef": string }` — camelCase (đóng gap G6). `expiresAt` = unix **giây**. `productId`/`expiresAt`/`willRenew` vắng khi install chưa có subscription; `willRenew` vắng khi chưa biết.
- Install chưa có trong DB → upsert `installs` rồi trả `vip.active=false`. `billingRef = hex(HMAC-SHA256(BILLING_REF_SECRET, install_id))`, ổn định cho cùng install.
- Chọn subscription: bản ghi của install có `superseded_by IS NULL`, `expires_at` lớn nhất. `active = expires_at > now()` (OQ#8: install verify sau cùng sở hữu token — chuyển = UPDATE install_id, làm ở L8 verify; `superseded_by` chỉ cho chuỗi linkedPurchaseToken).
- Backend không cấu hình `DATABASE_URL` hoặc lỗi DB → **503 `upstream_unavailable`** (không thêm code lỗi mới).
- App (task-02): mọi response ≠ 200 hoặc lỗi mạng → giữ giá trị cache (nếu có) hoặc ở `unknown`; không bao giờ suy ra VIP=false từ lỗi.

## Dependencies
- layer-1-task-08 (api client)
- Contract `/v1/me` trong `docs/API_SPEC.md` (KHÔNG chờ layer-7-task-01 — test mock HTTP)

## Acceptance Criteria
- [x] Jest: unknown → không ads (trừ banner onboarding) — qua selector. Evidence: `apps/mobile/src/premium/vipStore.test.ts` "vip ads gating" (`selectAdsAllowed`)
- [x] Jest: verify OK → VIP true ngay, rồi refetch. Evidence: `vipStore.test.ts` "setVipFromVerify" (VIP set trước khi `fetchMe` resolve; refetch được gọi)
- [x] Persist + rehydrate. Evidence: `vipStore.test.ts` "vip store persistence" (ghi `weather-vip`, rehydrate, status rác → unknown)

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test` (phần pnpm của test_command)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [x] Code written (chỉ trong scope)
- [x] Tests added + pass
- [x] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/premium/vipStore.ts`
- `apps/mobile/src/api/me.ts`
- `apps/mobile/src/premium/vipStore.test.ts`
- `apps/mobile/src/api/me.test.ts` (thêm)

## Notes
- (none)

## Verification summary
- `pnpm --dir apps/mobile typecheck` → PASS (tsc --noEmit, không lỗi).
- `pnpm --dir apps/mobile lint` → PASS (eslint ., không cảnh báo).
- `pnpm --dir apps/mobile test` → PASS: 38 suites, 892 tests (gồm `api/me.test.ts` 12 case và `premium/vipStore.test.ts` 18 case mới; phần còn lại là suite có sẵn).
- Đổi tên status `free` → `non-vip` theo quyết định coordinator; `VipStatus` export từ `premium/vipStore.ts` (cùng union với ads policy). Re-run sau đổi: typecheck PASS, lint PASS, test 38 suites / 892 tests PASS.
- Không đụng package.json / lockfile / `crates/api/**` / `docs/API_SPEC.md` / `.context/decisions.md`. Chưa stage/commit.

## Verification summary (fix round 1 — reviewer round 1 STRICT FAIL)
- MAJOR (late rehydrate overwrite): `vipStore.ts` tracks `writtenThisSession` (không persist). Merge giữ state hiện tại khi phiên này đã ghi; `refresh()` `await useVipStore.waitForHydration()` trước khi fetch. `setVipFromVerify` vẫn đồng bộ. Test hồi quy trong `vipStore.test.ts` "late rehydrate vs state written this session". Đã mutation-check: bỏ guard → test verify FAIL; khôi phục → PASS.
- MINOR (validate persisted keys): `me.ts` tách `parseVipInfo`; merge chỉ đọc key đã biết, `vip` không hợp lệ → null, `status vip` không có vip → unknown, `billingRef` không phải string → null. Test: "rehydrate validates persisted keys" (3 case).
- MINOR (comment): sửa "Free →" thành "Non-vip →"; thêm doc: consumer phải đọc qua `selectVipStatus`.
- Kết quả: typecheck PASS, lint PASS, test 38 suites / 897 tests PASS.
- Residual: không dedupe in-flight refresh (theo yêu cầu, để residual).

## Residual risk
- `/v1/me` chưa có backend đối chiếu thật: test dùng HTTP mock theo contract decision #52. L7-A1/L7-B cần xác nhận shape khớp khi chạy end-to-end.
- Trạng thái dùng `'non-vip'` (khớp `vipStatus` trong `src/ads/bannerPolicy.ts` / `interstitialPolicy.ts`). Kiểu `VipStatus` được export từ `premium/vipStore.ts`, cùng union. Chưa nối ads policy (L8-B sở hữu).
- VIP có `expiresAt` đã qua → `selectVipStatus` trả `unknown` (không phải `non-vip`). Quyết định có chủ đích (không suy non-vip khi chưa hỏi lại server); chưa có spec nào nói rõ.
- `refresh()` không tự chạy khi khởi động app; caller (L8-B / layout) phải gọi. Không có dedupe request in-flight: hai refresh song song, response về sau ghi đè (chủ đích, để residual).
- Trạng thái `vip` đã lưu có thể còn sau khi hết hạn; consumer phải dùng `selectVipStatus`.
- Ads modules chưa tồn tại; `selectAdsAllowed` chưa có consumer.
