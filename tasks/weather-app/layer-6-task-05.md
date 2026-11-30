# Task 05: External-activity tracker

## Layer
6

## Lane
B

## Mapped from
- L5-T08 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-25, R-42, R-44

## OQ Gate
none

## Description
`lib/externalActivity`: `runExternal(kind, fn)` đánh dấu đang ở hoạt động ngoài app (Đánh giá, Chia sẻ, In-App Review, màn quyền hệ thống, mở trình duyệt pháp lý) trong suốt lúc gọi + cửa sổ quay lại; policy interstitial/paywall đọc cờ này. In-App Review không trả kết quả → coi là external-activity suốt lúc gọi API.

## Dependencies
- layer-5

## Acceptance Criteria
- [ ] Jest: trong `runExternal` → `isExternal()` true; sau khi app active lại + cửa sổ → false
- [ ] Jest: fn ném lỗi → cờ vẫn được xoá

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
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/lib/externalActivity.ts`
- `apps/mobile/src/lib/externalActivity.test.ts`

## Notes
- (none)
