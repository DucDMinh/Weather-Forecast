# Task 01: Ảnh nền theo biến thể + fallback gradient + crossfade (CR-014)

## Type
feature (MODIFY)

## Classification / Risk
- Work item type: MODIFY (R-28 — thay nền gradient bằng ảnh bundled)
- Scope: SHARED_UI (`WeatherBackdrop` dùng ở Home + HourlyDetail + DailyDetail)
- Expected review level: **STRICT** (shared UI `WeatherBackdrop` dùng ở 3 màn; ảnh hưởng tương phản toàn app)
- Blast radius: `apps/mobile/src/ui/WeatherBackdrop.tsx`, `apps/mobile/src/weather/backdropImages.ts` (mới), `apps/mobile/src/theme/tokens.ts` (scrim), `apps/mobile/src/ui/weatherVisuals.test.tsx`, `apps/mobile/src/theme/tokens.test.ts`
- Doc impact: design-spec §3.0/§3.2/§3.4 (đã cập nhật ở bước plan); không đổi API/DB/i18n
- Decision impact: user 2026-12-04 (ảnh first-party, 4 biến thể dùng chung light/dark; phạm vi Home + detail)

## Phase
1

## Deps
- Không phụ thuộc task khác. **Task 02 phụ thuộc task 01** vì cùng sửa `tokens.ts` (scrim trước, glass sau) — không chạy song song.

## Asset gate (bắt buộc — kiểm tra trước khi code)
- [x] Đủ 4 file `apps/mobile/assets/backdrops/{sun,rain,overcast,night}.jpg` (đã mở 2026-12-04; 1080×2340, tổng 523 KB).
- [x] Định dạng `.jpg` — đo contrast được bằng `System.Drawing`.
- [x] Không thiếu/không đổi file trong quá trình làm.

## Scope
1. Thêm `apps/mobile/src/weather/backdropImages.ts`: map tĩnh `sun | rain | overcast | night` → `require('../../assets/backdrops/<variant>.<ext>')` (Metro bắt buộc require tĩnh; ext lấy theo file thực tế).
2. `WeatherBackdrop`: thêm lớp ảnh **cover full-screen** nằm dưới scrim + nội dung; ảnh fixed (không cuộn theo ScrollView); giữ nguyên crossfade 400 ms + reduce-motion hiện có. Ảnh mới **fade-in khi `onLoad`** (opacity 0 → 1) trên gradient fallback, `fadeDuration={0}` để không cộng dồn hiệu ứng; không flash trắng/đen khi đổi biến thể.
3. Thêm scrim token theo theme (`dark`/`light`) và kind (`home`/`detail`) vào `tokens.ts`; khởi điểm theo design-spec §3.0, cho phép override alpha theo biến thể.
4. Fallback: ảnh lỗi decode/không tải được → gradient hiện tại vẫn hiển thị (không crash, không màn trắng); ảnh nằm trên gradient nên fallback tự nhiên.
5. Test: map ảnh đúng biến thể; render Image + scrim; fallback khi `onError`; crossfade/reduce-motion giữ hành vi cũ.

## Out of scope
- Glass/card/header (task 02); wiring màn (task 03); đổi `backdropFor`; parallax/zoom animation.

## Acceptance Criteria
- [x] 4 biến thể hiển thị đúng ảnh tương ứng; ảnh cover, không méo, không lộ viền.
- [x] Đổi biến thể (dữ liệu mới) → crossfade 400 ms; reduce motion → đổi tức thì; ảnh mới fade-in trên gradient, không flash trắng/đen.
- [x] Ảnh lỗi/không có → gradient cũ hiển thị; không crash/màn trắng.
- [x] `typecheck`, `lint`, `test` PASS; có test mới cho map + fallback + crossfade.

## Verification Plan
- TDD: viết/cập nhật test `weatherVisuals.test.tsx` + `backdropImages` trước, chạy thấy FAIL, rồi implement.
- `pnpm --dir apps/mobile typecheck`
- `pnpm --dir apps/mobile lint`
- `pnpm --dir apps/mobile test`

## Retry / Escalation
- Attempt 1 fail → `.agent/error-analyzer.md`, fix tối thiểu.
- Attempt 2 fail → so pattern component đang chạy; kiểm assumption Metro/asset.
- Attempt 3 fail → `architecture_review_needed`, dừng hỏi human.

## Verification Summary
- `pnpm --dir apps/mobile typecheck` → PASS.
- `pnpm --dir apps/mobile lint` → PASS.
- `pnpm --dir apps/mobile test` → PASS 61/61 suites, 1216/1216 tests (gồm test map ảnh + file JPEG, scrim, fade-in, fallback `onError`, theme change, crossfade giữ instance lớp cũ, reduce-motion).
- Reviewer **STRICT PASS** round 2 — `.context/review-reports/feature-weather-photo-backdrop-glass-phase-1-task-01-round-2-review.md` (round 1 FAIL đã đóng F1/F2/F4/F5; còn MINOR F3/F7 ghi ở Residual Risk).
- Ảnh: 4 `.jpg` 1080×2340, tổng 523 KB; `BACKDROP_IMAGES` require tĩnh; scrim dark/light theo design-spec §3.0.
- Chưa chạy thiết bị thật (task 03).

## Residual Risk
- Hiệu năng cuộn với ảnh full-screen trên máy yếu chưa đo; cần kiểm ở task 03.
- Ảnh đã có (523 KB) nhưng alpha scrim khởi điểm vẫn phải chỉnh theo ảnh thật ở task 03 (đặc biệt `sun` sáng).
- MINOR F3 (reviewer): `BackdropPhoto` ~62 dòng > guideline 50 — chấp nhận, tách sau nếu sửa tiếp.
- MINOR F7 (reviewer): đổi biến thể lần 2 trong 400 ms (A→B→C) có thể gỡ lớp A đang opacity 1 khi B fade dở → nháy gradient ngắn; đường A→B đơn đã đúng. Ghi nhận, xử lý nếu thực tế gặp.
- Chưa xác nhận ảnh hiển thị đúng trên SM-A515F (task 03).
