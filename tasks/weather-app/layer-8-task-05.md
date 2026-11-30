# Task 05: Menu ngăn kéo: Đánh giá (In-App Review) + Chia sẻ (share sheet)

## Layer
8

## Lane
B

## Mapped from
- L7-T03 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-25 (Phase 3), R-42/R-44 (external-activity)

## OQ Gate
**OQ#1** (link Play cần package thật)

## Description
Thêm 2 mục drawer: Đánh giá → Google Play In-App Review, lỗi → mở trang app trên Play; Chia sẻ → share sheet Android với link Play. Cả hai bọc `runExternal` + `noInterstitial`.

## Dependencies
- layer-7-task-03 (in-app-review, package)
- layer-6-task-05 (externalActivity)
- layer-5 (đủ 9 ngôn ngữ cho parity drawer)

## Acceptance Criteria
- [ ] Jest: bấm Đánh giá/Chia sẻ → `runExternal` được gọi; API review lỗi → mở URL Play
- [ ] Jest policy: quay lại app từ 2 mục này không bật paywall/interstitial (R-25 AC Phase 3)
- [ ] Copy drawer đủ 9 ngôn ngữ (parity test)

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
- `apps/mobile/src/navigation/DrawerContent.tsx`
- `apps/mobile/src/lib/rateShare.ts`
- `apps/mobile/src/lib/rateShare.test.ts`
- `apps/mobile/src/i18n/locales/en/drawer.json`
- `apps/mobile/src/i18n/locales/vi/drawer.json`
- `apps/mobile/src/i18n/locales/id/drawer.json`
- `apps/mobile/src/i18n/locales/hi/drawer.json`
- `apps/mobile/src/i18n/locales/zh/drawer.json`
- `apps/mobile/src/i18n/locales/ru/drawer.json`
- `apps/mobile/src/i18n/locales/ja/drawer.json`
- `apps/mobile/src/i18n/locales/pt/drawer.json`
- `apps/mobile/src/i18n/locales/es/drawer.json`

## Notes
- (none)
