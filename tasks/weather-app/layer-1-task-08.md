# Task 08: API client + install id (`X-Install-Id`) + parse lỗi R-10

## Layer
1

## Type
build (initial)

## Requirements
R-06 (install_id + header), R-10, R-30 (client)

## OQ Gate
none

## Description
Client fetch tới `EXPO_PUBLIC_API_URL` với header `X-Install-Id` (UUID ẩn danh sinh lần đầu bằng expo-crypto, lưu AsyncStorage), timeout, parse envelope lỗi R-10 thành `ApiError` có kiểu (`offline` | mã server), JSON typed generic.

## Dependencies
- layer-0-task-02 (deps, env)
- layer-0-task-03 (mã lỗi)

## Acceptance Criteria
- [ ] Jest: install id sinh 1 lần, ổn định qua các lần gọi/khởi động (mock storage)
- [ ] Jest: mọi request có header `X-Install-Id`
- [ ] Jest: 4xx/5xx có envelope → `ApiError.code` đúng (`invalid_params`, `rate_limited`, `upstream_unavailable`, `quota_exceeded`, `not_found`); lỗi mạng/timeout → `kind: offline`
- [ ] Base URL thiếu → lỗi rõ ràng lúc gọi (không crash lúc import)

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test` (phần pnpm của test_command)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed

## Files to Create/Modify
- `apps/mobile/src/api/client.ts`
- `apps/mobile/src/api/installId.ts`
- `apps/mobile/src/api/client.test.ts`

## Notes
- Không gửi user id cho bất kỳ SDK nào (R-40) — install id chỉ dùng cho backend.

## Verification Summary (2026-11-29)
- Builder + dispatcher re-run: typecheck/lint/test PASS (2 suites, 21 tests). Reviewer STRICT PASS r1.

## Residual Risk
- HTTP 204 không body hiện thành `ApiError{server,204,unknown}` → xử lý khi có endpoint push (layer-13).
- AsyncStorage lỗi → caller nhận plain Error, không phải ApiError.
- Test chưa assert header Accept/Content-Type.
- Không validate response schema (cast `as T`).
