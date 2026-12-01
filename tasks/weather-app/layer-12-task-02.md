# Task 02: Logic chọn thiết bị gửi (thuần): tóm tắt theo timezone, chống trùng mưa/alert

## Layer
12

## Lane
A

## Mapped from
- L13-T02 cũ
- Nguồn: replan 2026-11-30 (Decision 35, `docs/diagrams/layer-plan.md`).

## Type
build (initial)

## Requirements
R-09

## OQ Gate
**OQ#7** (điều kiện mưa 1–2h + nội dung tóm tắt)

## Description
Hàm thuần: thiết bị nào cần tóm tắt (giờ tóm tắt theo tz, 1 lần/ngày), cảnh báo mưa (điều kiện theo OQ#7, tối đa 1 lần/3h), alert (mỗi alert id 1 lần/thiết bị); gom theo toạ độ làm tròn.

## Dependencies
- layer-6-task-01 (stub)

## Acceptance Criteria
- [ ] Unit test chọn thiết bị: giờ tóm tắt theo timezone, chống trùng mưa/alert (R-09 AC)
- [ ] Ngưỡng mưa đúng quyết định OQ#7

## Verify
- `cargo check -p weather-api --all-targets` (api_typecheck)
- `cargo fmt --all --check && cargo clippy -p weather-api --all-targets -- -D warnings` (api_lint)
- `cargo test -p weather-api` (phần cargo của test_command)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `crates/api/src/notify/select.rs`
- `crates/api/Cargo.toml` + `Cargo.lock`: thêm `jiff` (bundled tzdb) để tra timezone IANA. Ngoại lệ đã duyệt cho luật đóng băng Cargo.toml (decision #55)

## Notes
- Replan: gate **cứng** OQ#7 giữ nguyên (ngưỡng mưa). Nếu OQ#7 chưa chốt → đóng Layer 12 một phần, task này dời sang layer sau.
