#!/usr/bin/env node
/**
 * guard.mjs — PreToolUse gate cho Claude Code (thay `permission` trong opencode.jsonc cũ).
 *
 * Vì sao dùng hook thay vì chỉ `permissions` trong settings.json:
 *   Claude Code đánh giá deny → ask → allow, deny LUÔN thắng. Mô hình cũ của opencode là
 *   "last match wins" (deny `git push` rồi allow `git push origin *`) — không dịch 1:1 được.
 *   Hook parse lệnh thật nên chặn chính xác mà không khoá luôn push hợp lệ.
 *
 * Gọi từ:
 *   - `.claude/settings.json` (global, mọi agent) → role lấy từ `agent_type` trong input hook.
 *   - frontmatter `hooks:` của agent → `--role <tên>` (chắc chắn đúng role kể cả khi thiếu agent_type).
 *
 * Luật:
 *   1. Mọi role (kể cả session chính): chặn push trần / push main|forbidden_branch / force / --all /
 *      --mirror / xoá branch remote / refspec phá hoại; `git reset --hard`; `git checkout --`;
 *      shortcut DB phá hoại (prisma db push, migrate reset, db:seed…).
 *   2. builder: + chặn `git worktree`, `git push`, `git merge` (dispatcher lo).
 *   3. builder-strong: + chặn `git commit`, `git push`.
 *   4. reviewer / spec-validator: Edit/Write chỉ dưới `.context/review-reports/`;
 *      Bash chỉ lệnh khớp allowlist `.claude/guard/<role>.allow` và KHÔNG chứa shell metachar.
 *   5. Tool Agent/Task với subagent_type `builder-strong` → hỏi user (`ask`) — opt-in gate.
 *
 * Chặn = exit 2 + lý do ra stderr (Claude nhận lý do). Lỗi nội bộ → exit 0 (không phá session).
 */

import fs from 'node:fs';
import path from 'node:path';

const READONLY_ROLES = new Set(['reviewer', 'spec-validator']);
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const SHELL_META = /[;&|`$(){}<>\n\r]/;

const DB_DESTRUCTIVE = [
  'prisma db push',
  'drizzle-kit push',
  'prisma migrate reset',
  'prisma db seed',
  'supabase db reset',
  'db:push',
  'db:reset',
  'db:seed',
];

function readStdin() {
  try {
    const raw = fs.readFileSync(0, 'utf8');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function argRole(argv) {
  const i = argv.indexOf('--role');
  return i >= 0 ? argv[i + 1] : undefined;
}

function projectDir(input) {
  return process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
}

/** Đọc `forbidden_branch:` trong project-config (ngoài `main` luôn bị cấm). */
function forbiddenBranches(root) {
  const out = new Set(['main']);
  try {
    const text = fs.readFileSync(path.join(root, '.context', 'project-config.md'), 'utf8');
    const m = text.match(/^\s*forbidden_branch:\s*["']?([A-Za-z0-9._/-]+)["']?/m);
    if (m && !m[1].startsWith('<')) out.add(m[1]);
  } catch {
    // không có config → chỉ cấm main
  }
  return out;
}

/** Tách lệnh ghép thành từng đoạn để soát riêng (`a && b`, `a; b`, `a | b`). */
function segments(command) {
  return command
    .split(/&&|\|\||;|\||\n/)
    .map((s) => s.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}

/** Lý do chặn `git push`, hoặc null nếu hợp lệ. */
function pushViolation(segment, forbidden) {
  const m = segment.match(/\bgit(?:\s+-C\s+\S+)?\s+push\b(.*)$/);
  if (!m) return null;
  const tokens = m[1].trim().split(' ').filter(Boolean);
  const positional = [];
  for (const t of tokens) {
    if (/^(--force|--force-with-lease|--force-if-includes)(=.*)?$/.test(t) || t === '-f' || /^-[a-zA-Z]*f[a-zA-Z]*$/.test(t)) {
      return 'force push bị cấm';
    }
    if (t === '--all' || t === '--mirror') return `push ${t} bị cấm (có thể đẩy cả main)`;
    if (t === '--delete' || t === '-d') return 'xoá branch remote bị cấm';
    if (!t.startsWith('-')) positional.push(t.replace(/^["']|["']$/g, ''));
  }
  if (positional.length < 2) {
    return 'push trần bị cấm — dùng `git push origin <target_branch>`';
  }
  for (const ref of positional.slice(1)) {
    if (ref.startsWith('+')) return `refspec force \`${ref}\` bị cấm`;
    if (ref.startsWith(':')) return `xoá branch remote \`${ref}\` bị cấm`;
    const dst = ref.includes(':') ? ref.split(':').pop() : ref;
    const branch = dst.replace(/^refs\/heads\//, '');
    if (forbidden.has(branch)) return `push vào \`${branch}\` bị cấm (forbidden_branch)`;
    if (ref.includes('refs/heads/') && ref.includes(':')) return `refspec \`${ref}\` bị cấm`;
  }
  return null;
}

