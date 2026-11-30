# Task 03: Màn Paywall (S7) + copy 9 ngôn ngữ không chứa "unlimited"/"no ads"

## Layer
10

## Type
build (initial)

## Requirements
R-24

## OQ Gate
**OQ#8** (token đã gắn install khác) + **OQ#9** (RTDN hay re-query) + OQ#5 (trial/giá) + OQ#6 (link pháp lý)

## Description
Modal full-screen: weekly (trial nếu có offer) + yearly (chọn sẵn), monthly ẩn khi env trống; lợi ích "Không banner và quảng cáo xen kẽ" + "Hỗ trợ nhà phát triển"; nút mua/restore `noInterstitial`; nhận products qua props (mock được).

## Dependencies
- layer-10-task-02 không bắt buộc (nhận products qua props)
- layer-5-task-02..04 (đủ 9 ngôn ngữ)

## Acceptance Criteria
- [ ] Jest: chuỗi paywall ở cả 9 locale không chứa "unlimited"/"no ads" (và bản dịch tương đương — danh sách cấm theo locale) (R-24 AC)
- [ ] Render test: yearly chọn sẵn; monthly ẩn khi env trống
- [ ] Không interstitial khi paywall mở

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
- `apps/mobile/app/paywall.tsx`
- `apps/mobile/src/premium/PaywallScreen.tsx`
- `apps/mobile/src/premium/PlanCard.tsx`
- `apps/mobile/src/premium/paywallCopy.test.ts`
- `apps/mobile/src/i18n/locales/en/paywall.json`
- `apps/mobile/src/i18n/locales/vi/paywall.json`
- `apps/mobile/src/i18n/locales/id/paywall.json`
- `apps/mobile/src/i18n/locales/hi/paywall.json`
- `apps/mobile/src/i18n/locales/zh/paywall.json`
- `apps/mobile/src/i18n/locales/ru/paywall.json`
- `apps/mobile/src/i18n/locales/ja/paywall.json`
- `apps/mobile/src/i18n/locales/pt/paywall.json`
- `apps/mobile/src/i18n/locales/es/paywall.json`
- `apps/mobile/src/i18n/locales/en/index.ts`
- `apps/mobile/src/i18n/locales/vi/index.ts`
- `apps/mobile/src/i18n/locales/id/index.ts`
- `apps/mobile/src/i18n/locales/hi/index.ts`
- `apps/mobile/src/i18n/locales/zh/index.ts`
- `apps/mobile/src/i18n/locales/ru/index.ts`
- `apps/mobile/src/i18n/locales/ja/index.ts`
- `apps/mobile/src/i18n/locales/pt/index.ts`
- `apps/mobile/src/i18n/locales/es/index.ts`

## Notes
- Namespace mới `paywall` → tạo đủ 9 file JSON + đăng ký namespace trong `index.ts` của cả 9 ngôn ngữ (task duy nhất ở layer 10 sửa các file này).
