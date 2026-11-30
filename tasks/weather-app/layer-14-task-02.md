# Task 02: Store listing 9 ngôn ngữ

## Layer
14

## Lane
A

## Mapped from
- L15-T03 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-72

## OQ Gate
**OQ#1** (package), **OQ#2** (nơi deploy backend), **OQ#3** (OWM live), **OQ#6** (Privacy/Terms URL), OQ#5 (giá)

## Description
Nội dung store listing (tên, mô tả ngắn/dài) 9 ngôn ngữ, không dùng "unlimited"/"no ads".

## Dependencies
- layer-5-task-03/04/05 (bản dịch)

## Acceptance Criteria
- [ ] Đủ 9 file, không chuỗi cấm
- [ ] Người bản ngữ/user duyệt

## Verify
- skip, docs-only (không có code để verify); reviewer đối chiếu nội dung với spec/design-spec

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `docs/store-listing/en.md`
- `docs/store-listing/vi.md`
- `docs/store-listing/id.md`
- `docs/store-listing/hi.md`
- `docs/store-listing/zh.md`
- `docs/store-listing/ru.md`
- `docs/store-listing/ja.md`
- `docs/store-listing/pt.md`
- `docs/store-listing/es.md`

## Notes
- (none)
