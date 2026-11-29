# Task 06: Settings store (persist) + chuyển đổi đơn vị & định dạng

## Layer
1

## Type
build (initial)

## Requirements
R-23 (store + đơn vị/định dạng), R-21/R-26/R-27 (đúng đơn vị)

## OQ Gate
none

## Description
Store cài đặt (zustand + AsyncStorage persist) theo `schema.ts`: ngôn ngữ, giao diện, đơn vị, tự làm mới, `onboardingDone`. Hàm thuần chuyển đổi từ metric (payload backend) sang đơn vị đang chọn và định dạng giờ/ngày theo **timezone offset của vị trí**.

## Dependencies
- layer-0-task-02 (schema.ts, deps zustand/async-storage)

## Acceptance Criteria
- [ ] Jest store: set/get mọi field, persist + rehydrate (mock AsyncStorage), giá trị mặc định = `DEFAULT_SETTINGS`
- [ ] Jest units: **mọi** lựa chọn — °C/°F; mm/in; km/h, m/s, mph, knots, Beaufort (bảng ngưỡng 0–12); hPa, mbar, inHg, mmHg; km/mi (từ mét)
- [ ] Jest format: giờ 12h/24h; ngày DD/MM/YYYY · MM/DD/YYYY · YYYY-MM-DD · YYYY/MM/DD; dùng `timezone_offset` của vị trí (không phải timezone máy)
- [ ] Làm tròn hiển thị nhất quán (vd nhiệt độ số nguyên) — ghi rõ quy tắc trong test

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
- `apps/mobile/src/settings/store.ts`
- `apps/mobile/src/weather/units.ts`
- `apps/mobile/src/weather/format.ts`
- `apps/mobile/src/settings/store.test.ts`
- `apps/mobile/src/weather/units.test.ts`
- `apps/mobile/src/weather/format.test.ts`

## Notes
- Field thông báo (Phase 5) và VIP (Phase 4) **không** thêm ở đây.

## Verification Summary (2026-11-29)
- Builder + dispatcher re-run: typecheck/lint/test PASS (4 suites, 46 tests). Reviewer NORMAL PASS r1; MINOR-1 (Beaufort force 0 < 0.3 m/s WMO) đã sửa.

## Residual Risk
- "AM"/"PM" hard-code tiếng Anh trong `format.ts` → i18n/screen task phải override.
- Store không có `version`/`migrate`, không validate giá trị đã lưu → thêm khi đổi shape.
- `roundForDisplay` float .xx5 có thể làm tròn xuống (không đáng kể).
