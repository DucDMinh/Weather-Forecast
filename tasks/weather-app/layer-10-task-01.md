# Task 01: Cài đặt KHÁC + "Gói của bạn" (S12) + mục drawer Gỡ quảng cáo

## Layer
10

## Lane
A

## Mapped from
- L12-T01 cũ (toàn bộ)
- L12-T02 cũ — **chỉ AC G6** (G6 sửa `SettingsScreen.tsx`/`OptionSheet`, trùng file với task này)
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-23 (mục billing), R-24, R-25 (Phase 4), design-spec §4.31; R-44 (G6: cờ `sheetOpen`)

## OQ Gate
**OQ#8** (token đã gắn install khác) + **OQ#9** (RTDN hay re-query) + OQ#6 (URL Terms/Privacy)

## Description
Hiện nhóm KHÁC ở Cài đặt: Gỡ quảng cáo → Paywall (VIP → "Gói của bạn": tên gói, ngày gia hạn/hết hạn từ `/v1/me`, link quản lý Google Play), Khôi phục giao dịch, Ad privacy (chỉ vùng GDPR), Điều khoản & Quyền riêng tư (external-activity). Drawer thêm mục Gỡ quảng cáo/Gói của bạn.

**Gộp thêm G6 (replan 2026-11-30):** nối `onOpenChange` của mọi OptionSheet vào setter `sheetOpen` trong `src/ui/uiStore.ts` (store do layer-9-task-04 tạo; `OptionSheet.tsx` đã có `onOpenChange`).

## Dependencies
- layer-9-task-01 (restore)
- layer-9-task-02 (paywall)
- layer-7-task-02 (vip)
- layer-9-task-04 (`src/ui/uiStore.ts` cờ `sheetOpen`, cho G6)

## Acceptance Criteria
- [ ] Render test: VIP → hàng thành "Gói của bạn" ở cả Cài đặt và drawer
- [ ] Restore: spinner + snackbar 2 kết quả
- [ ] **(gap L9 G-01)** Restore ở Cài đặt dùng `restoreHeldPurchases` với port prod (`billing/purchasePort.ts`, task layer-9-task-06); lỗi tạm (429/503/timeout) → snackbar "thử lại sau", KHÔNG báo "không có gói"
- [ ] **(gap L9 N-4)** Mọi nơi điều hướng tới `/paywall` (hàng "Gỡ quảng cáo" ở Cài đặt và drawer) kiểm `isBillingConfigured(appEnv)` trước: billing off → ẩn hàng hoặc không điều hướng (route `/paywall` tự rời ngay khi billing off nên không được là màn đầu)
- [ ] Ad privacy chỉ render khi GDPR
- [ ] **(gap L9 N-10 / O-4, decision #61)** Mở lại consent / Ad privacy từ Cài đặt → bật `consentOpen` qua `setInterstitialFlags`, `BannerHost` đọc cờ này để banner thu lại (R-41); đóng form → tắt cờ — test
- [ ] **G6 (spec-validator L3):** nối `onOpenChange` của mọi OptionSheet (S6 Cài đặt…) vào cờ `sheetOpen` của UI store (idempotent với StrictMode) để never-when R-44 nhận biết sheet đang mở — test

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
- `apps/mobile/src/ui/OptionSheet.tsx` (bổ sung replan 2026-11-30)
- `apps/mobile/src/features/settings/settingsOptions.ts` (bổ sung replan 2026-11-30)
- `apps/mobile/src/features/settings/SettingsScreen.test.tsx` (bổ sung replan 2026-11-30)
- `apps/mobile/src/ui/uiStore.ts` (bổ sung replan 2026-11-30)

## Notes
- Gap closure L9 (2026-12-02): link Terms/Privacy trong màn paywall S7 KHÔNG nằm trong spec (link ở Cài đặt, task này). Thêm vào S7 chỉ qua change request sau khi OQ#6 có URL.
- (none)
