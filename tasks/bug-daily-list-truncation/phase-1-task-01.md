# Task 01: DailyList (Home) không cắt nhãn ngày + mô tả tối đa 2 dòng (CR-004)

## Type
bug

## Classification / Risk
- Work item type: BUG
- Bug severity: medium
- Feature change type: n/a
- Scope: SINGLE_SURFACE
- Root cause category: UI_LOGIC
- Review level expected: NORMAL
- Blast radius: `apps/mobile/src/features/home/DailyList.tsx`
- Doc impact: DESIGN — `.context/design-spec.md` §4.6 (bố cục 2 tầng) + decision #50 (user chốt 2026-12-01)
- Decision impact: NO

## Phase
3

## Description
Hàng "Dự báo theo ngày" ở Home phải hiện đủ nhãn ngày ("Hôm nay", "Сегодня", "Hoje"…) và mô tả thời tiết đọc được (tối đa 2 dòng), không đẩy cột nhiệt độ.

## Root cause
`DailyList.tsx:18` `DAY_COLUMN_WIDTH = 52` cố định + nhãn `numberOfLines={1}` (`:50`) → "Hôm nay"/"Сегодня" (> 52 dp ở `type.label`) bị cắt "…"; mô tả `numberOfLines={1}` (`:110`) → "bầu trời quang …", "облачно с про…". Device test B3.

## Dependencies
- none

