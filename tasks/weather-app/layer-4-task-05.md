# Task 05: Dọn dẹp sau Layer 3 — IconButton màu, autofocus S5, a11y chất ô nhiễm, giới hạn cache, test chập chờn

## Layer
4

## Lane
B

## Type
build (initial) — follow-up từ checkpoint Layer 3 (spec-validator L3 G9–G12, G14, G16)

## Requirements
design-spec S4a (nút xoá `status.danger`), S5 (focus sẵn ô tìm khi mở từ S4), §2 rule 6 (a11y), R-30/R-31 (cache), không thêm requirement mới.

## OQ Gate
none

## Description
Gom các residual nhỏ từ review Layer 3, không đổi luồng chính:
- **G11:** `IconButton` thêm prop màu/tone (mặc định giữ `text.primary`); nút xoá ở S4a dùng `status.danger`.
- **G10:** `SearchField` thêm prop `autoFocus`; S4 mở S5 với tham số focus → ô tìm được focus sẵn (mở từ Onboarding/khác thì không).
- **G9:** nhãn đọc màn hình cho O₃/NO₂/PM2.5/PM10 dùng key a11y riêng (đọc "ô dôn", "nitơ điôxít"… theo ngôn ngữ), không đọc ký tự chỉ số dưới.
- **G12:** weather store: khi hydrate xong, bỏ entry cache không còn ứng với vị trí đã lưu / GPS (cache mồ côi khi app bị kill trong 5 s chờ hoàn tác) + trần số entry (đề xuất 20, bỏ cũ nhất theo `fetched_at`).
- **G14:** điều tra timeout chập chờn của `src/ui/controls.test.tsx` / `controls2.test.tsx` khi máy bận (xem `.context/error-memory.md`); tìm root cause trước khi sửa (không chỉ tăng timeout).
- **G16:** tách `useUndoableDelete` khỏi `LocationsScreen.tsx` (338 dòng > 300) ra file riêng; sửa comment cũ ở `weather/store.ts:77-79` (onFinishHydration giờ chạy cả khi đọc lỗi — decision #28).

## Dependencies
- layer-4-task-01 (cùng sửa `weather/store.ts` + Home; chạy sau)

## Acceptance Criteria
- [ ] IconButton nhận tone/màu; nút xoá S4a màu `status.danger`; IconButton cũ không đổi giao diện — test
- [ ] Mở S5 từ S4 → ô tìm focus sẵn; mở từ nơi khác → không — test
- [ ] TalkBack đọc tên chất ô nhiễm bằng chữ (en/vi), không đọc "O₃" — test label
- [ ] Hydrate xong: entry cache không thuộc vị trí đã lưu/GPS bị bỏ; quá trần → bỏ cũ nhất; entry đang dùng không bao giờ bị bỏ — test store
- [ ] controls*.test: có root cause ghi vào error-memory + cách sửa; chạy full suite song song 3 lần không fail
- [ ] LocationsScreen ≤ 300 dòng, hành vi + test không đổi; comment weather store đúng

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test` (phần pnpm của test_command)

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass
- [ ] Reviewer độc lập PASS
- [ ] committed (chỉ khi user duyệt — rule 2026-11-30)

## Files to Create/Modify
- `apps/mobile/src/ui/IconButton.tsx` (+ test)
- `apps/mobile/src/ui/SearchField.tsx` (+ test)
- `apps/mobile/src/features/locations/{LocationsScreen.tsx, useUndoableDelete.ts, AddLocationScreen.tsx}` + `app/add-location.tsx` (tham số focus)
- `apps/mobile/src/features/home/AqiGauge.tsx` + `src/i18n/locales/{en,vi}/metrics.json` (key a11y chất)
- `apps/mobile/src/weather/store.ts` + `store.test.ts`
- `apps/mobile/src/ui/controls.test.tsx`, `controls2.test.tsx` (nếu root cause ở test)
- `.context/error-memory.md`

## Notes
- Không thuộc đường găng demo: demo chạy được sau L4-T01 + L4-T02 (+ L4-T03 hướng dẫn); task này có thể chạy sau demo.
