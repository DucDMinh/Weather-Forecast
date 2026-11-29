# Task 08: Locations store + GPS foreground + geo API client

## Layer
2

## Type
build (initial)

## Requirements
R-22, R-05 (client)

## OQ Gate
none

## Description
Store vị trí: mục "Vị trí hiện tại (GPS)" + danh sách lưu (thêm/xoá/sắp xếp), vị trí đang chọn, toạ độ GPS cuối cùng (persist, dùng cho push Phase 5). `gps.ts`: xin quyền **foreground** (expo-location), lấy toạ độ; từ chối/tắt GPS → dùng vị trí lưu. Client geo: countries / cities / search.

## Dependencies
- layer-1-task-08 (api client)

## Acceptance Criteria
- [ ] Jest: thêm/xoá/sắp xếp/chọn vị trí + persist; không thêm trùng (cùng toạ độ làm tròn)
- [ ] Jest: thứ tự trang Home = GPS trước rồi danh sách lưu
- [ ] Jest (mock expo-location): từ chối quyền → không crash, cờ `gpsDenied`; chưa có vị trí nào → `needsLocation = true`
- [ ] Không gọi API quyền nền; toạ độ GPS cuối lưu lại
- [ ] Jest geo client: gọi đúng path/query, map lỗi `not_found`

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
- `apps/mobile/src/locations/store.ts`
- `apps/mobile/src/locations/gps.ts`
- `apps/mobile/src/api/geo.ts`
- `apps/mobile/src/locations/store.test.ts`

## Notes
- Tên vị trí GPS: dùng kết quả reverse-geocode của expo-location nếu có, không thì "Vị trí hiện tại" — **giả định**, ghi khi review.
