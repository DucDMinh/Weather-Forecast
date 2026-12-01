# Task 02: Nhãn 12h dải "Dự báo theo giờ" (Home) gọn + không tràn cột (CR-002)

## Type
bug

## Classification / Risk
- Work item type: BUG
- Bug severity: medium
- Feature change type: n/a
- Scope: SINGLE_SURFACE
- Root cause category: UI_LOGIC
- Review level expected: NORMAL
- Blast radius: `apps/mobile/src/features/home/HourlyStrip.tsx`, helper nhãn gọn trong `@/weather/format`, locale × 9 nếu thêm key
- Doc impact: NO_DOC_IMPACT (hoặc design-spec khối theo giờ nếu có ghi dạng nhãn — builder xác nhận)
- Decision impact: YES — nhãn 12h dải Home dạng gọn (ghi chung decision với T01)

## Phase
3

## Description
User chốt 2026-12-01: nhãn 12h ở dải theo giờ Home dạng GỌN — mốc tròn giờ bỏ ":00": vi "3 CH", en "3 PM", ja "午後3時" (template i18n). Mốc lẻ phút (múi giờ +5:30, +5:45) giữ phút: "3:30 CH". S8 (HourlyDetail) giữ dạng đầy đủ của T01. 24h giữ nguyên.

## Root cause
Device test B1 (Samsung A51, Android, Expo Go): "Bây giờ3:00 CH4:00 CH…" — nhãn tràn sang cột kế dù đã có `adjustsFontSizeToFit` + `minimumFontScale 0.75` (`HourlyStrip.tsx:100-104`).
Evidence code: `styles.column = { flex: 1, alignItems: 'center' }` (`HourlyStrip.tsx:187`) → `Text` con được căn giữa và đo theo bề rộng nội dung, không bị bó theo bề rộng cột → trên Android `adjustsFontSizeToFit` không có khung giới hạn để co, chữ vẽ tràn ra 2 bên đè cột cạnh. Nhãn dài ("3:00 CH", "3:00 午後", "3:00 अपराह्न") > ~55 dp/cột.
Builder: xác nhận giả thuyết (đọc code/test); không chạy được máy thật → ghi Residual risk.

## Dependencies
- task-01 (helper 12h + template buổi theo ngôn ngữ)

## Acceptance Criteria
- [x] Helper nhãn gọn cho dải giờ (template i18n, ja "午後3時"); mốc lẻ phút giữ phút
- [ ] `Text` nhãn bị bó theo bề rộng cột (`alignSelf: 'stretch'` + `textAlign: 'center'`, style `hourLabel`) để co chữ thật sự hoạt động trên Android — không tràn ở vi/en/ja/ru/hi (chưa kiểm trên máy thật, xem Residual risk)
- [x] 24h giữ nguyên; "Bây giờ" giữ nguyên
- [x] Test render 12h (vi + en + ja) kiểm nhãn dạng gọn ("4 SA", "11 CH", "11 PM", "午後11時"); test helper mốc lẻ phút + 12 trưa/đêm; test zh `formatTime` 12h đầy đủ "下午6:30"
- [x] typecheck + lint + test mobile PASS

## Implementation summary
- Root cause (xác nhận bằng đọc code): `column` là `alignItems: 'center'` nên `Text` nhãn được đo theo nội dung, không bị bó theo bề rộng cột. `adjustsFontSizeToFit` cần bề rộng có giới hạn để co; thiếu nó trên Android, chữ vẽ tràn sang cột bên cạnh.
- Fix: `hourLabel: { alignSelf: 'stretch', textAlign: 'center' }` cho `Text` nhãn trong `HourlyStrip.tsx`; cột giữ `alignItems: 'center'` để glyph và nhiệt độ vẫn căn giữa.
- Helper: `formatCompactHourLabel` (`apps/mobile/src/weather/format.ts`) thay `formatHourLabel` (đã xoá pass-through). Dùng `twelveHourFace` + `periodLabel` (tách từ `formatTime`, không nhân bản logic). Mốc tròn giờ → `forecast:hour12h`; 24h và mốc lẻ phút → `formatTime`.
- Locale: key mới `hour12h` ở 9 locale `apps/mobile/src/i18n/locales/*/forecast.json` (en es hi id ja pt ru vi zh). Parity test PASS.
- S8 `HourlyDetailScreen.tsx`: chuyển sang `formatTime` (dạng đầy đủ, không đổi output).

