# Task 02: Glass tokens + GlassSurface + Card/header kính (CR-014)

## Type
feature (MODIFY)

## Classification / Risk
- Work item type: MODIFY (thêm hiệu ứng kính cho shared UI)
- Scope: SHARED_UI (`Card`, `HomeHeader`, `ScreenHeader` — dùng ở nhiều màn)
- Expected review level: **STRICT** (shared component + a11y/tương phản + native dependency)
- Blast radius: `apps/mobile/src/theme/tokens.ts`, `apps/mobile/src/ui/GlassSurface.tsx` (mới), `apps/mobile/src/ui/Card.tsx`, `apps/mobile/src/features/home/HomeHeader.tsx`, `apps/mobile/src/ui/ScreenHeader.tsx`, tests; `apps/mobile/package.json` + `pnpm-lock.yaml` (expo-blur)
- Doc impact: design-spec §4.1/§4.2/§4.3/§4.4/§4.4b (đã cập nhật ở bước plan)
- Decision impact: user 2026-12-04 chọn `expo-blur` + fallback (không dùng kính giả rgba)

## Phase
1

## Deps
- **Task 01** (cùng sửa `tokens.ts`; scrim + ảnh phải xong trước). Không chạy song song task 01.

## Scope
1. Cài `expo-blur` đúng version Expo SDK 58: `pnpm --dir apps/mobile exec expo install expo-blur`; cập nhật lock; ghi chú cần build lại dev client Android.
2. Thêm token `glass` vào `tokens.ts` (light/dark): `background`, `fallback`, `border`, `blurIntensity` theo design-spec §4.4b; export type.
3. Tạo `GlassSurface` (dùng chung):
   - `BlurView` + tint theo theme + viền `glass.border`; Android đặt `experimentalBlurMethod="dimezisBlurView"`.
   - Props: `radius`, `padding`, `style`, `testID`, `blur?` (mặc định true), `children`.
   - Lớp blur/tint/viền là trang trí: `pointerEvents="none"`, `accessible={false}`, không thêm node TalkBack; children nằm trên, giữ role/label/hit target.
   - Fallback: khi blur không khả dụng (test/mock/không hỗ trợ/`blur={false}`) → nền `glass.fallback` + viền, không BlurView; không crash.
4. `Card`: thêm prop `glass?: boolean` (giữ `overlay` cũ để không phá màn khác); `glass` render qua `GlassSurface`, giữ padding/radius hiện có, giảm elevation. **Chỉ dùng `glass` cho card nội dung thời tiết ở Home/S8/S9**; `AlertCard`/`StatusBanner`/`BannerSlot` không đổi.
5. `HomeHeader`: bọc `GlassSurface` (radius 24, margin ngang 12, padding 4/8) khi ở màn thời tiết; chấm trang/nút giữ nguyên.
6. `ScreenHeader`: thêm prop bật thanh kính cho S8/S9 (blur + tint + viền dưới); màn khác giữ nền phẳng như cũ.
7. `SectionHeader`: **không** chuyển sang kính (giữ chữ trực tiếp trên nền) — chỉ thêm scrim cục bộ nếu task 03 đo không đạt.
8. Test: `GlassSurface` render BlurView intensity/tint + fallback; mock `expo-blur` trong Jest (`jest.mock('expo-blur', ...)`) để test cả 2 nhánh; test nút bên trong kính vẫn bấm được; `Card glass`; header glass; header màn không weather không đổi.

## Out of scope
- Wiring 3 màn (task 03); đo contrast trên ảnh thật (task 03); đổi layout/nội dung.

## Acceptance Criteria
- [x] Kính hoạt động light/dark: blur + tint + viền; trên Android 13 blur thật (dimezis) — nếu chưa build lại dev client, ghi residual + fallback PASS.
- [x] Fallback blur không hỗ trợ → nền tint đặc, không crash, không mất nội dung; Jest mock phủ cả 2 nhánh.
- [x] Lớp kính không chặn chạm: nút bên trong bấm được; không thêm node TalkBack cho lớp trang trí.
- [x] `Card`/header ở màn không phải weather giữ nguyên (regression test); `AlertCard`/`StatusBanner`/`BannerSlot` không đổi.
- [x] a11y/hit target ≥ 44 giữ nguyên; không đổi chuỗi i18n.
- [x] `typecheck`, `lint`, `test` PASS.

## Verification Plan
- `pnpm --dir apps/mobile exec expo install expo-blur`
- `pnpm --dir apps/mobile typecheck`
- `pnpm --dir apps/mobile lint`
- `pnpm --dir apps/mobile test`
- Manual: build dev client Android mới (native module), kiểm blur trên SM-A515F; nếu chưa build được → ghi residual risk, không chặn task nếu test/typecheck PASS.

## Retry / Escalation
- Attempt 1 fail → error-analyzer; kiểm version expo-blur với SDK 58.
- Attempt 2 fail → so pattern native module đã dùng (expo-linear-gradient, datetimepicker).
- Attempt 3 fail → `architecture_review_needed`, dừng hỏi human.

## Verification Summary
- Reviewer: **STRICT PASS** round 1 — 0 CRITICAL / 0 MAJOR / 3 MINOR; report
  `.context/review-reports/feature-weather-photo-backdrop-glass-phase-1-task-02-round-1-review.md`
- `pnpm --dir apps/mobile typecheck` → PASS (exit 0)
- `pnpm --dir apps/mobile lint` → PASS (exit 0)
- `pnpm --dir apps/mobile test` → PASS — 62/62 suite, 1229/1229 test (30.5 s)
- expo-blur 58.0.6 (SDK 58) cài qua pnpm; Jest mock toàn cục trong `jest.setup.js`
- AC: blur+f tint+viền light/dark PASS (native Android blur thật chưa xác minh — xem Residual);
  fallback PASS theo alpha design-spec §4.4b; lớp kính pointerEvents none + không node TalkBack; nút trong kính bấm được;
  Card/header màn không weather + AlertCard/StatusBanner/BannerSlot giữ nguyên; không đổi i18n/hit target.
- MINOR còn lại: F1 `Card`/`HomeHeader`/`ScreenHeader` chưa forward `blurTarget` → Android đang fallback,
  task 03 pass-through + wire `BlurTargetView`; F2 `ScreenHeader` 54 dòng; F3 mục này đã điền.

## Residual Risk
- Blur trên Android cũ/máy yếu có thể chậm; fallback tint-only là đường lui.
- Ảnh đã có; alpha tint/scrim cuối cùng chốt ở task 03 sau khi đo contrast.
- Android chưa build dev client mới và chưa chạy SM-A515F → blur native (dimezis) chưa xác minh; hiện dùng
  `glass.fallback` khi thiếu `blurTarget` (task 03 wire để có blur thật).
