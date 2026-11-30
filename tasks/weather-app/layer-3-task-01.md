# Task 01: Home khối A: HomeHeader, dòng mưa 60' + MinutelyChart, Hero hiện tại, AlertCard

## Layer
3

## Type
build (initial)

## Requirements
R-21, R-28 (chữ trên nền), design-spec S2 khối 1–4, §4.2, §4.22, §4.30

## OQ Gate
none

## Description
Header (☰, ngày giờ theo định dạng + timezone vị trí, tên vị trí ellipsize 1 dòng, "Cập nhật lúc HH:MM", nút "+", chấm trang khi ≥ 2 vị trí), dòng dự báo mưa 60' (chạm → mở rộng/thu gọn MinutelyChart inline, không có `minutely` → ẩn), hero (glyph 72 + nhiệt độ displayXL + ↑max ↓min + cảm giác thực + mô tả), AlertCard chỉ khi có `alerts`.

## Dependencies
- layer-2-task-02 (primitives)
- layer-2-task-06 (WeatherGlyph)
- layer-1-task-06 (units/format)
- layer-1-task-07 (i18n)
- layer-1-task-09 (types, fixtures)

## Acceptance Criteria
- [ ] Render test với fixture: header đúng tên + giờ theo `timezone_offset`; chấm trang chỉ khi `pageCount ≥ 2`
- [ ] Dòng mưa: 4 câu theo `minutely` (không mưa / bắt đầu / đang mưa tạnh / tiếp tục); chạm → MinutelyChart hiện, chạm lại → ẩn; không `minutely` → không render
- [ ] Hero: đơn vị theo settings (°C/°F); TalkBack đọc "Cao nhất …, thấp nhất …"
- [ ] AlertCard: fixture có `alerts` → hiện; không → không render
- [ ] `jest.config.js` transform được `lucide-react-native` (ESM) → test render icon lucide thật KHÔNG cần `jest.mock('lucide-react-native')`; gỡ mock lucide khỏi test của task này (spec-validator L2 F7)
- [ ] Jest ổn định với cache lạnh (CI): lần chạy đầu sau `pnpm install` mới từng fail 2 test do timeout 5 s mặc định → đặt `testTimeout` hợp lý trong `jest.config.js` (vd 15 s) hoặc tìm nguyên nhân chậm; `pnpm --dir apps/mobile test --clearCache` rồi chạy test 1 lần phải PASS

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
- `apps/mobile/src/features/home/HomeHeader.tsx`
- `apps/mobile/src/features/home/RainNowcast.tsx`
- `apps/mobile/src/features/home/HeroCurrent.tsx`
- `apps/mobile/src/features/home/AlertCard.tsx`
- `apps/mobile/src/features/home/blocksA.test.tsx`
- `apps/mobile/src/i18n/locales/en/home.json`
- `apps/mobile/src/i18n/locales/vi/home.json`
- `apps/mobile/jest.config.js`

## Notes
- Component nhận data qua props (không tự gọi store) để test thuần và để layer-4-task-01 ráp.
- **Residual L2 (F7):** các test Layer 2 (`primitives/controls2/feedback.test.tsx`) đang tự mock lucide — sau khi sửa config có thể giữ mock hoặc gỡ dần; task song song khác trong Layer 3 vẫn mock cho tới khi merge.
- Giới hạn 300 dòng/file, 50 dòng/hàm (project-config ui).
