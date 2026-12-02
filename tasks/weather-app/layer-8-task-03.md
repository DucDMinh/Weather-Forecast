# Task 03: ads-service (file DUY NHẤT import MAX) + consent UMP + Adjust sau consent

## Layer
8

## Lane
B

## Mapped from
- L7-T01 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-40, R-47

## OQ Gate
**OQ#1 đã chốt** (decision #53). Checkpoint cold-start đã đạt ngày 2026-12-02 trên Samsung SM-A515F, Android 13, với package `app.liveweather.android` trước khi triển khai.

## Description
`ads-config` (ID theo env, test device), `ads-service` (init MAX + terms-and-privacy/UMP flow, GDPR/unknown → tắt chia sẻ bên thứ ba + `eea=1`, start Adjust theo kết quả consent, preload interstitial, listener toàn cục đăng ký 1 lần), `ad-events` (event bus), `ads-store` (cờ full-screen tính lại từ mọi ad đang mở; coi ad đã đóng 1 s sau khi app active lại).

## Dependencies
- layer-7-task-03 (SDK + env)
- layer-6-task-03/04/05 (policy interstitial/banner/external)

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
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/ads/adsConfig.ts`
- `apps/mobile/src/ads/adsService.ts`
- `apps/mobile/src/ads/adEvents.ts`
- `apps/mobile/src/ads/adsStore.ts`
- `apps/mobile/src/ads/adsService.test.ts`

## Notes
- Áp đủ 13 pitfall playbook §11 (R-47) — reviewer đối chiếu checklist.

## Hand-off từ L7-B1 (STRICT review round 1, 2026-12-01)
- Nối native MAX (mediation adapter Google/Meta/Mintegral/Unity/Liftoff/DT Exchange/Yandex/Bigo/Pangle + Maven repo riêng của Pangle và Mintegral) bằng config plugin cục bộ `apps/mobile/plugins/` theo decision #54, KHÔNG sửa `package.json`.
- Native SDK (MAX, Adjust) phải import lazy hoặc có guard để Expo Go không crash. Chạy thử dev build cold-start khi chưa có `google-services.json`.
- `EXPO_PUBLIC_ADJUST_ENVIRONMENT` để trống → mặc định `sandbox` ở dev. Build store phải là `production` (thêm kiểm tra lúc release).
- (Decision #55) **Trước khi bắt đầu task này**: cold-start dev build (`pnpm dev:client` / `expo run:android`) trên máy thật với package `app.liveweather.android`, chưa có `google-services.json`. Đây là gate L7 bị hoãn. Task này là lane duy nhất ở L8 được sửa `app.config.ts` (đăng ký plugin cục bộ).
