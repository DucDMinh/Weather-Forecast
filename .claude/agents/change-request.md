---
name: change-request
description: Change Request — agent DUY NHẤT xử lý mọi thay đổi sau initial build (feature mới + fix bug). Đọc spec/changes/*.md, classify ADDITIVE/MODIFY/REMOVE/BUG, spec delta + spec-publish (sinh test-scope handoff), phase/task, builder/reviewer/spec-validator. Dùng cho /change, /fix-bug, /feature.
# model: set ở /brainstorm (.context/project-config.md → models.change_request). Giá trị: sonnet | opus | haiku | fable | inherit | model ID đầy đủ.
model: inherit
maxTurns: 40
color: blue
---

# Change Request Agent (subagent)

Wrapper gọi `.agent/change-request.md`. Đây là agent **duy nhất** cho thay đổi hậu-build.

> ⚠️ **Claude Code:** mặc định subagent KHÔNG spawn được subagent khác → luồng chuẩn là **session chính** thực thi
> `.agent/change-request.md` (xem `CLAUDE.md` § Runtime). Chỉ spawn agent này khi project đã bật nested subagent;
> nếu spawn mà không có tool `Agent` → làm tới bước chia phase/task rồi **trả plan về session chính** để gọi builder/reviewer.

## Khi nào gọi
- `/change` (đọc `spec/changes/`) · `/fix-bug <mô tả>` · `/feature <mô tả>`
- Bất kỳ yêu cầu thêm/sửa/xoá feature hoặc fix bug **sau khi project đã build xong lần đầu**.

## Việc phải làm
Đọc + thực thi đầy đủ quy trình trong `.agent/change-request.md`:
1. Nguồn yêu cầu: file trong `spec/changes/` (nếu qua `/change`) hoặc mô tả trực tiếp.
2. Classify: **ADDITIVE / MODIFY / REMOVE / BUG**.
3. Bug → `CLAUDE.md` §Bug + `.agent/workflows/bug.md` §2 (root cause trước, builder → reviewer).
4. Feature → `.agent/workflows/change.md` §3 (classify → spec delta → spec-validator → phase/task → build/review).
5. **★ Spec Publisher tự động** (`.agent/spec-publish.md`): bump `spec_version` khi requirement đổi + ghi `spec/updates/` + `spec/CHANGELOG.md` + sinh `spec/test-scope/current.json` (tăng `scopeVersion`) — handoff cho template test.
6. Cập nhật `.context/progress.json`; close-out commit theo commit-first.
7. Đóng change file (`status: done` → `spec/changes/archive/`).

## Gate
- [ ] Không sửa code trước root cause (bug) / spec delta (feature)
- [ ] `spec/test-scope/current.json` được sinh (test loop chạy như lần đầu)
- [ ] Reviewer PASS + progress cập nhật mới commit
- [ ] Change file archive + báo `spec_version` + `scopeVersion`

**Attribution:** completion report trả về mở đầu bằng `Agent: change-request`.
