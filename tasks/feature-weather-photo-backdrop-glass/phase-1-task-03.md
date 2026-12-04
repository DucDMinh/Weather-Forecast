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
- [x] Home + S8 + S9 dùng ảnh + kính đúng phạm vi; màn khác không đổi; `AlertCard`/`StatusBanner`/`BannerSlot` không kính. (code + test `GlassWiring.test.tsx` + S8/S9 glass test + task-01/02; exclusions verified not-glass; LocationPage không sửa; không đổi `backdropFor`, không i18n, không layout, không BannerSlot)
- [x] Bảng đo contrast 4 ảnh × 2 theme đạt ngưỡng cho header/hero/card kính/tab bar; alpha scrim/tint ghi vào design-spec. (`scripts/measure-backdrop-contrast.ps1` PASS; bảng scrim + min trong `.context/design-spec.md` §4.4b; evidence output 2026-12-04; glass tint `0.55` giữ)
- [ ] Hiệu năng/bundle: tổng asset 523 KB, APK tăng ≤ ~1 MB; cuộn/đổi vị trí không giật (hoặc residual rõ). (asset đo thật: sun 128727 + rain 140770 + overcast 141177 + night 124530 = **535204 B ≈ 522.7 KiB**; không thêm asset; không thêm native dep ngoài expo-blur; **APK tăng chưa đo**; không giật trên máy **chưa chạy** → residual, không chặn)
- [ ] `typecheck`, `lint`, `test` PASS; reviewer STRICT PASS. (typecheck PASS · lint PASS · jest **63/63 suite · 1240/1240** PASS; **reviewer STRICT task-03 chưa chạy** → bước kế sau builder)
- [ ] `spec/test-scope/current.json` scopeVersion 11; `progress.json` done; change file archive; commit staging (owner: session chính + spec-publisher). (**close-out chưa làm** → bước kế; scopeVersion hiện 10 → scopeVersion 11 khi spec-publisher; progress task-03 pending → done; change file pending → archive; commit sau reviewer PASS)
- [x] Manual device PASS hoặc residual risk được ghi rõ (không chặn close-out nếu user chưa chạy máy). (residual ghi rõ bên dưới; manual SM-A515F chưa chạy; không chặn)

## Verification Plan
- `pnpm --dir apps/mobile typecheck`
- `pnpm --dir apps/mobile lint`
- `pnpm --dir apps/mobile test`
- `pwsh scripts/measure-backdrop-contrast.ps1` (hoặc `powershell -File ...`) → bảng contrast PASS
- Manual: SM-A515F, 4 biến thể × 2 theme.

## Retry / Escalation
- Attempt 1 fail → error-analyzer; Attempt 2 fail → so pattern; Attempt 3 → `architecture_review_needed`.

## Verification Summary
- **Session resume:** `.context/runs/feature-weather-photo-backdrop-glass-phase-1-task-03.md`; task-01/02 committed (`ca73ecc`,`cdc1c2e`); redo builder task-03 trên đĩa; không revert; không đụng `.gitignore`.
- `pnpm --dir apps/mobile typecheck` → **PASS** (`tsc --noEmit`, 0 lỗi). Verify command từ `.context/project-config.md`.
- `pnpm --dir apps/mobile lint` → **PASS** (`eslint .`, sạch).
- `pnpm --dir apps/mobile test` → **PASS — 63/63 suites, 1240/1240 tests** (baseline task-02 1229 + task-03: GlassSurface 4 `blur target resolution`, `GlassWiring.test.tsx` 5, S8 1, S9 1; 0 snapshot). Không sửa test cho pass giả; không disable.
- `powershell -ExecutionPolicy Bypass -File scripts/measure-backdrop-contrast.ps1` → **PASS — every measured role meets its WCAG threshold on all four photos in both themes.** (PS 5.1, System.Drawing, token scrim/glass + role màu parse từ `tokens.ts`, 4 ảnh × 2 theme × 5 vùng header/hero/section/card kính/tab, ngưỡng 4.5/3, exit 0; fail-closed exit 1.) 
- **Contrast table (region minima, min WCAG across roles; PASS):**

  | Variant | Theme | Header | Hero | Section | Card | Tab |
  |---|---|---|---|---|---|---|
  | sun | dark | 4.74 | 6.30 | 5.44 | 6.20 | 4.74 |
  | sun | light | 5.94 | 8.37 | 4.74 | 4.69 | 8.13 |
  | rain | dark | 6.38 | 5.99 | 5.44 | 5.90 | 6.45 |
  | rain | light | 3.89 | 5.62 | 5.38 | 4.53 | 5.36 |
  | overcast | dark | 5.07 | 5.91 | 5.07 | 5.82 | 5.11 |
  | overcast | light | 5.49 | 8.14 | 6.45 | 4.81 | 7.50 |
  | night | dark | 4.78 | 6.30 | 5.44 | 6.12 | 4.81 |
  | night | light | 3.85 | 5.82 | 5.08 | 4.60 | 5.23 |

  Scrim dark `#071426`, light `#FFFFFF`; glass tint `rgba(7,20,38,0.55)` / `rgba(255,255,255,0.55)`; alpha scrim per-variant trong `tokens.ts` + `.context/design-spec.md` §4.4b (không đổi màu chữ; không cần tăng `sun`). Vùng đo header 5–11%, hero 20–40%, section 50–60%, card 30–82% trên tint, tab 9–15% trên scrim.
