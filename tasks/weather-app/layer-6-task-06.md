# Task 06: Hardening storage trước release (dọn key corrupt, chống treo cổng khởi động, giới hạn đọc lại)

## Layer
6

## Lane
A

## Mapped from
- Checkpoint Layer 5 (user 2026-12-01): residual layer-5-task-06 round 2 + spec-validator L5 (LOW storage). Reviewer `.context/review-reports/build-weather-app-layer-5-task-06-round-2-review.md` MINOR-1/2/3 + residual.

## Type
build (initial) — follow-up

## Requirements
R-30, R-31; decision #28, #45

## OQ Gate
none

## Description
Sau layer-5-task-06 (decision #45) còn các điểm hở cần đóng trước release:
1. Key phụ `<key>:corrupt:<ts>` không bao giờ được dọn → giữ tối đa 1 bản mới nhất mỗi key (hoặc xoá bản cũ hơn N ngày), dọn khi khởi động.
2. `merge`/`migrate` của zustand persist throw → finish listener không chạy → cổng hydrate khởi động treo (màn trắng). Bọc để lỗi trong merge/migrate rơi về mặc định + cách ly dữ liệu thô như #45, không treo.
3. Lỗi I/O kéo dài (AsyncStorage reject mãi) → chặn ghi vĩnh viễn. Giới hạn số lần thử đọc lại; quá giới hạn → làm theo decision mới (hỏi user trước khi code: tiếp tục chặn hay cho ghi đè).
4. Cache thời tiết hồi phục giữa phiên → chạy dọn entry mồ côi ngay (MINOR-3), không đợi lần mở sau.
5. Tách `createSafeJSONStorage` (~72 dòng) thành các hàm nhỏ ≤ 50 dòng (MINOR-2), hành vi không đổi.

## Dependencies
- layer-5-task-06 (decision #45)

## Acceptance Criteria
- [ ] Key `:corrupt:` không tích tụ: test nhiều lần JSON hỏng → chỉ còn bản theo quy tắc đã chọn
- [ ] Merge/migrate throw → app hydrate mặc định, cổng khởi động không treo; dữ liệu thô được cách ly — test
- [ ] Lỗi I/O kéo dài có giới hạn thử đọc lại; hành vi khi quá giới hạn theo decision user chốt — test
- [ ] Weather cache hồi phục giữa phiên → dọn mồ côi ngay — test
- [ ] Hàm storage ≤ 50 dòng/hàm; toàn bộ test storage cũ vẫn xanh

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS (STRICT — persist/data loss)
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/storage/safeJsonStorage.ts` (+ `safeJsonStorage.test.ts`)
- `apps/mobile/src/locations/store.ts`, `apps/mobile/src/settings/store.ts`, `apps/mobile/src/weather/store.ts` (+ test) — nếu cần nối listener/merge an toàn

## Notes
- Mục 3 cần decision của user trước khi code (dừng hỏi).
- Không trùng file với layer-6-task-01..05, 08.
