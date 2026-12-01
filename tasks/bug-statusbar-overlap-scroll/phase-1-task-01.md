# Task 01: Cuộn Home — nội dung không đè lên status bar (CR-005)

## Type
bug

## Classification / Risk
- Work item type: BUG
- Bug severity: low
- Feature change type: n/a
- Scope: SINGLE_SURFACE (Home; S8/S9 nếu cùng pattern)
- Root cause category: UI_LOGIC
- Review level expected: NORMAL
- Blast radius: `apps/mobile/src/features/home/LocationPage.tsx` (PageScroll), `HomeScreen.tsx` (NoLocationView), các màn cùng pattern `paddingTop: topInset` trong ScrollView
- Doc impact: NO_DOC_IMPACT (design-spec dòng 24 "Safe area" giữ nguyên ý)
- Decision impact: NO

## Phase
3

## Description
Khi cuộn Home, chữ của các khối không được chạy dưới status bar trong suốt (đè giờ/icon hệ thống). Giữ gradient thời tiết tràn lên status bar (design-spec: status bar trong suốt). Đúng cả theme Tối và Sáng.

## Root cause
`LocationPage.tsx:120-122` (và `HomeScreen.tsx:118-121`): ScrollView phủ toàn màn, chỉ đệm `contentContainerStyle.paddingTop: topInset` → ở đầu trang nội dung nằm dưới status bar, nhưng khi cuộn nội dung trượt lên vùng status bar trong suốt (`app/_layout.tsx:33` expo-status-bar, không nền) → chữ đè icon. Device test B4.

## Dependencies
- none

## Acceptance Criteria
- [x] Nội dung cuộn bị cắt ở safe area top (vd ScrollView `style={{ marginTop: topInset }}` và contentContainer bỏ paddingTop) HOẶC lớp phủ cao `topInset` mang nền theo backdrop — chọn cách đơn giản nhất mà `WeatherBackdrop` vẫn tràn dưới status bar
  - Evidence: `LocationPage.tsx` PageScroll `style={{ marginTop: topInset }}`, bỏ `paddingTop` khỏi contentContainer; `WeatherBackdrop` không đổi nên vẫn phủ dưới status bar.
- [x] Pull-to-refresh vẫn hoạt động, vị trí header ở đầu trang không đổi
  - Evidence: `RefreshControl` không đổi; test `pull-to-refresh forces a reload even with auto-refresh off` PASS. Header vẫn nằm ngay dưới inset (marginTop thay paddingTop cho cùng vị trí).
- [x] Áp cùng cách cho mọi màn cùng pattern (grep `paddingTop: topInset`/`insets.top` trên ScrollView) hoặc ghi rõ vì sao không đổi
  - Đã đổi: `HomeScreen.tsx` NoLocationView (S11, ScrollView cùng pattern).
  - Không đổi: `DailyDetailScreen.tsx:190` (paddingTop nằm trên `WeatherBackdrop`, không phải ScrollView; backdrop không tràn dưới status bar nên không cùng lỗi); `OnboardingScreen.tsx:76` và `AddLocationScreen.tsx:52` (padding trên View ngoài, không có ScrollView phủ toàn màn dưới status bar).
- [x] Test render: nội dung cuộn không còn nằm trong vùng inset (vd kiểm style ScrollView marginTop = topInset)
  - Evidence: `HomeScreen.test.tsx` describe `Home scroll keeps clear of the status bar (CR-005)` — 2 test (home-page-scroll, home-no-location). Chạy trước fix: FAIL; sau fix: PASS.
- [x] typecheck + lint + test mobile PASS; ảnh Tối/Sáng = Residual risk nếu không chạy được máy
  - Evidence: `pnpm --dir apps/mobile typecheck` exit 0; `pnpm --dir apps/mobile lint` exit 0; `pnpm --dir apps/mobile test` 32/32 suites, 760/760 tests PASS.
- [x] Ảnh Tối/Sáng cho Home (LocationPage) — device verify #1 2026-12-01 (Samsung A51, Expo Go)
  - Tối: `.context/review-reports/device-2026-12-01-backlog/03-vi-24h-scrolled-dark.png`, `04-vi-24h-moon-dark.png`, `09-ru-12h-daily-dark.png`
  - Sáng: `.context/review-reports/device-2026-12-01-backlog/10-ru-12h-scrolled-light.png`
  - Trước fix (tái hiện B4): `.context/review-reports/device-2026-12-01-backlog/01-vi-daily-scrolled.png`
- [x] S11 (NoLocationView) — **residual risk được user chấp nhận 2026-12-01**: không chụp trên máy (cần xoá 3 vị trí đã lưu của user); bảo vệ bằng render test `home-no-location-frame` (nền bg.app) + reviewer round 2 PASS. User tự kiểm sau.
- [x] Sau fix round 2 (device verify #2): `20-ru-12h-top-light-r2.png`, `21-ru-12h-daily-light-r2.png` (Sáng 411 dp), `22-ru-12h-daily-light-360dp.png`, `25-vi-12h-daily-light-360dp.png` (360 dp) — không đè status bar

## Repro Verification

- Original repro: mở Home → cuộn xuống giữa trang trên Samsung A51 (Expo Go).
- Expected: status bar đọc được, chữ nội dung không chồng lên giờ/icon hệ thống (Tối và Sáng).
- Actual before fix: chữ "02/12 · 100% · 3 mm", "Chỉ số UV · 2 · Thấp", "Tầm nhìn 10 km" trượt dưới status bar trong suốt (B4); ảnh `01-vi-daily-scrolled.png`.
- Actual after fix: nội dung cuộn bị cắt dưới status bar, gradient thời tiết vẫn tràn lên vùng status bar (Tối và Sáng) — ảnh `03-vi-24h-scrolled-dark.png`, `04-vi-24h-moon-dark.png`, `09-ru-12h-daily-dark.png`, `10-ru-12h-scrolled-light.png`. Test CR-005 PASS.
- Evidence: device screenshots trên; test `HomeScreen.test.tsx` CR-005 (scroll marginTop, S11 frame background).
- Status: PASS (Home / LocationPage, device verify #1 2026-12-01). S11 re-check pending device.

## Residual risk
- S11 (NoLocationView) chưa có ảnh thiết bị sau fix round 2; cần chụp Tối/Sáng để xác nhận nền status bar.
- Pull-to-refresh trên Android: spinner nằm dưới inset thay vì dưới đỉnh màn (main session đã vuốt kéo làm mới qua adb trong device verify, app làm mới bình thường; chưa chụp ảnh spinner).

## Notes
- KHÔNG commit. Làm trên cây chính.
