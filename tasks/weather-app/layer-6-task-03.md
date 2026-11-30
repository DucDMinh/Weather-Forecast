# Task 03: Interstitial policy + ads-user tap-gate policy (logic thuần)

## Layer
6

## Lane
B

## Mapped from
- L5-T05 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-42, R-43

## OQ Gate
none (logic thuần, không import SDK)

## Description
Hàm thuần quyết định đồng bộ có hiện interstitial hay không: trigger (chuyển màn, đổi vị trí, đóng paywall không mua, quay lại từ nền ≥ 10 s khi paywall không mở được), gap 90 s, không cap ngày; loại trừ onboarding/consent/paywall/trước khi bước paywall khởi động xong/quay lại từ external-activity. Ads user (≥ 3 lần đóng paywall không mua) → mọi nút là trigger, gap 30 s; nút `noInterstitial` không trigger.

## Dependencies
- layer-5 (route names ổn định)

## Acceptance Criteria
- [ ] Jest: gap 90 s (89 s → không, 90 s → có); ads user gap 30 s
- [ ] Jest: mọi route/trạng thái loại trừ → không hiện
- [ ] Jest: `noInterstitial` (mua/restore/Gỡ quảng cáo, xin quyền vị trí, ad privacy, bật thông báo, Đánh giá, Chia sẻ) → không trigger
- [ ] Jest: mở/đóng menu ngăn kéo không phải trigger (R-25 AC Phase 3)

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test` (phần pnpm của test_command)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/ads/interstitialPolicy.ts`
- `apps/mobile/src/ads/interstitialPolicy.test.ts`

## Notes
- Làm trước OQ#1 vì không phụ thuộc SDK/package.
- Replan: route `paywall` phải nằm trong danh sách route loại trừ (layer-9-task-02 dựa vào để đáp AC "không interstitial khi paywall mở"). Cờ `sheetOpen` nhận qua tham số (store do layer-9-task-04 tạo).
