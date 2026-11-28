#!/usr/bin/env node
/**
 * session-guard.mjs — Session handoff support cho Claude Code (thay plugin opencode `loop-guard.ts`).
 * Xem CLAUDE.md § Session Handoff.
 *
 * 3 chế độ:
 *   - Hook SessionStart (matcher compact|resume): in nhắc "re-read Run Journal" → Claude Code
 *     đưa stdout vào context (thay `experimental.session.compacting` của opencode).
 *   - Hook PostToolUse (matcher Agent|Task): đo context của session chính từ transcript; vượt
 *     ngưỡng trong `.context/session-policy.json` → trả `additionalContext` nhắc dừng ở safe-point
 *     (thay toast của opencode).
 *   - CLI `node .claude/hooks/session-guard.mjs usage [transcript.jsonl]`: in usage hiện tại
 *     (thay tool `usage()` của opencode). Không truyền path → lấy transcript mới nhất của project.
 *
 * Defensive: mọi lỗi đều nuốt (exit 0), không phá session.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DEFAULT_GATE = {
  enabled: true,
  threshold: 0.35,
  minStepsLeft: 2,
  hardThreshold: 0.75,
  contextLimit: 200000,
};
const TAIL_BYTES = 4 * 1024 * 1024; // chỉ đọc đuôi transcript — usage mới nhất nằm cuối file

function readPolicy(root) {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(root, '.context', 'session-policy.json'), 'utf8'));
    return { ...DEFAULT_GATE, ...(raw.usageGate || {}) };
  } catch {
    return DEFAULT_GATE;
  }
}

function readStdin() {
  try {
    const raw = fs.readFileSync(0, 'utf8');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function readTail(file) {
  const size = fs.statSync(file).size;
  const start = Math.max(0, size - TAIL_BYTES);
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(size - start);
    fs.readSync(fd, buf, 0, buf.length, start);
    return buf.toString('utf8');
  } finally {
    fs.closeSync(fd);
  }
}

/** Occupancy = token của assistant message hoàn tất gần nhất ở luồng chính (bỏ sidechain/subagent). */
function measure(transcriptPath, gate) {
  const lines = readTail(transcriptPath).split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    let entry;
    try {
      entry = JSON.parse(lines[i]);
    } catch {
      continue;
    }
    const usage = entry?.message?.usage;
    if (entry?.type !== 'assistant' || entry?.isSidechain || !usage) continue;
    const occupancy =
      (usage.input_tokens ?? 0) +
      (usage.cache_creation_input_tokens ?? 0) +
      (usage.cache_read_input_tokens ?? 0) +
      (usage.output_tokens ?? 0);
    if (occupancy === 0) continue;
    const percent = gate.contextLimit > 0 ? occupancy / gate.contextLimit : null;
    return { occupancy, limit: gate.contextLimit, percent };
  }
  return null;
}

function format(u, gate) {
  const pct = u.percent === null ? '?' : `${(u.percent * 100).toFixed(1)}%`;
  const over = u.percent !== null && gate.enabled && u.percent >= gate.threshold;
  const hard = u.percent !== null && gate.enabled && u.percent >= gate.hardThreshold;
  return [
    `occupancy=${u.occupancy}`,
    `limit=${u.limit}`,
    `percent=${pct}`,
    `gate(enabled=${gate.enabled}, threshold=${gate.threshold}, minStepsLeft=${gate.minStepsLeft}, hard=${gate.hardThreshold})`,
    `over=${over}`,
    `hard=${hard}`,
  ].join(' ');
}

/** Thư mục transcript của project: ~/.claude/projects/<cwd, mọi ký tự không phải chữ/số → '-'>. */
function latestTranscript(root) {
  const dir = path.join(os.homedir(), '.claude', 'projects', root.replace(/[^A-Za-z0-9]/g, '-'));
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.jsonl'))
    .map((f) => path.join(dir, f))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return files[0];
}

function cliUsage(argPath) {
  const root = process.cwd();
  const gate = readPolicy(root);
  const transcript = argPath || latestTranscript(root);
  if (!transcript) {
    console.log('usage: không tìm thấy transcript của project.');
    return;
  }
  const u = measure(transcript, gate);
  console.log(u ? `usage: ${format(u, gate)}` : 'usage: không tìm thấy assistant message có usage.');
}

const JOURNAL_REMINDER = [
  '## Session handoff (bắt buộc)',
  'Context vừa được compact/resume. PHẢI re-read Run Journal `.context/runs/<type>-<slug>-<phaseTask>.md`',
  'của `activeWorkItem` (`.context/progress.json`) từ đĩa trước khi làm tiếp — đĩa là sự thật, pointer chỉ là hint.',
  'Xem CLAUDE.md § Session Handoff (write-ahead checkpoint, redo policy).',
].join('\n');

function onSessionStart() {
  process.stdout.write(`${JOURNAL_REMINDER}\n`);
}

function onPostAgent(input) {
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const gate = readPolicy(root);
  if (!gate.enabled || input.agent_type || !input.transcript_path) return; // chỉ đo session chính
  const u = measure(input.transcript_path, gate);
  if (!u || u.percent === null || u.percent < gate.threshold) return;
  const level = u.percent >= gate.hardThreshold ? 'HARD' : 'SOFT';
  const advice =
    level === 'HARD'
      ? 'Vượt hardThreshold — dừng ở safe-point kế tiếp: hỏi user bằng AskUserQuestion [End — mở session mới] / [Làm tiếp].'
      : `Vượt threshold — nếu còn ≥ ${gate.minStepsLeft} bước, hỏi user bằng AskUserQuestion [End — mở session mới] / [Làm tiếp] / [Tiếp, đừng hỏi tới hardThreshold].`;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PostToolUse',
        additionalContext: `[usage-gate ${level}] ${format(u, gate)}\n${advice}`,
      },
    }),
  );
}

function main() {
  if (process.argv[2] === 'usage') {
    cliUsage(process.argv[3]);
    return;
  }
  const input = readStdin();
  if (input.hook_event_name === 'SessionStart') onSessionStart();
  else if (input.hook_event_name === 'PostToolUse') onPostAgent(input);
}

try {
  main();
} catch {
  process.exit(0);
}
