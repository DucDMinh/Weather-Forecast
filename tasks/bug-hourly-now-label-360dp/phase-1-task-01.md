# Task 01: Nhãn "now" của dải theo giờ luôn 1 dòng, cột now thẳng hàng ở 360 dp (CR-007)

## Type
bug

## Classification / Risk
- Work item type: BUG
- Bug severity: MINOR (lệch layout, không mất dữ liệu)
- Feature change type: n/a
- Scope: SINGLE_SURFACE
- Root cause category: UI layout (nhánh xử lý riêng cho nhãn có khoảng trắng)
- Review level expected: NORMAL
- Blast radius: `apps/mobile/src/features/home/HourlyStrip.tsx` (`NowLabel`, `fitNowFontSize`), test HourlyStrip trong `forecast.test.tsx`, `.context/design-spec.md` §4.5
- Doc impact: `.context/design-spec.md` §4.5 (F4, khớp Decision 51). Không đổi i18n, API, requirement R-xx
- Decision impact: CÓ — Decision 51 (session chính thêm): mọi nhãn now co 1 bước theo bề rộng đo, sàn 9 sp; thay phần cột now của #50 (lưu ý: #48 là helper giờ 12h, không phải luật co chữ)

## Phase
1

## Root cause (đã chứng minh từ code + review round 2 CR-002)
- `HourlyStrip.tsx:109-116`: `hasSpace` (nhãn có khoảng trắng, vd vi "Bây giờ") bỏ qua bước fit, giữ 13 sp và được phép xuống dòng. Ở cột ~50 dp của màn 360 dp, nhãn thành "Bây / giờ" (2 dòng). Ở 12h còn cộng thêm dòng buổi giữ chỗ (`HourlyStrip.tsx:185-193`) nên khối cột now cao 3 dòng, trong khi cột giờ chỉ 2 dòng. Hậu quả: glyph và nhiệt độ của cột now bị đẩy xuống khoảng 18 dp. Ở 24h cũng vậy: 2 dòng cạnh "15:00" 1 dòng.
- F3 (`HourlyStrip.tsx:118-121`): safety net tăng `steps` ngay ở lần layout đầu, khi `measured`/`availableWidth` chưa có, nên sau khi fit cỡ chữ bị co thừa 1 sp.
- F5 (`HourlyStrip.tsx:30`): `NOW_LABEL_BASE_SIZE = 13` là số cứng, lặp lại token `theme.type.label.fontSize` (tokens.ts:299).

