# Task 02: App: startup step 4 + đồng bộ đăng ký push khi đổi vị trí/ngôn ngữ/cài đặt

## Layer
14

## Type
build (initial)

## Requirements
R-60 (step 4), R-61, R-23 (auto lang → PUT lại)

## OQ Gate
**OQ#7** (điều kiện mưa 1–2h + nội dung tóm tắt)

## Description
Step 4: xin quyền thông báo sau khi paywall đóng (chỉ khi user đã bật / lần đầu). Hook `usePushSync`: đổi vị trí đang chọn, ngôn ngữ (kể cả `auto` đổi theo máy), cài đặt thông báo → PUT lại; tắt → DELETE.

## Dependencies
- layer-13-task-04
- layer-13-task-05
- layer-12-task-02 (startup step 3)

## Acceptance Criteria
- [ ] Jest: step 4 chỉ sau khi paywall đóng
- [ ] Jest: đổi vị trí/ngôn ngữ/loại → 1 PUT (debounce)
- [ ] Jest: tắt chung → DELETE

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
- `apps/mobile/src/push/usePushSync.ts`
- `apps/mobile/src/push/usePushSync.test.ts`
- `apps/mobile/src/startup/startupSequence.ts`

## Notes
- (none)
