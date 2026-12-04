# Task 03: Wiring 3 màn + đo tương phản trên ảnh thật + đóng CR-014

## Type
feature (MODIFY)

## Classification / Risk
- Work item type: MODIFY (tích hợp + verification + spec handoff)
- Scope: INTEGRATION (Home, HourlyDetail, DailyDetail) + đo contrast + spec-publish
- Expected review level: **STRICT** (shared UI + a11y/tương phản + spec delta)
- Blast radius: `apps/mobile/src/features/home/LocationPage.tsx`, `apps/mobile/src/features/detail/HourlyDetailScreen.tsx`, `apps/mobile/src/features/detail/DailyDetailScreen.tsx`, tests; `scripts/measure-backdrop-contrast.ps1` (mới); `spec/test-scope/current.json`; `.context/progress.json`; change file archive
- Doc impact: design-spec §3.4 (ghi alpha scrim/tint đã đo), spec-publisher (specVersion 1.6.0 / scopeVersion 11), gap register nếu phát hiện gap
- Decision impact: chốt giá trị scrim/tint cuối cùng theo ảnh thật

## Phase
1

## Deps
- Task 01 + Task 02 PASS; đủ 4 ảnh trong `apps/mobile/assets/backdrops/`.

## Scope
1. Wiring:
   - Home (`LocationPage`): toàn bộ `Card` trong khối thời tiết dùng `glass`; `HomeHeader` bật kính; `AlertCard`/`StatusBanner` giữ nguyên container trạng thái (không kính).
   - HourlyDetail/DailyDetail: `ScreenHeader` bật kính; `Card`/`StatTile` trên nền ảnh dùng `glass`; tab bar giữ spec hiện tại.
   - Màn khác: không đổi.
2. Đo tương phản:
   - Viết `scripts/measure-backdrop-contrast.ps1` (PowerShell + `System.Drawing`) đọc 4 ảnh JPG, composite scrim theo theme tại các vùng chữ (header, hero, section title), **chữ trong card kính (nền tint §4.4b)** và **tab bar (tab đang chọn/khác + nhãn ngày, trên scrim)**; tính contrast vs màu chữ `onWeather.*`.
   - Xuất bảng min contrast 4 biến thể × 2 theme × vùng (header/hero/card/tab); nếu < ngưỡng (4.5 chữ thường / 3 chữ lớn, đồ hoạ) → tăng alpha scrim của biến thể đó (ưu tiên `sun`), chạy lại.
   - Ghi giá trị scrim/tint cuối cùng vào design-spec §3.4/§4.4b.
3. Test/render: cập nhật test 3 màn (Card glass, header glass, ảnh theo biến thể); giữ test thứ tự khối + a11y hiện có; kiểm `AlertCard`/`StatusBanner`/`BannerSlot` không kính.
4. Manual SM-A515F: 4 biến thể (OWM/fixture), light/dark, cuộn, đổi vị trí, reduce motion; kiểm blur + ảnh không giật; đo cảm nhận APK/bundle: tổng asset 523 KB, APK tăng ≤ ~1 MB; ghi residual nếu chưa chạy.
5. Close-out (owner: session chính + `spec-publisher`): sinh `spec/test-scope/current.json` (specVersion 1.6.0, scopeVersion 11, trigger `feature-update`), cập nhật `progress.json` (done), archive change file, commit (staging).

## Out of scope
- Đổi map `backdropFor`, thêm/bớt chuỗi i18n, thay layout khối, đổi BannerSlot.

## Acceptance Criteria
- [ ] Home + S8 + S9 dùng ảnh + kính đúng phạm vi; màn khác không đổi; `AlertCard`/`StatusBanner`/`BannerSlot` không kính.
- [ ] Bảng đo contrast 4 ảnh × 2 theme đạt ngưỡng cho header/hero/card kính/tab bar; alpha scrim/tint ghi vào design-spec.
- [ ] Hiệu năng/bundle: tổng asset 523 KB, APK tăng ≤ ~1 MB; cuộn/đổi vị trí không giật (hoặc residual rõ).
- [ ] `typecheck`, `lint`, `test` PASS; reviewer STRICT PASS.
- [ ] `spec/test-scope/current.json` scopeVersion 11; `progress.json` done; change file archive; commit staging (owner: session chính + spec-publisher).
- [ ] Manual device PASS hoặc residual risk được ghi rõ (không chặn close-out nếu user chưa chạy máy).

## Verification Plan
- `pnpm --dir apps/mobile typecheck`
- `pnpm --dir apps/mobile lint`
- `pnpm --dir apps/mobile test`
- `pwsh scripts/measure-backdrop-contrast.ps1` (hoặc `powershell -File ...`) → bảng contrast PASS
- Manual: SM-A515F, 4 biến thể × 2 theme.

## Retry / Escalation
- Attempt 1 fail → error-analyzer; Attempt 2 fail → so pattern; Attempt 3 → `architecture_review_needed`.

## Verification Summary
- (builder điền sau khi chạy)

## Residual Risk
- Chưa build dev client mới / chưa chạy máy thật (nếu vậy) → ghi rõ.
- Ảnh user cung cấp có thể đổi sau → alpha scrim cần đo lại khi thay ảnh.
