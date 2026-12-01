#!/usr/bin/env bash
# sync-dev.sh — đồng bộ 2 chiều giữa `staging` (code + template Claude, chạy pipeline)
# và `dev` (CHỈ code + tài liệu dự án, cho đồng nghiệp dùng model khác).
#
#   bash .claude/scripts/sync-dev.sh import            # kéo code team từ origin/dev → merge vào staging
#   bash .claude/scripts/sync-dev.sh export [--no-push] # snapshot code của staging → commit lên dev (+ push)
#
# Cách hoạt động:
# - `dev` là chuỗi snapshot: mỗi export = 1 commit có tree = các path trong ALLOW lấy từ HEAD
#   staging, parent = tip dev hiện tại. Không checkout, không đụng working tree / worktree.
# - Sau mỗi export, staging ghi nhận commit export bằng `merge -s ours` (tree staging giữ nguyên)
#   → lần import sau, merge-base = export cuối → merge 3-way chỉ mang thay đổi của team.
# - Export từ chối chạy nếu origin/dev có commit team chưa import (tránh ghi đè code của họ).
set -euo pipefail

REMOTE=origin
SRC=staging
DEV=dev

# Allowlist — path mới không nằm đây sẽ KHÔNG lên dev (template mới không thể rò rỉ).
ALLOW=(
  apps crates/api
  Cargo.toml Cargo.lock rust-toolchain.toml rustfmt.toml deny.toml
  .github .dockerignore .gitignore README.md package.json
  SPECIFICATIONS.md spec docs tasks scripts
  .context/decisions.md .context/design-spec.md .context/progress.json
)
# File workflow của template nằm trong thư mục được allow → lọc bỏ khi export.
SKIP_RE=$'\t''(spec/changes/|spec/test-scope/|spec/(archive|updates)/README\.md$|tasks/README\.md$)'
# Chốt chặn cuối: tree dev không được chứa các path này.
FORBID_RE='^(\.claude/|\.agent/|CLAUDE\.md$|\.devops/|\.template-sync\.json$|\.worktrees/|spec/changes/|spec/test-scope/|\.context/(project-config\.md|session-policy\.json|runs/|review-reports/|compressed-summary\.md|error-memory\.md))'

die() { echo "✖ $*" >&2; exit 1; }
rev() { git rev-parse -q --verify "$1^{commit}" 2>/dev/null || true; }

cd "$(git rev-parse --show-toplevel)"

require_clean_src() {
  [ "$(git branch --show-current)" = "$SRC" ] || die "phải đứng ở nhánh $SRC"
  git diff --quiet && git diff --cached --quiet || die "working tree có thay đổi chưa commit"
  if git worktree list --porcelain | grep -qx "branch refs/heads/$DEV"; then
    die "nhánh $DEV đang được checkout ở 1 thư mục — chuyển thư mục đó sang nhánh khác trước (xem dev bằng: git worktree add --detach <path> $DEV)"
  fi
}

# Sinh lại docs/PROGRESS.md từ .context/progress.json; đổi → commit trên staging trước khi snapshot.
regen_progress() {
  node scripts/gen-progress.mjs >/dev/null || die "gen-progress lỗi"
  if [ -n "$(git status --porcelain -- docs/PROGRESS.md)" ]; then
    git add docs/PROGRESS.md
    # Chỉ khác xuống dòng (LF vs CRLF) → index không đổi → bỏ qua, tránh `git commit` lỗi "nothing to commit".
    if ! git diff --cached --quiet -- docs/PROGRESS.md; then
      git commit -q -m "chore(progress): sinh lại docs/PROGRESS.md từ .context/progress.json"
      echo "• đã cập nhật docs/PROGRESS.md"
    fi
  fi
}

fetch_dev() { git fetch -q "$REMOTE" "$DEV" 2>/dev/null || true; }

