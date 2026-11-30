# Task 08: Màn Thêm vị trí (S5): tìm kiếm · Quốc gia → Thành phố

## Layer
3

## Type
build (initial)

## Requirements
R-22, R-05

## OQ Gate
none

## Description
Route `/add-location`: SearchField gọi `/v1/geo/search` (debounce), danh sách quốc gia (`/v1/geo/countries`, tên quốc gia dịch theo ngôn ngữ app bằng `i18n-iso-countries`, đăng ký đủ 9 locale) → thành phố (`/v1/geo/cities`). Chọn thành phố → thêm vào store + chọn + `router.back()`.

## Dependencies
- layer-2-task-08 (geo client, locations store)
- layer-2-task-05 (SearchField)
- layer-2-task-02 (ScreenHeader)
- layer-2-task-03 (StateView)

## Acceptance Criteria
- [ ] Jest `countryName(code, lang)` đúng cho cả 9 ngôn ngữ (vd VN: en "Vietnam", vi "Việt Nam", ja "ベトナム")
- [ ] Render test: gõ "ha" → gọi search sau debounce; chọn kết quả → `addLocation` + back
- [ ] Quốc gia → thành phố sắp theo dân số; lỗi mạng → StateView + Thử lại; không kết quả → trạng thái rỗng
- [ ] Màn hoạt động khi mở từ Onboarding (sau khi thêm → back về Onboarding)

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
- `apps/mobile/app/add-location.tsx`
- `apps/mobile/src/features/locations/AddLocationScreen.tsx`
- `apps/mobile/src/features/locations/countryNames.ts`
- `apps/mobile/src/features/locations/AddLocationScreen.test.tsx`
- `apps/mobile/src/i18n/locales/en/addLocation.json`
- `apps/mobile/src/i18n/locales/vi/addLocation.json`

## Notes
- Tên quốc gia đủ 9 ngôn ngữ ngay trong demo (thư viện có sẵn) → R-22 phần tên quốc gia không bị hoãn.
