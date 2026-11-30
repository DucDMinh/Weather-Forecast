# Task 01: Cài đặt KHÁC + "Gói của bạn" (S12) + mục drawer Gỡ quảng cáo

## Layer
12

## Type
build (initial)

## Requirements
R-23 (mục billing), R-24, R-25 (Phase 4), design-spec §4.31

## OQ Gate
**OQ#8** (token đã gắn install khác) + **OQ#9** (RTDN hay re-query) + OQ#6 (URL Terms/Privacy)

## Description
Hiện nhóm KHÁC ở Cài đặt: Gỡ quảng cáo → Paywall (VIP → "Gói của bạn": tên gói, ngày gia hạn/hết hạn từ `/v1/me`, link quản lý Google Play), Khôi phục giao dịch, Ad privacy (chỉ vùng GDPR), Điều khoản & Quyền riêng tư (external-activity). Drawer thêm mục Gỡ quảng cáo/Gói của bạn.

## Dependencies
- layer-11-task-03 (restore)
- layer-10-task-03 (paywall)
- layer-10-task-04 (vip)

## Acceptance Criteria
- [ ] Render test: VIP → hàng thành "Gói của bạn" ở cả Cài đặt và drawer
- [ ] Restore: spinner + snackbar 2 kết quả
- [ ] Ad privacy chỉ render khi GDPR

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
- `apps/mobile/src/features/settings/SettingsScreen.tsx`
- `apps/mobile/src/features/settings/PlanStatus.tsx`
- `apps/mobile/src/navigation/DrawerContent.tsx`
- `apps/mobile/src/features/settings/billingRows.test.tsx`
- `apps/mobile/src/i18n/locales/en/settings.json`
- `apps/mobile/src/i18n/locales/vi/settings.json`
- `apps/mobile/src/i18n/locales/id/settings.json`
- `apps/mobile/src/i18n/locales/hi/settings.json`
- `apps/mobile/src/i18n/locales/zh/settings.json`
- `apps/mobile/src/i18n/locales/ru/settings.json`
- `apps/mobile/src/i18n/locales/ja/settings.json`
- `apps/mobile/src/i18n/locales/pt/settings.json`
- `apps/mobile/src/i18n/locales/es/settings.json`

## Notes
- (none)