## Fix (thiết kế)
1. Bỏ nhánh `hasSpace`: **mọi** nhãn now đều đi qua `fitNowFontSize(natural, available)`. Text ẩn đo bề rộng tự nhiên trên 1 dòng (rộng 1000 dp, không xuống dòng) nên đo được cả nhãn có khoảng trắng.
2. Nhãn hiển thị có `numberOfLines={1}` không? **Không thêm**: Android sẽ cắt dòng 2 (device verify #2). Giữ cơ chế co + safety net.
3. Safety net (F3): chỉ tăng `steps` khi `measured !== undefined && availableWidth !== undefined`, tức là sau khi đã fit. Áp cho mọi nhãn, sàn 9 sp.
4. Cỡ gốc (F5): lấy `theme.type.label.fontSize`. `fitNowFontSize(natural, available, base)` nhận base làm tham số (hoặc tương đương), sàn `NOW_LABEL_MIN_SIZE = 9` giữ hằng.
5. Dòng buổi giữ chỗ (spacer) chỉ có ở 12h, như hiện tại. Nhãn now luôn 1 dòng, nên 12h = 2 dòng và 24h = 1 dòng, khớp các cột giờ.
6. `.context/design-spec.md` §4.5 (F4): thay "Cột 'Bây giờ' giữ 2 dòng chiều cao (dòng dưới trống hoặc tự xuống dòng)… Không dựa vào tự co chữ" bằng: nhãn now luôn 1 dòng, tự co 1 bước theo bề rộng đo (sàn 9 sp, decision #48); 12h cột now có dòng buổi giữ chỗ; nhãn giờ thường không co.

## Acceptance Criteria
- [x] Nhãn now luôn 1 dòng, tự co 1 bước (Text đo bề rộng tự nhiên, sàn 9 sp) cho cả nhãn có khoảng trắng; dòng buổi giữ chỗ chỉ có ở 12h
- [ ] 360 dp + 411 dp, vi/ru/id, 12h và 24h: top nhiệt độ của 6 cột bằng nhau (đo uiautomator) + ảnh. **Cần máy, session chính làm**
- [x] F3: safety net chỉ chạy sau khi đã đo xong (không co thừa 1 sp); F5: cỡ gốc lấy từ token `theme.type.label.fontSize`, không dùng số cứng
- [x] F4: design-spec §4.5 cập nhật (nhãn now 1 dòng, co 1 bước theo đo, sàn 9 sp). Lưu ý: `decisions.md` #48 là quyết định về helper 12h, không phải quy tắc co chữ; design-spec không trích #48

## Test (TDD: viết test FAIL trước khi sửa)
- vi "Bây giờ": natural 60 / available 50 → co còn 10 sp (trước đây giữ 13).
- Lần layout đầu xuống dòng khi chưa đo → `steps` vẫn là 0 (F3). Đo xong mà vẫn xuống dòng → giảm 1 sp.
- Base lấy từ theme: test fit với base của token.
- 12h: cột now có đúng 1 spacer. 24h: không có spacer. Giữ test cũ: ru/id fit, sàn 9 sp, 6 `hour-block`.
- Verify: `pnpm --dir apps/mobile typecheck`, `lint`, `test`.

## Repro Verification (máy thật, session chính)
- Máy Samsung A51 (Expo Go). `adb shell wm density 480` (≈360 dp) và 420 (≈411 dp), ngôn ngữ vi/ru/id, 12h + 24h. Chụp Home, đo top nhiệt độ 6 cột bằng uiautomator.
- **Xong phải trả máy về `adb shell wm density reset`** và báo user trước khi đổi.

## Notes
- KHÔNG commit (chỉ commit khi user duyệt). Làm trên cây chính.
- Bug fix không đổi requirement: không bump `spec_version`; sinh `spec/test-scope/current.json` (trigger bug-fix) sau khi PASS.

## Verification summary (builder)
- TDD, fail trước fix (`pnpm --dir apps/mobile test -- forecast`): 3 FAIL / 31 PASS trên 34 test của `forecast.test.tsx`
  - FAIL: "12h now label với khoảng trắng ("Bây giờ") fits in one step" (13 sp thay vì 10 sp)
  - FAIL: "safety net does not step before measurement" (12 sp thay vì 13 sp, F3)
  - FAIL: `fitNowFontSize` base parameter (trả 10 thay vì 16 khi base = 20, F5)
- Sau fix (`forecast`): 34 / 34 PASS
- Full mobile suite (`pnpm --dir apps/mobile test`, sau fix): 36 suites, 862 / 862 PASS
- `pnpm --dir apps/mobile typecheck`: PASS (exit 0)
- `pnpm --dir apps/mobile lint`: PASS (exit 0)
- Test mới/đổi: "24h: no period line and no spacer line", "12h: exactly one spacer line", `fitNowFontSize` (3 test), safety net trước đo (1 test). Giữ nguyên: ru/id fit, sàn 9 sp, 6 `hour-block`.
- Không chạy device verify (main session làm).

## Residual risk
- Chưa đo trên máy (360 dp và 411 dp, vi/ru/id, 12h/24h): top nhiệt độ 6 cột bằng nhau chưa chứng minh. Cần uiautomator + ảnh ở session chính.
- Test chạy trên Jest (không layout thật): fit dựa trên `textLayout` do Android đo, chỉ mô phỏng bằng `fireEvent`. Độ chính xác của bước co 1 lần trên Android thật là giả định (đã có ở device verify #4).
- `decisions.md` #48 không mô tả quy tắc co chữ (là helper 12h). Session chính đã thêm **Decision 51** cho quy tắc co 1 bước (thay phần cột now của #50).

## Device verify — HOÃN (user 2026-12-01: "bỏ qua cũng được, test sau")
- Tiêu chí đo trên máy (360/411 dp, vi/ru/id, 12h + 24h, đỉnh nhiệt 6 cột bằng nhau) chưa chạy → **residual risk**, user tự kiểm sau.
- Khi kiểm: soi thêm reviewer M2 (nhãn now không nhỏ hơn cỡ fit 1 sp).
- Reviewer round 1 NORMAL PASS: `.context/review-reports/bug-hourly-now-label-360dp-phase-1-task-01-round-1-review.md`.
