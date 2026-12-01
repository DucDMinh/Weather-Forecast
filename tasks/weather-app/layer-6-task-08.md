# Task 08: Parity test khoá đủ 9 ngôn ngữ complete

## Layer
6

## Lane
B

## Mapped from
- Checkpoint Layer 5 (user 2026-12-01): spec-validator L5 LOW — `parity.test.ts:29-31` chỉ assert en/vi/id/hi/zh complete.

## Type
build (initial) — follow-up

## Requirements
R-20, R-32 (9 ngôn ngữ)

## OQ Gate
none

## Description
`apps/mobile/src/i18n/parity.test.ts` chỉ khẳng định 5 ngôn ngữ (en, vi, id, hi, zh) là `complete`; pt, es, ru, ja complete nhưng không bị khoá → nếu ai đó vô tình đặt lại `complete: false` thì parity của ngôn ngữ đó bị bỏ qua mà test vẫn xanh. Khoá cả 9 ngôn ngữ trong `SUPPORTED_LANGS` phải complete. Tuỳ chọn (rẻ): bắt chuỗi rỗng trong bundle complete.

## Dependencies
- layer-5-task-03, layer-5-task-04, layer-5-task-05 (đủ 9 ngôn ngữ complete)

## Acceptance Criteria
- [ ] Test khẳng định mọi ngôn ngữ trong `SUPPORTED_LANGS` (9) đều `complete: true`; đặt 1 ngôn ngữ về `false` → test FAIL (kiểm thủ công 1 lần, ghi bằng chứng)
- [ ] Không làm yếu các kiểm tra parity hiện có (key, placeholder, dấu gạch dài R-30)
- [ ] (Tuỳ chọn) Không có chuỗi rỗng trong bundle complete

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/i18n/parity.test.ts`

## Notes
- Lane B sở hữu `parity.test.ts` và `languages.ts` (như Layer 5).