## Verification summary
- TDD: trước fix, `format.test.ts` + `forecast.test.tsx` có 11 test FAIL (`formatCompactHourLabel is not a function`, nhãn 12h cũ, thiếu style). Sau fix: 4 suite, 230 test PASS.
- `pnpm --dir apps/mobile typecheck`: exit 0.
- `pnpm --dir apps/mobile lint`: exit 0.
- `pnpm --dir apps/mobile test`: 32 suites, 748 tests PASS.
- Doc impact: `.context/design-spec.md` không ghi nhãn dải giờ 12h (grep: không khớp) → không drift. Decision #48 đã cập nhật (không tạo decision mới).

## Repro Verification
- Status: **PASS có lỗi đã biết (user chấp nhận 2026-12-01)** — xem mục "Final status" cuối file. (Dòng PENDING cũ của round 1 đã được thay.)

## Residual risk
- Chưa chạy trên máy thật Samsung A51 / Android. Fix dựa trên đọc code + test style; cần device test lại màn 360 dp và 411 dp (vi, en, ja, ru, hi) để xác nhận không còn tràn/chồng.
- Test chỉ khẳng định style `alignSelf`/`textAlign`; không chứng minh được hành vi co chữ của Android.
- ru/hi chưa render test; độ dài "3 CH"/"3 PM" ngắn nên rủi ro thấp, nhưng chưa đo.

## Notes
- KHÔNG commit. Làm trên cây chính.

## Device verify #1 (2026-12-01) — FAIL, fix round 2
- Máy: Samsung A51, Expo Go, 1080×2400 @ density 420 (≈411 dp). Ảnh: `.context/review-reports/device-2026-12-01-backlog/06-ja-12h-top-dark.png`, `07-hi-12h-top-dark.png`, `03-vi-24h-scrolled-dark.png`.
- Kết quả: vi "4 CH … 8 CH" OK; ja "午後4時午後5時午後6時…" và hi "4 अपराह्न5 अपराह्न6 अपराह्न…" KHÔNG tràn nhưng các nhãn dính liền, không đọc tách được.
- Fix round 2: `hourLabel` thêm `paddingHorizontal: space.xs` (token theme, 4 dp mỗi bên) giữa `alignSelf: 'stretch'` + `textAlign: 'center'`; giữ `numberOfLines={1}` + `adjustsFontSizeToFit` + `minimumFontScale={0.75}` (không đổi xuống 0.7 — chưa có ảnh chứng minh cần). Token `space.xs` = 4 dp, không có token 2–3 dp nên lấy token gần nhất.
- Test: `forecast.test.tsx` describe HourlyStrip — assert `paddingHorizontal: 4` cùng `alignSelf`/`textAlign` (FAIL trước fix, PASS sau fix).
- Verify: `pnpm --dir apps/mobile typecheck` exit 0; `pnpm --dir apps/mobile lint` exit 0; `pnpm --dir apps/mobile test` 32 suites / 760 tests PASS.
- Repro Verification: vẫn **pending device re-check** (main session chụp lại ja/hi/vi 12h). Không tick tiêu chí cần máy.
- Residual risk: 4 dp mỗi bên làm cột hẹp hơn (~360 dp còn ~43 dp nội dung/cột); ja/hi có thể co chữ nhiều hơn 0.75 — cần ảnh thật để quyết định có hạ `minimumFontScale`.

## Device verify #2 (2026-12-01) — FAIL
- Máy: Samsung A51, Expo Go, 411 dp và 360 dp. Ảnh: `.context/review-reports/device-2026-12-01-backlog/26-ja-12h-top-light-411-r2.png` (ja "午後4" mất "時"), `27-hi-12h-top-light-411-r2.png` (hi chỉ còn "4"), `24-vi-12h-top-light-360dp.png` (vi "Bây giờ" → "Bây").
- Root cause (xác nhận từ ảnh và code): Android KHÔNG co chữ với `adjustsFontSizeToFit`. `numberOfLines={1}` làm chữ xuống dòng và cắt dòng 2 (buổi, hoặc "giờ"). Một dòng không đủ chỗ cho số giờ + buổi ở cột ~50 dp.

