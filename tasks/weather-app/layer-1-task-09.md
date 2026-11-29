# Task 09: Weather TS types + fixture chuẩn hoá + map mã OWM → biến thể nền

## Layer
1

## Type
build (initial)

## Requirements
R-21/R-26/R-27 (contract phía app), R-28 (map nền)

## OQ Gate
none

## Description
`types.ts` mô tả payload chuẩn hoá theo `docs/API_SPEC.md` (field optional đúng như contract). 4 fixture JSON chuẩn hoá (sun+alerts, rain, night, overcast+air null) dùng cho test UI ở layer 2–4 (UI build song song với backend). `backdropFor(id, icon)` theo bảng design-spec §3.1 (mưa ưu tiên hơn đêm).

## Dependencies
- layer-0-task-02 (app scaffold)
- layer-0-task-03 (contract)

## Acceptance Criteria
- [ ] Jest `backdropFor`: đủ 14 ca test ở design-spec §3.1 (800/01d→sun … undefined/02n→night)
- [ ] Typecheck: 4 fixture import được dưới kiểu `WeatherResponse` (không `any`)
- [ ] Fixture phủ: `alerts` có/không, `air: null`, `minutely` có mưa, `daily.summary`, field thiếu (vd không `uvi`) để test ẩn hàng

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
- `apps/mobile/src/weather/types.ts`
- `apps/mobile/src/weather/backdrop.ts`
- `apps/mobile/src/weather/backdrop.test.ts`
- `apps/mobile/src/weather/__fixtures__/sun-alerts.json`
- `apps/mobile/src/weather/__fixtures__/rain.json`
- `apps/mobile/src/weather/__fixtures__/night.json`
- `apps/mobile/src/weather/__fixtures__/overcast-airnull.json`

## Notes
- Reviewer đối chiếu types với `docs/API_SPEC.md`; lệch contract → sửa theo contract, không sửa contract cho khớp code.

## Verification Summary (2026-11-29)
- Builder + dispatcher re-run: typecheck/lint/test PASS (2 suites, 29 tests; 14 case §3.1). Reviewer STRICT PASS r1.

## Residual Risk
- Gán JSON fixture vào type không bắt excess property → key sai chính tả optional vẫn compile (comment test nói 'compile-time proof' là quá mức).
- Thiếu case test 3xx drizzle, 801, biên 700/799.
- `uvi: 0` ban đêm là giá trị thật — UI phải hiển thị 0, không ẩn.
