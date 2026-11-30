# Task 07: Weather store: tải theo vị trí + cache offline + chính sách tự làm mới

## Layer
2

## Type
build (initial)

## Requirements
R-30, R-31, R-03 (`stale`)

## OQ Gate
none

## Description
Store (zustand) giữ dữ liệu thời tiết theo key vị trí (lat/lon làm tròn), `load(location, { force })` gọi `/v1/weather` với `apiLang()` + header install id, lưu bản mới nhất mỗi vị trí vào AsyncStorage; mất mạng → trả cache + trạng thái `offline` + `fetchedAt`; không cache → `error`. Hàm thuần `shouldRefresh(fetchedAt, interval, now)` cho R-31.

## Dependencies
- layer-1-task-06 (settings: autoRefresh)
- layer-1-task-07 (`apiLang`)
- layer-1-task-08 (api client)
- layer-1-task-09 (types, fixtures)

## Acceptance Criteria
- [ ] Jest: load thành công → lưu theo key + persist; khởi động lại → đọc lại từ storage
- [ ] Jest: lỗi `offline` + có cache → status `offline`, giữ data, `fetchedAt` = lần tải cuối; không cache → status `error`
- [ ] Jest: response `stale: true` → giữ cờ để UI hiển thị thời điểm dữ liệu
- [ ] Jest `shouldRefresh`: off → luôn false; 30m/1h/3h/6h/12h/1d đúng ngưỡng (bảng test)
- [ ] Đổi ngôn ngữ (`lang` khác) → coi như dữ liệu cần tải lại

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
- `apps/mobile/src/weather/store.ts`
- `apps/mobile/src/weather/refreshPolicy.ts`
- `apps/mobile/src/weather/store.test.ts`
- `apps/mobile/src/weather/refreshPolicy.test.ts`

## Notes
- Không chạy nền (R-31): chỉ gọi khi app mở/quay lại — hook AppState ở layer-4-task-01.
- Phát hiện offline: lỗi `kind: offline` của client (+ netinfo nếu cần).
