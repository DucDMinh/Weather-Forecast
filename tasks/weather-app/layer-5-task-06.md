# Task 06: Không ghi đè dữ liệu đã lưu khi lần đọc storage lỗi (m6) + tách AddLocationScreen ≤ 300 dòng

## Layer
5

## Lane
B

## Mapped from
- Residual m6 (reviewer L3-T10, decision #28) — checkpoint L4 (user 2026-12-01, decision #40). Spec-validator L4 L3 + L4.

## Type
build (initial)

## Requirements
R-30 (cache offline), R-31; decision #28, #38

## OQ Gate
none

## Description
`createSafeJSONStorage` (decision #28): đọc lỗi → hydrate mặc định. Lần ghi đầu sau đó (GPS refresh lúc mở app, đổi cài đặt…) ghi đè dữ liệu cũ trên đĩa → mất danh sách vị trí / cài đặt dù lỗi đọc chỉ thoáng qua. layer-4-task-05 đã có cờ `lastReadFailed(name)` (chỉ dùng để bỏ qua dọn cache thời tiết). Task này: khi lần đọc gần nhất của một key lỗi → **không ghi** key đó (bỏ qua `setItem`/`removeItem`) cho tới khi có một lần đọc thành công; thử đọc lại một lần (vd ở lần ghi đầu hoặc khi app active lại) để thoát trạng thái lỗi. Áp chung cho mọi store dùng safe storage (locations, settings, weather).

Kèm: tách `AddLocationScreen.tsx` (320 dòng) xuống ≤ 300 dòng, hành vi + test không đổi (checkpoint L4 Q4).

## Dependencies
- layer-4-task-05 (`lastReadFailed`, cache cleanup)

## Acceptance Criteria
- [ ] Đọc key lỗi (AsyncStorage reject hoặc JSON hỏng) → store hydrate mặc định, app không màn trắng (giữ decision #28) — test
- [ ] Sau đọc lỗi, thao tác ghi (vd `setGpsFix`, thêm vị trí, đổi cài đặt) KHÔNG ghi đè giá trị trên đĩa của key đó — test với AsyncStorage mock: đĩa giữ nguyên
- [ ] Thử đọc lại thành công → dữ liệu trên đĩa được nạp lại (merge an toàn với thay đổi trong phiên hoặc ưu tiên dữ liệu đĩa — chọn 1, ghi decision) và ghi bình thường trở lại — test
- [ ] Đọc OK → hành vi ghi không đổi (test cũ PASS)
- [ ] `AddLocationScreen.tsx` ≤ 300 dòng, hành vi + `AddLocationScreen.test.tsx` không đổi (autofocus S5 decision #38 giữ nguyên)

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test --maxWorkers=2` (phần pnpm của test_command; KHÔNG thêm `--`)

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS (STRICT — persist/data loss)
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/storage/safeJsonStorage.ts` (+ `safeJsonStorage.test.ts`)
- `apps/mobile/src/locations/store.ts` (+ `store.test.ts`)
- `apps/mobile/src/settings/store.ts` (+ `store.test.ts`)
- `apps/mobile/src/weather/store.ts` (+ `store.test.ts`) — chuyển cache sang safe storage, nạp lại dữ liệu trước khi quyết định tự làm mới và giữ cache khi chưa biết danh sách vị trí đã lưu.
- `apps/mobile/src/navigation/appLifecycle.ts` (+ `shell.test.tsx`) — thử đọc lại khi app về foreground, chờ khôi phục vị trí trước lần ghi GPS.
- `apps/mobile/src/features/locations/AddLocationScreen.tsx`, `apps/mobile/src/features/locations/LocationResultRows.tsx`

## Notes
- Không trùng file với layer-5-task-01..05 (backend OWM, format/units/detail, locale pt/es/id/hi/zh/ru/ja) → chạy song song trong Layer 5.
- Residual khác của checkpoint L4 (không vào task này): `crates/api/tests/weather_api.rs` 322 dòng, `crates/api/src/weather/cache.rs` 589 dòng (gồm unit test).
