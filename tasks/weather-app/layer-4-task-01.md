# Task 01: Màn Home hoàn chỉnh: pager vị trí, kéo làm mới, tự làm mới, offline/lỗi/skeleton

## Layer
4

## Type
build (initial)

## Requirements
R-21, R-28, R-30, R-31, R-41 (padding đáy theo slot)

## OQ Gate
none

## Description
Ráp Home: pager ngang (mỗi vị trí 1 trang, GPS trước), mỗi trang ScrollView + RefreshControl, nền WeatherBackdrop theo `backdropFor(current)`, thứ tự khối R-21 (header → AlertCard? → mưa 60' → hero → theo giờ → theo ngày → AQI → chi tiết → mặt trời & mặt trăng → gió & áp suất). Hook `useAutoRefresh` (mở app / AppState active + `shouldRefresh`). Trạng thái: skeleton lần đầu, offline có cache (StatusBanner), lỗi không cache (StateView + Thử lại).

## Dependencies
- layer-3-task-01..04 (khối Home)
- layer-2-task-07 (weather store, refreshPolicy)
- layer-2-task-08 (locations)
- layer-2-task-03 (Skeleton, StateView, StatusBanner)
- layer-2-task-06 (backdrop)

## Acceptance Criteria
- [ ] Render test (R-21 AC): thứ tự khối đúng; AlertCard chỉ khi có `alerts`; **chỉ 2** link "Thêm" (theo giờ, theo ngày)
- [ ] Fixture `air: null` → không có khối AQI
- [ ] Mọi chỉ số đúng đơn vị đang chọn (đổi settings → re-render)
- [ ] Kéo làm mới → `load(force)`; mất mạng + có cache (`status: offline`) → StatusBanner "Ngoại tuyến — cập nhật lúc HH:MM" (R-30); lỗi server 429/5xx + có cache (`status: error`) → StatusBanner copy riêng "Không thể cập nhật — dữ liệu lúc HH:MM" (R-30, decision #16); không cache → StateView + "Thử lại"
- [ ] Giờ trong banner lấy từ `data.fetched_at` (giờ server lấy dữ liệu, kể cả bản stale)
- [ ] R-31 tính độ cũ theo `data.fetched_at` của server (decision #17): bản `stale: true` được thử lại sớm, không chờ đủ chu kỳ tính từ lúc app nhận; sửa `shouldRefresh`/`load` trong weather store + test
- [ ] useAutoRefresh (fake timers + mock AppState): dữ liệu cũ hơn chu kỳ → tải lại khi active; "Tắt" → không tự tải
- [ ] Vuốt đổi trang → vị trí chọn cập nhật; TalkBack "{tên}, vị trí i trên n"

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
- `apps/mobile/app/(drawer)/index.tsx`
- `apps/mobile/src/features/home/HomeScreen.tsx`
- `apps/mobile/src/features/home/LocationPage.tsx`
- `apps/mobile/src/features/home/useAutoRefresh.ts`
- `apps/mobile/src/features/home/HomeScreen.test.tsx`
- `apps/mobile/src/i18n/locales/en/home.json`
- `apps/mobile/src/i18n/locales/vi/home.json`
- `apps/mobile/src/weather/store.ts`
- `apps/mobile/src/weather/refreshPolicy.ts`
- `apps/mobile/src/weather/store.test.ts`
- `apps/mobile/src/weather/refreshPolicy.test.ts`

## Notes
- **Residual L2:** caller phải gọi `load()` lại sau khi đổi ngôn ngữ (store không tự subscribe); `onOpenChange` của OptionSheet có thể emit lặp trong StrictMode → store cờ sheet phải idempotent.
- Trigger interstitial khi đổi vị trí do logic R-42 (Phase 3) quyết — Home chỉ phát sự kiện, demo không gọi gì.
