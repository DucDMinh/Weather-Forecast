# Task 01: Card trăng giữ ô khi không có trăng mọc/lặn trong ngày (CR-001)

## Type
feature (MODIFY)

## Classification / Risk
- Work item type: FEATURE
- Bug severity: n/a
- Feature change type: MODIFY
- Scope: SINGLE_SURFACE
- Root cause category: n/a
- Review level expected: NORMAL
- Blast radius: `apps/mobile/src/features/home/SunMoonCard.tsx`, locale `home.json` (hoặc namespace đang chứa chuỗi card trăng) × 9, test `astro.test.tsx`
- Doc impact: SPECIFICATIONS R-21 + `.context/design-spec.md` §4.18 + `docs/API_SPEC.md` §3.5 (ghi chú App) + `docs/DEMO.md` (ghi chú nghiệm thu L5) — spec-validator PASS (`.context/review-reports/feature-moon-no-rise-display-spec-validation.md`)
- Decision impact: YES — append `.context/decisions.md`: vắng moonrise/moonset → giữ ô + chữ trạng thái (user chốt 2026-12-01)

## Phase
3

## Description
MODIFY khối "Mặt trời & Mặt trăng": khi API vắng `moonrise` (hoặc `moonset`) thì KHÔNG ẩn ô nữa — giữ ô, hiện chữ "Không mọc hôm nay" / "Không lặn hôm nay" (user chốt dạng chữ, 2026-12-01). Card trăng luôn đủ 3 phần "Trăng mọc · pha trăng · Trăng lặn", không nhảy layout. Mặt trời: đã có xử lý vùng cực riêng (design-spec §4.18 dòng "Thiếu sunrise/sunset") → KHÔNG đổi.

## Root cause / Hiện trạng
`apps/mobile/src/features/home/SunMoonCard.tsx:162` ẩn ô khi field vắng. Backend bỏ field khi OWM trả 0 (`crates/api/src/weather/normalize.rs:32`, `docs/API_SPEC.md` §3.5) — đúng contract, KHÔNG đổi.

## Dependencies
- bug-12h-time-format/task-01 (SunMoonCard dùng helper giờ 12h mới)

## Acceptance Criteria
- [x] Vắng `moonrise` → ô "Trăng mọc" vẫn hiện, nội dung "Không mọc hôm nay"; vắng `moonset` → "Không lặn hôm nay"
- [x] 2 key i18n mới đủ 9 locale (en es hi id ja pt ru vi zh), test parity pass; nhãn a11y ô đọc đúng trạng thái
- [x] Bố cục 3 phần giữ nguyên giữa ngày có/không có sự kiện (ô trạng thái wrap trong 96dp, card trăng không đổi chiều cao: phần pha 56 + nhãn cao hơn ô trạng thái 2 dòng)
- [x] Test render: thiếu `moonrise`, thiếu `moonset`, thiếu cả hai (còn pha) — card đúng
- [x] typecheck + lint + test mobile PASS

## Verification summary
- Test-first: 4 test mới/đổi (fixture night, thiếu moonrise, thiếu moonset, thiếu cả hai) FAIL trước khi sửa (4 failed / 37), PASS sau sửa.
- `pnpm --dir apps/mobile typecheck` → không lỗi (tsc --noEmit).
- `pnpm --dir apps/mobile lint` → không lỗi (eslint .).
- `pnpm --dir apps/mobile test` → 32 suites, 758 tests PASS (gồm `src/i18n/parity.test.ts`).
- Sun card (Mặt trời, vùng cực) không đổi.

## Repro Verification
- Original repro: Home, Hà Nội 2026-12-01 (pha 0,75, OWM `moonrise` vắng) — `spec/changes/2026-12-01-moon-no-rise-display.md`.
- Expected: ô "Trăng mọc" hiện "Không mọc hôm nay"; card đủ 3 phần.
- Actual before fix: ô "Trăng mọc" bị ẩn, card chỉ còn "Trăng lặn" + pha.
- Actual after fix (unit/render test): ô "Trăng mọc" giữ, nội dung "Không mọc hôm nay", a11y "Trăng mọc, Không mọc hôm nay".
- Status: **PASS** — device verify #1 2026-12-01 (Samsung A51, Expo Go, OWM thật, ngày không có trăng mọc): `.context/review-reports/device-2026-12-01-backlog/04-vi-24h-moon-dark.png` + uiautomator a11y "Trăng mọc, Không mọc hôm nay"; reviewer round 1 NORMAL PASS.

## Notes
- KHÔNG commit. Làm trên cây chính.
- Spec: SPECIFICATIONS.md R-21 (dòng Mặt trời/mặt trăng), design-spec §4.18.