## Redesign round 3 (user chốt: nhãn 2 dòng)
- Thiết kế: dòng trên = số giờ (style `label`), dòng dưới = buổi (style `caption`, cùng màu). Mốc 24h giữ 1 dòng. Cột "Bây giờ" không có dòng buổi nhưng khối nhãn cao cùng 2 dòng (`minHeight` = 2 × `label.lineHeight` = 36 dp ở 12h) để các cột thẳng hàng.
- Helper: `formatHourStripParts` → `{ hour, period? }` (format.ts). `formatCompactHourLabel` đã xoá. `formatTime` không đổi.
- i18n: thêm `forecast:hourOnly12h` ở 9 locale (`{{hour}}`; ja `{{hour}}時`; zh `{{hour}}时`), xoá `forecast:hour12h` ở 9 locale. Parity PASS.
- A11y: cột đọc giờ đầy đủ qua `formatTime` ("4:00 SA"); "Bây giờ" vẫn đọc như cũ.
- Bỏ `adjustsFontSizeToFit`, `minimumFontScale`, `paddingHorizontal` vòng 2 (không cần nữa). Không có `numberOfLines` trên nhãn giờ/buổi.
- Ước lượng bề rộng ở 360 dp (chưa đo máy; Roboto ~0.5 em):
  - Màn 360 − 2 × 20 margin = 320; Card `paddingHorizontal` sm 8 × 2 → 304; / 6 = **≈ 50.7 dp/cột** (trước đây ≈ 42.7 khi còn padding 4 × 2).
  - "Bây giờ" 13 sp/500 ≈ 42 dp → vừa.
  - "Сейчас" ≈ 40 dp → vừa.
  - "Sekarang" (id, không nằm trong brief) ≈ 52 dp → **sát hoặc vượt 50.7**. Có thể xuống dòng giữa từ. Khối đã cao 2 dòng nên không lệch hàng, nhưng ngắt từ là xấu. Residual risk.
  - "अपराह्न" caption 12 sp ≈ 45 dp → vừa. Nếu vượt, dòng buổi xuống dòng (không cắt) và khối có thể cao hơn → lệch hàng. Residual risk.
  - "4時", "3:30", "午後", "CH" ≤ 25 dp → vừa.
- Test (TDD, FAIL trước khi sửa): `forecast.test.tsx` describe HourlyStrip (12h tách giờ/buổi vi/en/ja, a11y "4:00 SA", style không còn shrink, `hour-period` 5 cột ở 12h và 0 ở 24h); `format.test.ts` describe `formatHourStripParts` (24h, vi/en/ja/zh, sáng/chiều, nửa đêm/trưa = 12, +05:30 giữ phút).
- Acceptance cần máy (360 dp và 411 dp; vi, en, ja, ru, hi, id): giữ `[ ]`, chưa tick.
- Verify: `pnpm --dir apps/mobile typecheck` exit 0; `pnpm --dir apps/mobile lint` exit 0; `pnpm --dir apps/mobile test` 32 suites / 766 tests PASS.
- Repro Verification: **pending device re-check #3** (chụp vi/ja/hi/ru 12h ở 360 dp và 411 dp).
- Residual risk: chưa đo trên máy; bề rộng trên là ước lượng; "Sekarang" và dòng buổi hi có thể vượt cột; font scale hệ thống lớn chưa xét; 24h không đổi chiều cao.

## Device verify #3 (2026-12-01) — PASS cho nhãn giờ, FAIL 2 lỗi ở cột "now"
- Máy: Samsung A51, Expo Go. Ảnh 31–40 trong `.context/review-reports/device-2026-12-01-backlog/`.
- PASS: nhãn 2 dòng giờ/buổi cho mọi cột giờ ở mọi ngôn ngữ (vi/ru 360+411, hi 411, id 360).
- FAIL 1 (360 dp): nhãn "now" là một từ không có khoảng trắng bị ngắt giữa từ. ru "Сейча/с" (38-ru-360-daily.png), id "Sekar/ang" (36-id-360-top.png). vi "Bây / giờ" ngắt ở khoảng trắng, chấp nhận được.
- FAIL 2: cột now lệch dọc khoảng 8 dp so với các cột giờ (31-vi-411-top.png, 34-hi-411-top.png).

