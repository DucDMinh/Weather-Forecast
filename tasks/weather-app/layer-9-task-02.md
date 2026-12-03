# Task 02: Màn Paywall (S7) + copy 9 ngôn ngữ không chứa "unlimited"/"no ads"

## Layer
9

## Lane
A

## Mapped from
- L10-T03 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-24

## OQ Gate
**OQ#8** (token đã gắn install khác) + **OQ#9** (RTDN hay re-query) + OQ#5 (trial/giá) + OQ#6 (link pháp lý)

## Description
Modal full-screen: weekly (trial nếu có offer) + yearly (chọn sẵn), monthly ẩn khi env trống; lợi ích "Không banner và quảng cáo xen kẽ" + "Hỗ trợ nhà phát triển"; nút mua/restore `noInterstitial`; nhận products qua props (mock được).

## Dependencies
- layer-8-task-02 không bắt buộc (nhận products qua props)
- layer-5-task-03/04/05 (đủ 9 ngôn ngữ)
- layer-6-task-03 (interstitial policy: route `paywall` bị loại trừ)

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
- [ ] committed (chỉ khi user duyệt)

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
- `apps/mobile/app/_layout.tsx` (bổ sung replan 2026-11-30)
- `apps/mobile/src/i18n/languages.ts` (chỉ thêm `paywall` vào `NAMESPACES`; scope dispatcher cấp thêm 2026-12-02)

## Notes
- Namespace mới `paywall` → tạo đủ 9 file JSON + đăng ký namespace trong `index.ts` của cả 9 ngôn ngữ (task duy nhất ở layer 10 sửa các file này).
- Replan: `app/_layout.tsx` thêm vào Files (nếu cần `Stack.Screen` full-screen modal cho paywall); trong Layer 9 chỉ task này được sửa file đó.
- Replan: AC "Không interstitial khi paywall mở" kiểm ở mức policy (route `paywall` trong danh sách loại trừ của layer-6-task-03); kiểm runtime với runner thật (layer-9-task-04) chạy ở **bước tích hợp Layer 9 — lane A sở hữu**.
