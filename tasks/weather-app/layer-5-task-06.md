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
- [x] Đọc key lỗi (AsyncStorage reject hoặc JSON hỏng) → store hydrate mặc định, app không màn trắng (giữ decision #28) — test (round 2: JSON hỏng tách khỏi I/O reject, decision #45)
- [x] Sau đọc lỗi I/O, thao tác ghi (vd `setGpsFix`, thêm vị trí, đổi cài đặt) KHÔNG ghi đè giá trị trên đĩa của key đó — test với AsyncStorage mock: đĩa giữ nguyên
- [x] Thử đọc lại thành công → dữ liệu trên đĩa được nạp lại và ghi bình thường trở lại — test. Quy tắc gộp ghi theo decision #45 (locations: đĩa + vị trí phiên; settings: đĩa thắng; weather: entry mới hơn theo `fetchedAtMs`)
- [x] Đọc OK → hành vi ghi không đổi (test cũ PASS)
- [x] `AddLocationScreen.tsx` ≤ 300 dòng, hành vi + `AddLocationScreen.test.tsx` không đổi (autofocus S5 decision #38 giữ nguyên)

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test --maxWorkers=2` (phần pnpm của test_command; KHÔNG thêm `--`)

## DoD (Definition of Done)
- [x] Code written (chỉ trong scope)
- [x] Tests added + pass
- [x] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [x] Reviewer độc lập PASS (STRICT — persist/data loss)
- [x] committed (chỉ khi user duyệt)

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

## Round 2 (reviewer round 1 FAIL → decision #45)
- Tham chiếu: decision #45 (`.context/decisions.md`, 2026-12-01, user chốt). Thay thế phần Layer 5 task 06 của decision #28 cho lỗi JSON hỏng.
- Review round 1: `.context/review-reports/build-weather-app-layer-5-task-06-round-1-review.md` (MAJOR-1, MINOR-1..4, NIT).
- Sửa:
  - MAJOR-1: `safeJsonStorage.ts` tách parse khỏi I/O. Lỗi I/O giữ hành vi chặn ghi và thử đọc lại. JSON hỏng được chép sang `<key>:corrupt:<ts>` (lỗi chép bị bỏ qua), coi như đọc rỗng thành công, ghi defaults ngay sau hydrate. Không lặp chép ở lần mở sau.
  - Gộp khi hồi phục I/O: locations union danh sách đĩa với vị trí tạo trong phiên (trùng id). Settings giữ bản đĩa. Weather gộp theo key, giữ entry có `fetchedAtMs` mới hơn (MINOR-4). Bản gộp được ghi lại ngay sau hồi phục.
  - MINOR-1: `weather/store.ts` chạy `dropOrphanedEntries` khi locations hydrate xong (kể cả hồi phục giữa phiên).
  - MINOR-3: thêm lại header WHY ở `safeJsonStorage.ts`. NIT: viết lại comment `weather/store.ts` (load).
  - Residual (không nằm trong decision #45, decision chỉ nói "thêm vị trí tạo trong phiên"): xoá hoặc di chuyển vị trí trong phiên lỗi bị hoàn tác khi hồi phục vì bản đĩa thắng phần danh sách còn lại.
- Test mới/đổi:
  - `storage/safeJsonStorage.test.ts`: JSON hỏng chỉ chép một lần qua nhiều lần mở, key được ghi lại, ghi sau đó tới đĩa.
  - `settings/store.test.ts`: I/O reject → đĩa giữ nguyên, hồi phục giữ theme đĩa. JSON hỏng → có bản sao thô, key ghi lại defaults, `clearStorage` xoá được.
  - `locations/store.test.ts`: hồi phục union (không trùng id), JSON hỏng → bản sao thô + ghi lại.
  - `weather/store.test.ts`: gộp theo `fetchedAtMs` cả hai chiều; dọn orphan khi locations hồi phục giữa phiên.
- Verification summary (round 2):
  - `pnpm --dir apps/mobile typecheck`: PASS (tsc --noEmit, exit 0)
  - `pnpm --dir apps/mobile lint`: PASS (eslint ., exit 0)
  - `pnpm --dir apps/mobile test --maxWorkers=2`: PASS, 32/32 suites, 740/740 tests (round 1: 733)
- Round 2 review PASS (STRICT): `.context/review-reports/build-weather-app-layer-5-task-06-round-2-review.md`. Small fixes after it:
  - MINOR-4: locations `merge` reads `saved` only when it is an array (`Array.isArray`), so a valid-JSON non-array value no longer throws and leaves the startup gate hanging. Test: hydrates with defaults, `hasHydrated()` true.
  - NIT-1: an empty stored string `""` counts as an empty read (like null): no corrupt copy, no warning. Test in `safeJsonStorage.test.ts`.
  - MINOR-1/2/3 not changed in this pass.
- Residual: I/O reject kéo dài mãi vẫn chặn ghi vĩnh viễn (theo decision #45, chưa thêm N-retry). Schema-invalid nhưng parse được JSON chưa xử lý (ngoài scope #28).