### Fix (device verify #3)
- Now label là `NowLabel` (testID `now-label`). Android không co chữ, nên label tự co: `onTextLayout` gọi `nextNowFontSize(size, lines, hasSpace)`. Mỗi lần layout có >1 dòng và nhãn KHÔNG có khoảng trắng thì giảm 1 sp, tối thiểu 10 sp. Nhãn có khoảng trắng (vi "Bây giờ") giữ 13 sp và ngắt ở khoảng trắng. Cỡ chữ gắn với chuỗi đã đo, đổi ngôn ngữ thì bắt đầu lại từ 13 sp.
- Lệch dọc: khối nhãn mỗi cột có testID `hour-block`. Ở 12h, mọi khối (kể cả now) đều có `minHeight` = 2 × label.lineHeight = 36. Test guard mới kiểm 6/6 khối. Code trước đó đã có minHeight cho cột now, nên lệch 8 dp trên ảnh 31/34 chưa được giải thích từ code. Cần máy build lại để xác nhận.
- Test (TDD, FAIL trước khi sửa): ru "Сейчас" không khoảng trắng → 13 → 12 → … → 10 sp; vi "Bây giờ" giữ 13 sp; 6/6 `hour-block` có minHeight 36.
- Verify: typecheck exit 0; lint exit 0; test 32 suites / 769 tests PASS.
- Repro Verification: **pending device re-check #4** cho cột now (360 dp ru/id, 411 dp vi/hi, căn dọc glyph/nhiệt). Phần giờ/buổi đã PASS với ảnh 31–40, không cần chụp lại.
- Residual risk: font size tối thiểu 10 sp có thể quá nhỏ với một số từ dài; đo onTextLayout trên Android thật chưa kiểm, có thể nhảy 1 frame; lệch 8 dp chưa tái hiện được trong jest.

## Device verify #4 (2026-12-01) — FAIL cho cột now (2 lỗi)
- Ảnh: `.context/review-reports/device-2026-12-01-backlog/41-vi-411-top-r4.png`, `42-ru-360-top-r4.png`, `43-id-360-top-r4.png`. Đo uiautomator vi 411 dp: nhiệt cột now top = 1328 px, cột giờ top = 1350 px (lệch 22 px ≈ 8 dp).
- FAIL 1 (lệch dọc): `minHeight` = 2 × label.lineHeight = 36 dp không khớp chiều cao thật. Khối giờ + buổi thực tế ≈ 62 px (dòng giờ) + ~55 px (dòng buổi) ≈ 117 px. Font metrics thực tế lớn hơn lineHeight khai báo nên số cứng sai.
- FAIL 2 (co chữ): id 360 dp vẫn "Sekaran/g". Co từng 1 sp/lần render không kịp hoặc dừng sớm. ru "Сейчас" đã vừa 1 dòng.

