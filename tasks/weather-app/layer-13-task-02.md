# Task 02: App: startup step 4 + đồng bộ đăng ký push khi đổi vị trí/ngôn ngữ/cài đặt

## Layer
13

## Lane
B

## Mapped from
- L14-T02 cũ (toàn bộ)
- L13-T04 cũ — **chỉ AC G7** (decision #33: deep link từ push qua cổng onboarding/hydrate)
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-60 (step 4), R-61, R-23 (auto lang → PUT lại); decision #27/#33 (G7: deep link qua cổng onboarding/hydrate)

## OQ Gate
**OQ#7** (điều kiện mưa 1–2h + nội dung tóm tắt)

## Description
Step 4: xin quyền thông báo sau khi paywall đóng (chỉ khi user đã bật / lần đầu). Hook `usePushSync`: đổi vị trí đang chọn, ngôn ngữ (kể cả `auto` đổi theo máy), cài đặt thông báo → PUT lại; tắt → DELETE.

**Gộp thêm G7 (replan 2026-11-30):** deep link mở từ push phải đi qua cổng onboarding/hydrate (decision #27/#33). Route `/hourly`, `/daily` nằm ngoài `(drawer)` nên cổng chỉ ở `(drawer)/_layout.tsx` là chưa đủ — xử lý cả ở `app/_layout.tsx` (linking).

## Dependencies
- layer-11-task-02 (push client)
- layer-12-task-03 (UI thông báo)
- layer-11-task-01 (startup step 3)

## Acceptance Criteria
- [ ] Jest: step 4 chỉ sau khi paywall đóng
- [ ] Jest: đổi vị trí/ngôn ngữ/loại → 1 PUT (debounce)
- [ ] Jest: tắt chung → DELETE
- [ ] **G7 (spec-validator L3), decision #33:** khi có deep link thật (mở từ push), mọi route đi qua cổng onboarding/hydrate (deep link không bỏ qua onboarding) — test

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
- `apps/mobile/src/push/usePushSync.ts`
- `apps/mobile/src/push/usePushSync.test.ts`
- `apps/mobile/src/startup/startupSequence.ts`
- `apps/mobile/app/_layout.tsx` (bổ sung replan 2026-11-30)
- `apps/mobile/app/(drawer)/_layout.tsx` (bổ sung replan 2026-11-30)
- `apps/mobile/src/navigation/shell.test.tsx` (bổ sung replan 2026-11-30)

## Notes
- (none)
