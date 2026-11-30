# Task 03: Cấu hình release: AAB ký upload key, Adjust production, gỡ test device

## Layer
14

## Lane
B

## Mapped from
- L15-T02 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-72

## OQ Gate
**OQ#1** (package), **OQ#2** (nơi deploy backend), **OQ#3** (OWM live), **OQ#6** (Privacy/Terms URL), OQ#5 (giá)

## Description
Build AAB ký upload key (keystore ngoài repo), đúng package ID, `EXPO_PUBLIC_ADJUST_ENVIRONMENT=production`, không còn `EXPO_PUBLIC_MAX_TEST_DEVICE_IDS`; checklist playbook §11.11.

## Dependencies
- layer-13 (đủ tính năng)

## Acceptance Criteria
- [ ] AAB build pass, bundle đúng ID
- [ ] Kiểm build không chứa test device; Adjust production
- [ ] Checklist §11.11 tick đủ trong RELEASE_CHECKLIST

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test` (phần pnpm của test_command)
- `cargo build -p weather-api --release` (build)

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/app.config.ts`
- `apps/mobile/eas.json`

## Notes
- Deploy backend staging→prod theo `.agent/devops.md` (bước 6, cần user duyệt).
- **Residual từ layer-1-task-04 (DevOps):** thêm `.gitattributes` (`*.sh text eol=lf`); pin version + checksum file `cities15000.zip` trong `fetch-geonames.sh`/Dockerfile để image reproducible.
- Replan: trong Layer 14 chỉ layer-14-task-01 sửa `docs/RELEASE_CHECKLIST.md`; AC "Checklist §11.11 tick đủ" do lane B tick ở **bước tích hợp** sau khi merge layer-14-task-01.
