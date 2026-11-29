# Task 01: ads-service (file DUY NHẤT import MAX) + consent UMP + Adjust sau consent

## Layer
7

## Type
build (initial)

## Requirements
R-40, R-47

## OQ Gate
**OQ#1**

## Description
`ads-config` (ID theo env, test device), `ads-service` (init MAX + terms-and-privacy/UMP flow, GDPR/unknown → tắt chia sẻ bên thứ ba + `eea=1`, start Adjust theo kết quả consent, preload interstitial, listener toàn cục đăng ký 1 lần), `ad-events` (event bus), `ads-store` (cờ full-screen tính lại từ mọi ad đang mở; coi ad đã đóng 1 s sau khi app active lại).

## Dependencies
- layer-6-task-01 (SDK + env)
- layer-5-task-05/06/08 (policy)

## Acceptance Criteria
- [ ] Jest (mock SDK): listener đăng ký đúng 1 lần dù init gọi nhiều lần
- [ ] Jest: consent GDPR/unknown → cờ chia sẻ bên thứ ba tắt + `eea=1`; Adjust start **sau** consent
- [ ] Jest: cờ full-screen tính lại từ tất cả ad đang mở; app active lại 1 s → coi ad đã đóng
- [ ] Grep: chỉ `adsService.ts` import SDK MAX; không gửi user id cho ad SDK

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
- `apps/mobile/src/ads/adsConfig.ts`
- `apps/mobile/src/ads/adsService.ts`
- `apps/mobile/src/ads/adEvents.ts`
- `apps/mobile/src/ads/adsStore.ts`
- `apps/mobile/src/ads/adsService.test.ts`

## Notes
- Áp đủ 13 pitfall playbook §11 (R-47) — reviewer đối chiếu checklist.
