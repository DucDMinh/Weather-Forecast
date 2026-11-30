# Task 09: Màn Cài đặt (S6, S6a) — phần demo: tự làm mới, ngôn ngữ, giao diện, đơn vị

## Layer
3

## Type
build (initial)

## Requirements
R-23 (trừ thông báo + mục billing), R-28 (Giao diện), R-31 (chu kỳ)

## OQ Gate
none

## Description
Route `/settings`: nhóm CƠ BẢN (Tự động làm mới → OptionSheet 7 mục; Ngôn ngữ → OptionSheet 10 mục "Tự động" + 9 tên bản ngữ; Giao diện → SegmentedControl, áp dụng ngay), nhóm ĐƠN VỊ (7 hàng → OptionSheet), dòng "Phiên bản x.y.z". **Ẩn** (không disabled) nhóm Thông báo (Phase 5), Gỡ quảng cáo/Khôi phục/Ad privacy (Phase 3–4), Điều khoản & Quyền riêng tư (OQ#6).

## Dependencies
- layer-2-task-04 (SettingRow, SegmentedControl, OptionSheet)
- layer-2-task-02 (ScreenHeader)
- layer-1-task-06 (settings store, format)
- layer-1-task-07 (i18n, LANGUAGE_NAMES)

## Acceptance Criteria
- [ ] Render test: đổi từng đơn vị → store cập nhật + hàng hiển thị giá trị mới
- [ ] Đổi Giao diện → theme toàn app đổi ngay (không khởi động lại)
- [ ] Đổi Ngôn ngữ → UI đổi ngay; phụ đề "Tự động · theo ngôn ngữ máy ({tên})"
- [ ] Không render hàng thông báo/billing/pháp lý ở demo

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
- `apps/mobile/app/settings.tsx`
- `apps/mobile/src/features/settings/SettingsScreen.tsx`
- `apps/mobile/src/features/settings/settingsOptions.ts`
- `apps/mobile/src/features/settings/SettingsScreen.test.tsx`
- `apps/mobile/src/i18n/locales/en/settings.json`
- `apps/mobile/src/i18n/locales/vi/settings.json`

## Notes
- **Residual L2 (F13):** `OptionSheet` yêu cầu `onClose` phải set `visible=false` (nếu không, các lần chọn sau bị bỏ qua). `SegmentedControl` full-width: ô không bằng nhau tuyệt đối (rộng theo nhãn + phần dư) — đã chấp nhận (decision #18). Kiểm layout thật hàng Thông báo + Giao diện ở font scale 1.3 trên emulator nếu có.
- Hàng bị ẩn sẽ được thêm ở layer-12-task-01 (billing) và layer-13-task-05 (thông báo).
- **Residual từ layer-1-task-07:** copy chỉ có "1 giờ"; design-spec S6 hiển thị giá trị hiện tại là "Mỗi giờ" → quyết định có cần nhãn giá trị riêng (thêm key en/vi + giữ parity test).
