# project-config.md — Cấu hình dự án (canonical)

> **File này do brainstorm quản lý** (`.agent/brainstorm.md` / lệnh `/brainstorm`) — không điền tay,
> không có lệnh setup riêng. Mọi workflow/subagent **đọc giá trị ở đây**, KHÔNG hardcode trong generic docs.
> Nếu field còn placeholder (`<...>`) hoặc `null` → coi như chưa cấu hình, phải **hỏi user**, không bịa.
>
> 💡 Chạy `/brainstorm` để điền/cập nhật. `/brainstorm <nhóm>` chỉ sửa 1 nhóm (vd `git`, `models`).

## Config

```yaml
project: weather-app            # tên app chưa chốt (Open Question #1)
output_language: vi            # vi | en — ngôn ngữ cho docs/summary

# ── Git ──
target_branch: staging         # default staging-direct: current branch phải là branch này khi commit/push PASS; chưa điền = hỏi user
forbidden_branch: main         # cấm push trực tiếp (hook .claude/hooks/guard.mjs chặn main + branch này)
branch_pattern: "staging"       # default staging-direct; feature/<slug>|bug/<slug> chỉ khi user yêu cầu feature branch
auto_push_after_pass: false    # ⚠️ KHÔNG phải "tự commit": commit sau PASS luôn BẮT BUỘC. Flag này chỉ = AUTO-PUSH: true = tự `git push origin <target_branch>` sau PASS; false = chỉ commit local, chờ user yêu cầu rõ.

# ── Package / source ──
package_manager: pnpm          # apps/mobile (Expo; .npmrc node-linker=hoisted). Backend = cargo. none/chưa điền = không hardcode lệnh
source_roots: [apps/mobile, crates/api]  # ví dụ: [src] hoặc [apps, packages]; [] nếu chưa có app code

# ── Verify commands (null/placeholder = skip, no app configured) ──
web_typecheck_command: "pnpm --dir apps/mobile typecheck"   # mobile = slot web
web_lint_command: "pnpm --dir apps/mobile lint"
api_typecheck_command: "cargo check -p weather-api --all-targets"
api_lint_command: "cargo fmt --all --check && cargo clippy -p weather-api --all-targets -- -D warnings"
test_command: "cargo test -p weather-api && pnpm --dir apps/mobile test"
install_command: "pnpm --dir apps/mobile install --frozen-lockfile"
lint_command: null          # generic alias if web/api split does not apply
typecheck_command: null     # generic alias if web/api split does not apply
build_command: "cargo build -p weather-api --release"   # APK/AAB build ở bước DevOps (expo prebuild + gradle)
migration_command: "sqlx migrate run --source crates/api/migrations"     # only used when db_tool != none and migration_required: true

# ── Database ──
db_tool: other                 # sqlx + Postgres (crates/api/migrations)  # none | prisma | drizzle | other
migration_required: true       # true nếu cần migration versioned (chỉ khi db_tool != none)
staging_db: STAGING_DATABASE_URL   # TÊN ENV VAR, không phải connection string/secret
prod_db: PROD_DATABASE_URL       # TÊN ENV VAR; phải khác staging_db
destructive_migration_policy: HIGH_RISK_MIGRATION

# ── Deploy / CI-CD (từ brainstorm; secret nằm ở .env.local) ──
deploy_platform: skip          # chưa quyết (Open Question #2); backend portable bằng Dockerfile
ci_cd: github-actions

# ── Monitoring ──
monitor_enabled: false         # true | false
otel_service_name: weather-api
otel_env: staging

# ── Worktree hooks (optional — dùng cho parallel loop) ──
# Chạy bởi opencode-tools dispatch. Mục đích: mỗi worktree có DB/ENV RIÊNG để
# test song song không nối chung 1 DB (và không đè .env.local của nhau).
# Có sẵn env: $WORKTREE_PATH (đường dẫn tuyệt đối của worktree), $TASK_ID
# (vd layer-1/task-02), $WORKTREE_SLUG (vd layer-1__task-02). cwd = worktree.
# Rỗng = bỏ qua hook.
worktree_setup_cmd: ""         # chạy SAU khi tạo worktree (tạo DB riêng + ghi .env.local riêng)
worktree_teardown_cmd: ""      # chạy TRƯỚC khi xoá worktree (drop DB tạm, dọn file runtime)
```

### DB / migration

- **`db_tool: none`** → project không dùng DB/ORM: **bỏ qua toàn bộ migration safety rules**.
- `db_tool != none` **và** `migration_required: true` → áp dụng migration gate:
  migration phải versioned + committed, không sửa migration đã apply.
