# Task 06: WeatherBackdrop (gradient theo thời tiết) + WeatherGlyph (icon SVG tự vẽ)

## Layer
2

## Type
build (initial)

## Requirements
R-28 (nền theo thời tiết), token §1.6, §2, design-spec §3.2

## OQ Gate
none

## Description
Nền gradient tự vẽ (linear `expo-linear-gradient` + quầng radial `react-native-svg`) theo biến thể + theme, kiểu `home`/`detail`, crossfade 400 ms khi đổi biến thể (tắt khi reduce motion). Bộ glyph thời tiết SVG tự vẽ (nắng, trăng, mây, mưa, tuyết, giông, sương) chọn theo mã OWM + ngày/đêm. Không dùng hình minh hoạ bên thứ ba.

## Dependencies
- layer-1-task-05 (tokens backdrops)
- layer-1-task-09 (`backdropFor`, types)

## Acceptance Criteria
- [ ] Render test: 4 biến thể × 2 theme × (home|detail) không lỗi, dùng đúng stop token
- [ ] Crossfade khi đổi biến thể; reduce motion → đổi tức thì (mock)
- [ ] WeatherGlyph: map nhóm mã 2xx/3xx/5xx/6xx/7xx/800/80x × d/n ra glyph; mã lạ → glyph mặc định; icon trang trí `importantForAccessibility="no"`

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
- `apps/mobile/src/ui/WeatherBackdrop.tsx`
- `apps/mobile/src/ui/WeatherGlyph.tsx`
- `apps/mobile/src/ui/weatherVisuals.test.tsx`

## Notes
- Fallback chỉ linear được phép (token §2.3) nếu radial gây vấn đề hiệu năng — ghi lý do.
