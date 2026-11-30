# Task 04: App push client: quyền thông báo + FCM token + API push

## Layer
13

## Type
build (initial)

## Requirements
R-61

## OQ Gate
**OQ#7** (điều kiện mưa 1–2h + nội dung tóm tắt)

## Description
Cài @react-native-firebase/messaging; `push.ts`: xin quyền, lấy token, `PUT /v1/push` (toạ độ vị trí đang chọn làm tròn, tz, lang, kinds, summaryTime), `DELETE /v1/push` — hàm nhận tham số, chưa nối settings.

## Dependencies
- layer-6-task-01 (Firebase app)

## Acceptance Criteria
- [ ] Jest (mock): bật → quyền → token → PUT đúng payload; tắt → DELETE
- [ ] Từ chối quyền → không PUT, trả trạng thái để UI hiện hàng "MỞ cài đặt"

- [ ] **G7 (spec-validator L3), decision #33:** khi có deep link thật (mở từ push), mọi route đi qua cổng onboarding/hydrate (deep link không bỏ qua onboarding) — test
## Verify
- `pnpm --dir apps/mobile install --frozen-lockfile` (install, vì task đổi package.json/lockfile)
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
- `apps/mobile/package.json`
- `apps/mobile/pnpm-lock.yaml`
- `apps/mobile/src/push/push.ts`
- `apps/mobile/src/push/push.test.ts`

## Notes
- (none)