function universalViolation(command, root) {
  const forbidden = forbiddenBranches(root);
  const lc = command.toLowerCase();
  for (const p of DB_DESTRUCTIVE) {
    if (lc.includes(p)) return `\`${p}\` bị cấm — dùng migration versioned theo project-config`;
  }
  for (const seg of segments(command)) {
    const push = pushViolation(seg, forbidden);
    if (push) return push;
    if (/\bgit(?:\s+-C\s+\S+)?\s+reset\b.*--hard\b/.test(seg)) return '`git reset --hard` bị cấm';
    if (/\bgit(?:\s+-C\s+\S+)?\s+checkout\s+--(\s|$)/.test(seg)) return '`git checkout --` bị cấm';
  }
  return null;
}

const ROLE_GIT_DENY = {
  builder: [/\bgit\s+worktree\b/, /\bgit\s+push\b/, /\bgit\s+merge\b/],
  'builder-strong': [/\bgit\s+commit\b/, /\bgit\s+push\b/],
};

function globToRegex(glob) {
  const escaped = glob.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`);
}

function readAllowlist(root, role) {
  try {
    return fs
      .readFileSync(path.join(root, '.claude', 'guard', `${role}.allow`), 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
  } catch {
    return [];
  }
}

function readonlyBashViolation(command, root, role) {
  const cmd = command.trim().replace(/\s+/g, ' ');
  if (SHELL_META.test(cmd)) {
    return `${role} chỉ được chạy verify command đơn (không chaining/pipe/redirect/subshell)`;
  }
  const allowed = readAllowlist(root, role).some((p) => globToRegex(p).test(cmd));
  return allowed ? null : `${role} chỉ được chạy lệnh trong .claude/guard/${role}.allow — dùng Read/Grep/Glob để đọc code`;
}

function readonlyEditViolation(toolInput, root, role) {
  const target = toolInput.file_path || toolInput.notebook_path || '';
  const rel = path.relative(root, path.resolve(root, target)).replace(/\\/g, '/');
  if (rel.startsWith('.context/review-reports/') && !rel.includes('..')) return null;
  return `${role} KHÔNG được sửa source — chỉ ghi report dưới .context/review-reports/ (thử ghi: ${rel})`;
}

function block(reason) {
  process.stderr.write(`[guard] ${reason}\n`);
  process.exit(2);
}

function askUser(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
}

function main() {
  const input = readStdin();
  const tool = input.tool_name || '';
  const toolInput = input.tool_input || {};
  const role = argRole(process.argv) || input.agent_type || 'main';
  const root = projectDir(input);

  if (tool === 'Agent' || tool === 'Task') {
    if (toolInput.subagent_type === 'builder-strong') {
      askUser('builder-strong là opt-in: chỉ dùng khi user yêu cầu rõ (CLAUDE.md § Non-negotiables).');
    }
    return;
  }

  if (EDIT_TOOLS.has(tool) && READONLY_ROLES.has(role)) {
    const v = readonlyEditViolation(toolInput, root, role);
    if (v) block(v);
    return;
  }

  if (tool !== 'Bash' || typeof toolInput.command !== 'string') return;
  const command = toolInput.command;

  const universal = universalViolation(command, root);
  if (universal) block(universal);

  for (const re of ROLE_GIT_DENY[role] || []) {
    if (re.test(command)) block(`${role} không được chạy \`${command.match(re)[0]}\` — dispatcher/loop chính lo`);
  }

  if (READONLY_ROLES.has(role)) {
    const v = readonlyBashViolation(command, root, role);
    if (v) block(v);
  }
}

try {
  main();
} catch {
  process.exit(0); // defensive: lỗi nội bộ không được phá session
}
