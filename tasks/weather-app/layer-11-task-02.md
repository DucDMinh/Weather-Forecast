# Task 02: App push client: quyền thông báo + FCM token + API push

## Layer
11

## Lane
B

## Mapped from
- L13-T04 cũ — **trừ** phần cài lib (đã ở layer-7-task-03) và **trừ AC G7** (chuyển sang layer-13-task-02)
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-61

## OQ Gate
OQ#7 — **gate: không chặn (user 2026-11-30)**. Vẫn cần **OQ#1** gián tiếp (Firebase app thật, qua layer-7-task-03).

## Description
`@react-native-firebase/messaging` + `expo-notifications` đã cài ở L7-B1, KHÔNG sửa `package.json`/lockfile; import lazy/guard (Expo Go không hỗ trợ push); `push.ts`: xin quyền, lấy token, `PUT /v1/push` (toạ độ vị trí đang chọn làm tròn, tz, lang, kinds, summaryTime), `DELETE /v1/push` — hàm nhận tham số, chưa nối settings.

## Dependencies
- layer-7-task-03 (Firebase app + lib push đã cài)

## Acceptance Criteria
- [ ] Jest (mock): bật → quyền → token → PUT đúng payload; tắt → DELETE
- [ ] Từ chối quyền → không PUT, trả trạng thái để UI hiện hàng "MỞ cài đặt"

## Verify
- `pnpm --dir apps/mobile install --frozen-lockfile` (kiểm tra lockfile không đổi; task KHÔNG được sửa package.json/lockfile)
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
- `apps/mobile/src/push/push.ts`
- `apps/mobile/src/push/push.test.ts`

## Notes
- Replan: task này KHÔNG đụng layout (`app/_layout.tsx`, `app/(drawer)/_layout.tsx`) trong Layer 11.
