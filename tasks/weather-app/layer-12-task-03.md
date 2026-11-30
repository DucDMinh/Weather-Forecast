# Task 03: Cài đặt: nhóm Thông báo (S6) + field settings thông báo

## Layer
12

## Lane
B

## Mapped from
- L13-T05 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-23 (thông báo)

## OQ Gate
OQ#7 — **gate: không chặn (user 2026-11-30)** (UI bật/tắt + giờ tóm tắt; copy nội dung tóm tắt chờ OQ#7 thì để chuỗi chung).

## Description
Thêm field store: bật chung, 3 loại, giờ tóm tắt (mặc định 07:00). UI: công tắc chung, nhóm con (tóm tắt có công tắc riêng + nút giờ → time picker; giờ disabled khi tắt — OQ-D7), cảnh báo mưa, cảnh báo nguy hiểm; hàng cảnh báo khi quyền hệ thống bị tắt.

## Dependencies
- layer-10-task-01 (SettingsScreen đã có nhóm KHÁC + G6 `sheetOpen`)

## Acceptance Criteria
- [ ] Render test: tóm tắt TẮT → nút giờ disabled nhưng vẫn hiện giờ đã lưu
- [ ] Time picker 12/24h theo cài đặt; tính là "sheet mở" (R-44)
- [ ] Persist field mới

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
- `apps/mobile/src/settings/schema.ts`
- `apps/mobile/src/settings/store.ts`
- `apps/mobile/src/features/settings/NotificationSettings.tsx`
- `apps/mobile/src/features/settings/SettingsScreen.tsx`
- `apps/mobile/src/features/settings/NotificationSettings.test.tsx`
- `apps/mobile/src/i18n/locales/en/notifications.json`
- `apps/mobile/src/i18n/locales/vi/notifications.json`
- `apps/mobile/src/i18n/locales/id/notifications.json`
- `apps/mobile/src/i18n/locales/hi/notifications.json`
- `apps/mobile/src/i18n/locales/zh/notifications.json`
- `apps/mobile/src/i18n/locales/ru/notifications.json`
- `apps/mobile/src/i18n/locales/ja/notifications.json`
- `apps/mobile/src/i18n/locales/pt/notifications.json`
- `apps/mobile/src/i18n/locales/es/notifications.json`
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
- Namespace mới `notifications` → 9 file JSON + đăng ký trong `index.ts` 9 ngôn ngữ (task duy nhất ở layer 13 sửa các file này).