- **Wiring scope verified (code + test):** Home (LocationPage khối thời tiết `Card glass`, `HomeHeader`, task-02; `RainNowcast`,`HourlyStrip`,`DailyList`,`AqiGauge`,`DetailList`,`SunMoonCard`,`WindCompass`); S8 `ScreenHeader glass` + `Card glass` + `StatTile glass`; S9 `ScreenHeader glass` + `Card glass`; ảnh `backdropFor(current)` không đổi; crossfade/reduce-motion task-01 không đổi; `AlertCard`/`StatusBanner`/`BannerSlot`/tab bar/`LocationPage` noticeCard/`ConnectionStatusCard`/`HomeScreen` choiceCard/`SectionHeader`/màn khác **không kính**; thứ tự khối + skeleton + RefreshControl + pager + BannerSlot + a11y + hit ≥44 + 9 locale không đổi (test hiện có PASS).
- **F1 (task-02 MINOR → task-03):** `blurTarget` pass-through + wire native target. `GlassSurface` `blurTarget ?? useBackdropBlurTarget()`, `canBlur` Android cần target else `glass.fallback`; `WeatherBackdrop` render `BlurTargetView` (expo-blur `BlurTargetView`, `collapsable={false}`) + `BackdropBlurTargetProvider`; `Card`/`ScreenHeader`/`HomeHeader` forward `blurTarget?`; `StatTile` glass. `BackdropBlurTarget.tsx`. Blur **thật** trên Android 13/SM-A515F sau build lại dev client = residual (không chạy ở đây); fallback + test PASS. **task-02 F2** ScreenHeader>50 (đã committed task-02, không sửa lại); **task-02 F3** Verification Summary đã điền task-02.
- **Không hồi quy contrast/a11y:** không đổi token màu text/onWeather; không đổi glass tint; không đổi map `backdropFor`; không thêm/bớt chuỗi i18n; không đổi layout/BannerSlot; không migration; không native dep ngoài expo-blur đã có; không sửa intent docs; design-spec §4.4b update; không commit/push (session chính close-out); không `.gitignore`; attempt=1 (interrupted ≠ failed attempt; không tăng).
- **Close-out NOT done here (bước kế):** reviewer STRICT task-03; `spec-publisher` specVersion 1.6.0→scopeVersion 11 + `spec/updates/` + `spec/CHANGELOG.md` + `spec/test-scope/current.json`; `progress.json` task-03 done; archive change file; **commit staging**; `.gitignore` không commit kèm; rebuild dev client + manual SM-A515F + APK đo.

## Residual Risk
- Chưa build dev client mới / chưa chạy máy thật (SM-A515F) → blur native Android, không giật khi cuộn/đổi vị trí, reduce motion, 4 biến thể × 2 theme **chưa kiểm trên máy**; **không chặn close-out**. Fallback + test PASS.
- APK tăng ≤ ~1 MB **chưa đo trên bản build**; tổng asset 4 ảnh đo thật 535204 B (~522.7 KiB); không thêm asset/native dep ngoài expo-blur.
- Ảnh user cung cấp có thể đổi sau → alpha scrim cần đo lại khi thay ảnh (script fail-closed).
- **Giấy phép G-10 (đã ghi, không bịa):** 4 ảnh first-party user cung cấp + xác nhận quyền; nguồn `apps/mobile/assets/backdrops/README.md`; đã cắt watermark Gemini; nếu sau đổi ảnh ngoài → ghi nguồn + giấy phép. (Không khẳng định giấy phép ngoài điều đã có trên đĩa.)
- Builder subagent chạm giới hạn bước nhiều lần (interrupted ≠ failed attempt; không tăng attempt); session chính hoàn tất phần test + task file + verify; **không** reviewer/close-out ở bước này.