- Không hardcode Prisma/Drizzle: dùng đúng `db_tool` đã khai.
- Trước commit phải inspect migration artifact theo `db_tool`/`migration_command`. Nếu có `DROP TABLE/COLUMN`,
  đổi type, `SET NOT NULL`, `UNIQUE/FK` trên data cũ, enum phá hoại, bulk transform/backfill
  → gắn `HIGH_RISK_MIGRATION`, không promote production, báo destructive op/table/column ảnh hưởng,
  tương thích data, backfill, rollback, kết quả verify staging.
- Cấm `db push`, `migrate reset`, seed/reset, clone data giữa staging/prod.
- `staging_db` phải khác `prod_db`; data độc lập; không sync data staging→prod.

## Check commands (chạy trước khi báo xong)

### Worktree hooks (parallel loop)

`opencode-tools dispatch setup` và `cleanup` gọi 2 hook optional ở trên. Không khai = bỏ qua.
Hook chạy bằng `sh -c` với `cwd = worktree`, env `WORKTREE_PATH`, `TASK_ID`, `WORKTREE_SLUG`.
Hook fail → **cảnh báo rõ nhưng KHÔNG chặn** luồng build/merge (và KHÔNG xoá nhầm worktree).

```yaml
# Postgres: mỗi worktree 1 schema riêng
worktree_setup_cmd: |
  SCHEMA="wt_$(echo "$WORKTREE_SLUG" | tr '[/-]' '___')"
  createdb "$SCHEMA" 2>/dev/null || true
  echo "DATABASE_URL=postgres://localhost:5432/$SCHEMA" > .env.local

worktree_teardown_cmd: |
  SCHEMA="wt_$(echo "$WORKTREE_SLUG" | tr '[/-]' '___')"
  dropdb --if-exists "$SCHEMA"
```

```yaml
# SQLite: mỗi worktree 1 file DB riêng
worktree_setup_cmd: 'echo "DATABASE_URL=file:./.tmp-$WORKTREE_SLUG.db" > .env.local'
worktree_teardown_cmd: 'rm -f ".tmp-$WORKTREE_SLUG.db"'
```

> Mọi người (builder/reviewer) PHẢI dùng đúng lệnh đã cấu hình ở đây, filter theo package bị đụng nếu monorepo.
> Nếu command là `null`/placeholder hoặc repo chưa có app code (`source_roots: []`) → ghi `skip, no app configured`.
> KHÔNG tự suy ra `npm test`, `pnpm lint`, Prisma, package name, hay path `apps/` khi chưa cấu hình.

```yaml
check_commands:
  install: "pnpm --dir apps/mobile install --frozen-lockfile"  # alias of install_command
  web_typecheck: "pnpm --dir apps/mobile typecheck"  # hoặc = web_typecheck_command
  web_lint: "pnpm --dir apps/mobile lint"  # hoặc = web_lint_command
  api_typecheck: "cargo check -p weather-api --all-targets"  # hoặc = api_typecheck_command
  api_lint: "cargo fmt --all --check && cargo clippy -p weather-api --all-targets -- -D warnings"  # hoặc = api_lint_command
  test: "cargo test -p weather-api && pnpm --dir apps/mobile test"  # hoặc = test_command
  build: "cargo build -p weather-api --release"  # hoặc = build_command
  migration: "sqlx migrate run --source crates/api/migrations"  # hoặc = migration_command khi migration_required=true
  docs_inventory: null
```

## Models per role

> Model KHÔNG đọc từ `.env.local`. Khai ở đây rồi **copy sang field `model:`** trong frontmatter của từng file
> `.claude/agents/*.md`, rồi mở session Claude Code mới (agent nạp lúc khởi động).
> Giá trị hợp lệ: `sonnet` | `opus` | `haiku` | `fable` | `inherit` | model ID đầy đủ (vd `claude-opus-5-5`).
> Quy tắc: **builder ≠ reviewer** (khác tier model, vd builder `sonnet` / reviewer `opus`) để lộ blind spot khác nhau.

```yaml
models:
  builder:        haiku         # sonnet | opus | haiku | fable | inherit
  builder_strong: sonnet        # chỉ dùng khi user yêu cầu rõ (§7 gate)
  reviewer:       opus        # nên khác tier với builder
  spec_validator: sonnet
  change_request: inherit        # ⭐ agent hậu-build (classify/spec/task) — cửa vào /change
```

## UI rules (nếu project có UI)

```yaml
ui:
  responsive_breakpoints: [375, 768, 1280]
  max_file_lines: 300
  max_function_lines: 50
```

## Secrets

```yaml
secrets:
  source: env                    # chỉ đọc từ env; KHÔNG hardcode/commit
  required: [DATABASE_URL, OWM_API_KEY, BILLING_REF_SECRET, GOOGLE_PLAY_PACKAGE, GOOGLE_PLAY_SERVICE_ACCOUNT_JSON, FCM_PROJECT_ID, FCM_SERVICE_ACCOUNT_JSON]   # backend; app: APPLOVIN_SDK_KEY + EXPO_PUBLIC_* (xem design doc)
```
