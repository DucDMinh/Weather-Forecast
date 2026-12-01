# Task 03: Header Home 12h không ngắt dòng giữa từ (CR-003)

## Type
bug

## Classification / Risk
- Work item type: BUG
- Bug severity: medium
- Feature change type: n/a
- Scope: SINGLE_SURFACE
- Root cause category: UI_LOGIC
- Review level expected: NORMAL
- Blast radius: `apps/mobile/src/features/home/HomeHeader.tsx` (dòng ngày/giờ/cập nhật), có thể locale `home:headerDateLine`
- Doc impact: NO_DOC_IMPACT
- Decision impact: NO

## Phase
3

## Description
Dòng phụ header Home "{weekday}, {date} · {time} · Cập nhật lúc {HH:MM}" ở 12h dài hơn 1 dòng → xuống dòng; ja ngắt giữa từ "更新" ("2:22 PMに更 / 新"). Yêu cầu: nếu phải xuống dòng thì chỉ xuống ở ranh giới cụm (" · "), không ngắt giữa từ/cụm (vi "Cập nhật lúc …", ja "…に更新").

## Root cause
`HomeHeader.tsx:79-92` `useHeaderDateLine` ghép cả dòng thành 1 chuỗi, render 1 `<Text>` caption không kiểm soát điểm ngắt (`HomeHeader.tsx:60-61`); Android ngắt theo ký tự cho CJK và theo khoảng trắng cho vi → ngắt giữa cụm khi chuỗi dài (12h dài hơn 24h).

## Dependencies
- task-01 (chuỗi giờ 12h theo ngôn ngữ thay đổi độ dài)

## Acceptance Criteria
- [x] Dòng phụ render theo cụm (`View` `flexDirection:'row', flexWrap:'wrap'`, 3 `Text` `numberOfLines={1}` = ngày · giờ · cập nhật, dấu " · " gắn với cụm) — evidence: `apps/mobile/src/features/home/HomeHeader.tsx` `DateLineClusters`
- [x] a11y: header vẫn đọc nguyên câu như trước — evidence: test `keeps the full sentence in the accessibility label` (blocksA.test.tsx) PASS
- [x] Test render: 12h vi/ja → cụm "Cập nhật lúc 3:02 CH" / "午後3:02に更新" nguyên vẹn trong 1 Text — evidence: blocksA.test.tsx `12h date line keeps each cluster whole (CR-003)`; fail trước fix (Unable to find), PASS sau fix
- [x] typecheck + lint + test mobile PASS — `pnpm --dir apps/mobile typecheck` exit 0, `lint` exit 0, `test` 751/751 (32 suites)
- [x] Trên thiết bị (Samsung A51, Expo Go) header 12h chỉ xuống dòng giữa các cụm — evidence: `.context/review-reports/device-2026-12-01-backlog/05-vi-12h-top-dark.png`, `06-ja-12h-top-dark.png`, `07-hi-12h-top-dark.png` (device verify #1, 2026-12-01)

## Repro Verification
- Original repro: header Home 12h (vi, ja) trên Samsung A51, Expo Go — status: **PASS** (device verify #1 2026-12-01, ảnh 05/06/07; reviewer round 1 PASS)
- Unit/render evidence: PASS (cụm không bị tách trong jsdom; không chứng minh được line-wrap trên Android thật)
- Residual risk: line-break thực tế trên Android chưa kiểm; một cụm đơn dài hơn cả header sẽ bị ellipsis thay vì xuống dòng

## Notes
- KHÔNG commit. Làm trên cây chính.