### Fix (device verify #4)
- Lệch dọc: bỏ `minHeight` số cứng. Cột now ở 12h có thêm 1 dòng buổi giữ chỗ (testID `hour-period-spacer`, cùng style caption, nội dung là U+00A0, `importantForAccessibility="no"`). Khối nhãn của mọi cột giờ đều có đủ 2 dòng (giờ + buổi / giữ chỗ) nên chiều cao khớp theo cấu trúc, không theo số đo. Khối có testID `hour-block`.
- Co chữ một bước: `NowLabel` đo chiều rộng tự nhiên của nhãn ở cỡ 13 sp bằng một Text ẩn (testID `now-measure`, absolute, rộng 1000 dp, không bao giờ xuống dòng). Chiều rộng khả dụng lấy từ `onLayout` của nhãn hiển thị (testID `now-label`). Cỡ chữ = `fitNowFontSize(natural, available)` = `max(9, floor(13 × available / natural))`, chỉ áp dụng cho nhãn không có khoảng trắng. Chỉ một bước, không vòng lặp.
- Safety net: nhãn không khoảng trắng vẫn xuống >1 dòng sau khi co thì giảm thêm 1 sp mỗi lần layout, không dưới 9 sp.
- Nhãn có khoảng trắng (vi "Bây giờ") giữ 13 sp và xuống 2 dòng ở khoảng trắng, như trước.
- Ghi chú: brief đề xuất lấy tổng width các line của chính nhãn hiển thị. Cách đó không biết được bề rộng chữ khi nhãn đã xuống dòng, nên dùng Text ẩn đo bề rộng tự nhiên.
- Test (TDD, FAIL trước khi sửa): ru "Сейчас" natural 60 / available 50 → 10 sp; natural 200 → sàn 9 sp; natural 40 → giữ 13 sp; vi "Bây giờ" giữ 13 sp; safety net 13 → 12 sp; cột now có `hour-period-spacer` (fontSize 12, `importantForAccessibility="no"`), 5 `hour-period`, 6 `hour-block`.
- Verify: typecheck exit 0; lint exit 0; test 32 suites / 772 tests PASS.
- Repro Verification: **pending device re-check #5** cho cột now: 360 dp id "Sekarang" phải vừa 1 dòng, 360 dp ru "Сейчас" vừa, 411 dp vi căn dọc thẳng với nhiệt các cột giờ (uiautomator: chênh lệch top nhiệt ≈ 0 px).
- Residual risk: Text ẩn 1000 dp dựa vào `onTextLayout` không bị giới hạn bởi cha trên Android thật, chưa kiểm trên máy; chiều rộng đo được ở cỡ 13 sp có thể lệch vài px so với cỡ sau co; sàn 9 sp có thể nhỏ với từ rất dài; chưa chắc 2 dòng giờ/buổi thật có cùng chiều cao cho mọi ngôn ngữ CJK.

## Final status (close-out 2026-12-01)
- Thiết kế cuối (user chốt sau device verify #2): nhãn 12h 2 dòng giờ/buổi — `formatHourStripParts` + `forecast:hourOnly12h` (ja "4時"/zh "4时"), không dựa adjustsFontSizeToFit; cột now có dòng buổi giữ chỗ + tự co 1 bước (sàn 9 sp) cho nhãn 1 từ. Các mục Root cause/Implementation/acceptance phía trên mô tả thiết kế round 1–2 (`alignSelf`, `hour12h`, `formatCompactHourLabel`) — **đã bị thay thế**, giữ làm lịch sử.
- Device verify #5 (Samsung A51, Expo Go, OWM thật): vi 411 dp top nhiệt 6 cột = 1350 px (thẳng hàng) `.context/review-reports/device-2026-12-01-backlog/44-vi-411-top-r5.png`; id 360 dp "Sekarang" 1 dòng `.context/review-reports/device-2026-12-01-backlog/45-id-360-top-r5.png`; ru 360 dp "Сейчас" 1 dòng `.context/review-reports/device-2026-12-01-backlog/46-ru-360-top-r5.png`; giờ/buổi đúng ở vi/ja/hi/ru/id/en: `31-vi-411-top.png`, `33-ja-411-top.png`, `34-hi-411-top.png`, `35-id-411-top.png`, `37-hi-360-top.png`, `40-ja-360-top.png`. Trước fix: `06`, `07`, `24`, `26`, `27`.
- Review: round 1 FAIL (unverifiable), round 2 STRICT FAIL — F1 MAJOR (vi 360 dp "Bây giờ" 2 dòng → cột now lệch; 24h tương tự), F2 MAJOR (task file chưa cập nhật — đã xử lý ở mục này). Report: `.context/review-reports/bug-12h-time-format-phase-1-task-02-round-2-review.md`.
- **User quyết 2026-12-01: chấp nhận CR-002 như hiện tại**; F1 + MINOR F3–F5 chuyển sang backlog **CR-007** (`spec/changes/2026-12-01-hourly-now-label-360dp.md`). Không escalate.