cmd_import() {
  require_clean_src
  fetch_dev
  local r; r=$(rev "refs/remotes/$REMOTE/$DEV")
  [ -n "$r" ] || { echo "• $REMOTE/$DEV chưa tồn tại — không có gì để import"; return 0; }
  if git merge-base --is-ancestor "$r" HEAD; then echo "• $SRC đã có đủ code của $REMOTE/$DEV"; return 0; fi
  local base leak
  base=$(git merge-base HEAD "$r" || true)
  if [ -n "$base" ]; then
    leak=$(git diff --name-only "$base" "$r" | grep -E "$FORBID_RE" || true)
    [ -z "$leak" ] || die "team đẩy file thuộc template lên $DEV, xử lý tay trước khi import:"$'\n'"$leak"
  fi
  git merge --no-ff -m "merge($DEV): đồng bộ code team từ $REMOTE/$DEV" "$r" \
    || die "merge có conflict — giải quyết, commit, rồi chạy lại export"
  echo "✔ đã import $REMOTE/$DEV (${r:0:7}) vào $SRC"
}

cmd_export() {
  local push=1; [ "${1:-}" = "--no-push" ] && push=0
  require_clean_src
  fetch_dev
  local r l parent
  r=$(rev "refs/remotes/$REMOTE/$DEV"); l=$(rev "refs/heads/$DEV")
  if [ -n "$r" ] && ! git merge-base --is-ancestor "$r" HEAD; then
    die "$REMOTE/$DEV có commit chưa import vào $SRC — chạy: bash .claude/scripts/sync-dev.sh import"
  fi
  if [ -n "$r" ] && { [ -z "$l" ] || git merge-base --is-ancestor "$l" "$r"; }; then parent=$r; else parent=$l; fi
  regen_progress

  local idx tree
  idx=$(mktemp); rm -f "$idx"
  git ls-tree -r --full-tree HEAD -- "${ALLOW[@]}" | { grep -vE "$SKIP_RE" || true; } \
    | GIT_INDEX_FILE="$idx" git update-index --add --index-info
  tree=$(GIT_INDEX_FILE="$idx" git write-tree); rm -f "$idx"

  local leak; leak=$(git ls-tree -r --name-only "$tree" | grep -E "$FORBID_RE" || true)
  [ -z "$leak" ] || die "tree export chứa file template:"$'\n'"$leak"

  if [ -n "$parent" ] && [ "$tree" = "$(git rev-parse "$parent^{tree}")" ]; then
    echo "• code không đổi so với $DEV — không tạo commit"
  else
    local src last msg commit
    src=$(git rev-parse HEAD)
    last=$( [ -n "$parent" ] && git log -1 --format=%B "$parent" | sed -n 's/^Staging-Source: //p' || true)
    msg=$(mktemp)
    {
      echo "sync: code từ $SRC @${src:0:7}"
      echo
      if [ -n "$last" ]; then git log --no-merges --format='- %s' "$last..$src" | head -50
      else echo "- snapshot đầu tiên (code + tài liệu dự án, không gồm template Claude)"; fi
      echo
      echo "Staging-Source: $src"
    } > "$msg"
    commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -F "$msg"); rm -f "$msg"
    git update-ref "refs/heads/$DEV" "$commit"
    echo "✔ $DEV → ${commit:0:7} ($(git ls-tree -r --name-only "$tree" | wc -l | tr -d ' ') file)"
  fi
  # Ghi nhận tip dev vào staging (tree giữ nguyên) để lần import sau merge 3-way đúng base.
  local tip; tip=$(rev "refs/heads/$DEV")
  if [ -n "$tip" ] && ! git merge-base --is-ancestor "$tip" HEAD; then
    git merge -q -s ours --allow-unrelated-histories --no-edit \
      -m "chore(sync): ghi nhận export $DEV @${tip:0:7}" "$tip"
  fi
  if [ "$push" = 1 ]; then git push "$REMOTE" "refs/heads/$DEV:refs/heads/$DEV"; else echo "• --no-push: chưa push $DEV"; fi
}

case "${1:-}" in
  import) cmd_import ;;
  export) shift; cmd_export "${1:-}" ;;
  *) echo "usage: $0 import | export [--no-push]"; exit 2 ;;
esac