## Acceptance Criteria
- [x] Nhãn ngày không bị cắt ở vi/ru/pt/es/id (vd cột ngày đủ rộng cho nhãn dài nhất / minWidth thay cho width cố định, các hàng vẫn thẳng cột) — PASS trên máy (device verify #3, bố cục 2 tầng): `.context/review-reports/device-2026-12-01-backlog/31-vi-411-daily.png`, `32-ru-411-daily.png`, `38-ru-360-daily.png`, `39-vi-360-daily.png` (hàng thẳng cột, "Hôm nay"/"Сегодня" đủ chữ)
- [x] Mô tả `numberOfLines={2}`, cột nhiệt độ không bị đẩy/co (flexShrink 0) — evidence: `DailyList.tsx` (`numberOfLines={2}` ở mô tả, `flexShrink: 0` ở nhiệt độ); test CR-004 PASS
- [x] Màn ~360 dp vẫn đủ chỗ (glyph + mô tả + nhiệt) — tính toán bên dưới; PASS trên máy 360 dp (wm density 480): `.context/review-reports/device-2026-12-01-backlog/38-ru-360-daily.png`, `39-vi-360-daily.png` — không ngắt giữa từ, giọt nước liền số
- [x] Test render chuỗi dài (ru "Сегодня" + "облачно с прояснениями", vi "Hôm nay" + "bầu trời quang đãng"): nhãn không còn `numberOfLines=1`, mô tả `numberOfLines=2`, nhiệt `flexShrink 0` — `forecast.test.tsx` describe DailyList (2 case it.each) — FAIL trước fix (`Received: 1`), PASS sau fix
- [x] typecheck + lint + test mobile PASS — `pnpm --dir apps/mobile typecheck` exit 0; `pnpm --dir apps/mobile lint` exit 0; `pnpm --dir apps/mobile test` 32 suites / 758 tests PASS

## Width check @ 360 dp (tính toán)
- Màn: screenMargin 20×2 → 320 dp; Card padding list `paddingHorizontal: space.lg` 16×2 → hàng 288 dp.
- Khoảng cách: `gap: space.md` 12 × 3 khoảng = 36 dp.
- Glyph `icon.daily` = 30 dp.
- Nhiệt `bodyL` 16 dp w500 "30° / 10°" ≈ 64 dp (ước lượng; "−10° / −20°" ≈ 90 dp, vẫn trong ngân sách bên dưới nếu cột giữa co).
- Nhãn cột ngày: `minWidth` 60 dp; "Сегодня" 13 dp w500 ≈ 52 dp → vừa; "Hôm nay" ≈ 50 dp.
- Cột giữa còn lại: 288 − 36 − 30 − 64 − 60 = **98 dp**.
- Mô tả 15 dp (2 dòng ≈ 196 dp text): "облачно с прояснениями" ≈ 160 dp → 2 dòng; "bầu trời quang đãng" ≈ 140 dp → 2 dòng.
- Precip caption 12 dp "100% · 18,6 mm" ≈ 80 dp < 98 dp → 1 dòng.
- Kết luận: đủ chỗ ở 360 dp theo ước lượng. Font scale hệ thống > 1.0 chưa tính = Residual risk.

## Repro Verification
- Original repro: Home → khối "Dự báo theo ngày", vi/ru, Samsung A51 (Expo Go), OWM thật (device test B3).
- ~~(đã thay bởi Repro Verification PASS ở dòng 86, device verify #3)~~ Status: **pending device** — không chạy được máy thật trong task này. Test CR-004 (jest) đã chứng minh nhãn/mô tả không còn bị giới hạn 1 dòng; ảnh bằng chứng trên máy cần chụp ở 360 dp và 411 dp (vi + ru).
- Residual risk: font scale hệ thống lớn có thể làm nhãn dài hơn ước lượng; ảnh thật chưa có.

## Files changed
- `apps/mobile/src/features/home/DailyList.tsx`
- `apps/mobile/src/features/home/forecast.test.tsx` (chỉ describe DailyList, thêm 1 it.each)

## Commit
- KHÔNG commit (theo yêu cầu: làm uncommitted trên cây chính).

## Notes
- KHÔNG commit. Làm trên cây chính.

## Device verify #1 (2026-12-01) — FAIL, fix round 2
- Máy: Samsung A51, Expo Go, 1080×2400 @ density 420 (≈411 dp). Ảnh: `.context/review-reports/device-2026-12-01-backlog/09-ru-12h-daily-dark.png` (ru), vi/ru 'Hôm nay'/'Сегодня' đã đủ chữ.
- Kết quả: (1) lệch cột: hàng "Сегодня"/"Hôm nay" rộng hơn nên glyph + mô tả lệch phải so với "Ср"/"Чт"; (2) ru mô tả ngắt giữa từ: "облачно с пр / ояснениями".
- Fix round 2:
  1. Cột ngày dùng chung bề rộng = nhãn rộng nhất: `DayLabel` report `onLayout` width tự nhiên; `DailyList` giữ max (state gắn `language`, đổi ngôn ngữ thì đo lại từ đầu — không setState trong effect vì lint `set-state-in-effect`). `DayLabel` áp `width: columnWidth` khi đã đo xong; trước đó giữ `minWidth: 60`.
  2. `Text` mô tả thêm `android_hyphenationFrequency="normal"` (RN 0.88.1 có prop, Android-only) — ngắt theo từ điển; giữ `numberOfLines={2}`, nhiệt `flexShrink: 0`.
- Test (forecast.test.tsx describe DailyList): (a) mới "all day labels share the widest measured column width so rows line up" — fire `layout` trên 8 `day-label` với width khác nhau, assert mọi nhãn `width: 72` (FAIL trước fix); (b) it.each CR-004 thêm assert `android_hyphenationFrequency: 'normal'` (FAIL trước fix, ru+vi).
- Verify: `pnpm --dir apps/mobile typecheck` exit 0; `pnpm --dir apps/mobile lint` exit 0; `pnpm --dir apps/mobile test` 32 suites / 760 tests PASS.
- Repro Verification: vẫn **pending device re-check** (main session chụp lại vi/ru 360/411 dp). Không tick tiêu chí cần máy.
- Residual risk: đo bằng `onLayout` chưa chứng minh trên Android thật (jest mock layout) — có thể thoáng nhảy cột 1 frame khi lần đo đầu; hyphenation chỉ có hiệu lực nếu Android có dictionary cho ru; font scale lớn chưa kiểm.

## Device verify #2 (2026-12-01) — FAIL
- Máy: Samsung A51, Expo Go, 411 dp và 360 dp. Ảnh: `.context/review-reports/device-2026-12-01-backlog/21-ru-12h-daily-light-r2.png` (ru 411 dp: "пр/ояснениями" vỡ chữ), `22-ru-12h-daily-light-360dp.png` và `25-vi-12h-daily-light-360dp.png` (ru/vi 360 dp vỡ).
- Root cause: mô tả nằm trong cột giữa còn ~98 dp (sau glyph, cột ngày và nhiệt), nên ngắt từ và chữ bị vỡ. Cột ngày mỗi hàng có bề rộng riêng nên các hàng lệch. `android_hyphenationFrequency` không cứu ru (máy locale vi không có từ điển ru).

## Redesign round 3 (user chốt: hàng 2 tầng, CR-004)
- Tầng trên: cột ngày (bề rộng chung = nhãn rộng nhất) · glyph 30 · (flex) · cao/thấp `bodyL`/500 (`flexShrink 0`).
- Tầng dưới: thụt tới mép trái glyph (bề rộng cột ngày + gap md 12), gồm mô tả (`body`, tối đa 2 dòng, `flexShrink 1`) và chip mưa nguyên khối (giọt nước + "{pop}% · {lượng}", `flexShrink 0`). Chip có thể xuống dòng riêng khi mô tả đã đủ hàng, nên giọt không bao giờ tách khỏi số. Đây là chỗ lệch nhẹ so với "tối đa 2 dòng" của brief: mô tả tối đa 2 dòng, chip thêm tối đa 1 dòng.
- Bỏ `android_hyphenationFrequency` (bề rộng tầng dưới đã đủ, không còn ngắt giữa từ theo tính toán).
- Tính bề rộng tầng dưới ở 360 dp: màn 320; Card `list` padding 16 × 2 → hàng 288 dp; cột ngày W = 60 (min, trước đo) đến ~72 (nhãn rộng nhất đo được); thụt = W + 12 → tầng dưới = 288 − (W + 12) ≈ **204–216 dp** (≥ ~200 dp, đạt). Mô tả ru dài nhất ("облачно с прояснениями" ≈ 160 dp) và chip "100% · 18,6 mm" (caption ≈ 80 dp) vừa trong bề rộng này.
- A11y hàng giữ nguyên: một button, một câu đọc.
- Test (TDD): `forecast.test.tsx` describe DailyList: "two tiers" (testID `daily-top` có ngày + nhiệt, `daily-detail` có mô tả + chip, `marginLeft` = 60 + md); CR-004 (ru/vi) giữ `numberOfLines` 2 và `flexShrink 0` của nhiệt; bỏ assert hyphenation; test cột ngày chung giữ nguyên.
- ~~(đã thay bởi Repro Verification PASS ở dòng 86, device verify #3)~~ Acceptance cần máy (360 dp và 411 dp, vi và ru): giữ `[ ]`, chưa tick.
- Verify: `pnpm --dir apps/mobile typecheck` exit 0; `pnpm --dir apps/mobile lint` exit 0; `pnpm --dir apps/mobile test` 32 suites / 766 tests PASS.
- Repro Verification: **PASS** — device verify #3 2026-12-01 (Samsung A51, Expo Go, OWM thật): 411 dp `.context/review-reports/device-2026-12-01-backlog/31-vi-411-daily.png`, `32-ru-411-daily.png`, `34-hi-411-top.png`; 360 dp `38-ru-360-daily.png`, `39-vi-360-daily.png`. Trước fix: `01-vi-daily-scrolled.png`, `09-ru-12h-daily-dark.png`, `22-ru-12h-daily-light-360dp.png`, `25-vi-12h-daily-light-360dp.png`. Reviewer round 1 FAIL chỉ vì mục này chưa cập nhật.
- ~~(đã thay bởi Repro Verification PASS ở dòng 86, device verify #3)~~ Residual risk: chưa đo trên máy; bề rộng là ước lượng; đo cột bằng `onLayout` chưa kiểm trên Android thật (jest mock layout) nên có thể nhảy 1 frame; font scale hệ thống lớn chưa xét.
