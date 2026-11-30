# Task 07: Màn Vị trí (S4, S4a sửa/xoá/sắp xếp, S4b quyền GPS tắt, S11 chưa có vị trí)

## Layer
3

## Type
build (initial)

## Requirements
R-22

## OQ Gate
none

## Description
Route `/locations`: card "Vị trí hiện tại (GPS)" + danh sách đã lưu (LocationCard: tên, nhiệt độ/glyph nếu có cache), chế độ sửa (xoá, sắp xếp), nút "+"/ô tìm → `/add-location`, chọn card → về Home trang tương ứng. Trạng thái GPS bị từ chối và chưa có vị trí.

## Dependencies
- layer-2-task-08 (locations store, gps)
- layer-2-task-07 (cache nhiệt độ)
- layer-2-task-02 (ScreenHeader, IconButton)
- layer-2-task-03 (StateView)

## Acceptance Criteria
- [ ] Render test: thứ tự GPS trước, rồi danh sách lưu
- [ ] Chế độ sửa: xoá → store cập nhật; sắp xếp lên/xuống (hoặc kéo) → thứ tự persist
- [ ] GPS bị từ chối → card GPS hiện hướng dẫn mở quyền (không crash); chưa có vị trí → StateView S11 + nút thêm
- [ ] Chọn card → `selectLocation` + điều hướng Home
- [ ] `reverseGeocodeAsync` trong `locations/gps.ts` có timeout (hằng số có tên, vd `GEOCODE_TIMEOUT_MS`) → hết giờ vẫn lưu toạ độ với `name: null`; `refreshGpsLocation` không bao giờ treo; test fake timers (spec-validator L2 F3, decision #19)
- [ ] Xoá vị trí → dọn entry cache thời tiết tương ứng (weather store); dùng `weatherKey(location)` để dọn, KHÔNG dùng `location.id` (2 hàm làm tròn khác nhau — F9); test (F8)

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
- `apps/mobile/app/locations.tsx`
- `apps/mobile/src/features/locations/LocationsScreen.tsx`
- `apps/mobile/src/features/locations/LocationCard.tsx`
- `apps/mobile/src/features/locations/LocationsScreen.test.tsx`
- `apps/mobile/src/i18n/locales/en/locations.json`
- `apps/mobile/src/i18n/locales/vi/locations.json`
- `apps/mobile/src/locations/gps.ts`
- `apps/mobile/src/locations/gps.test.ts`
- `apps/mobile/src/weather/store.ts`
- `apps/mobile/src/weather/store.test.ts`

## Notes
- **Residual L2:** UI đọc trạng thái GPS từ store, chỉ dùng kết quả trả về của `refreshGpsLocation` để quyết hiện prompt quyền / link Cài đặt (lần gọi cũ có thể trả kết quả khác store — R2-2). `addLocation` trả `false` khi trùng → UI tự tính id bằng `locationKey` để nhảy tới vị trí có sẵn (S5). Hoàn tác xoá (S4a) cần thêm vào đúng vị trí cũ.
- Hình thức chế độ sửa là ĐX (design-spec §8) — chọn cách đơn giản nhất đạt a11y.
