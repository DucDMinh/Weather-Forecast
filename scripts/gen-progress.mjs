#!/usr/bin/env node
// Sinh docs/PROGRESS.md (bảng tiến độ dễ đọc) từ .context/progress.json + tasks/weather-app/*.md
// + tên layer trong docs/diagrams/layer-plan.md. Chạy: node scripts/gen-progress.mjs
// Kết quả chỉ phụ thuộc dữ liệu (không có timestamp) → chạy lại không tạo diff thừa.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const TASK_DIR = 'tasks/weather-app';
const OUT = 'docs/PROGRESS.md';

const progress = JSON.parse(readFileSync('.context/progress.json', 'utf8'));
const done = new Map(progress.completedTasks.map((t) => [t.task, t]));

const layerNames = new Map();
for (const m of readFileSync('docs/diagrams/layer-plan.md', 'utf8').matchAll(/\bL(\d+)\["L\d+ ([^"]*)"\]/g)) {
  layerNames.set(Number(m[1]), m[2].replace(/<br\/>/g, ' · '));
}

const layers = new Map();
for (const file of readdirSync(TASK_DIR).sort()) {
  const m = file.match(/^layer-(\d+)-task-(\d+)\.md$/);
  if (!m) continue;
  const [layer, task] = [Number(m[1]), m[2]];
  const firstLine = readFileSync(join(TASK_DIR, file), 'utf8').split(/\r?\n/, 1)[0];
  const title = firstLine.replace(/^#\s*Task\s*\d+:\s*/, '');
  if (!layers.has(layer)) layers.set(layer, []);
  layers.get(layer).push({ id: `layer-${layer}/task-${task}`, file, title });
}

const allTasks = [...layers.values()].flat();
const doneCount = allTasks.filter((t) => done.has(t.id)).length;
const layerStatus = (tasks) => {
  const n = tasks.filter((t) => done.has(t.id)).length;
  return n === tasks.length ? '✅ xong' : n === 0 ? '⏳ chưa làm' : `🔄 ${n}/${tasks.length}`;
};

const lines = [
  '# Tiến độ — Weather App',
  '',
  '> **File tự sinh — đừng sửa tay.** Nguồn: `.context/progress.json` (sự thật về trạng thái) + `tasks/weather-app/` + `docs/diagrams/layer-plan.md`.',
  '> Sinh lại: `node scripts/gen-progress.mjs`. Quy ước cập nhật tiến độ: xem `README.md` § Tiến độ.',
  '',
  `- **Task xong:** ${doneCount}/${allTasks.length}`,
  `- **Layer đang mở:** ${progress.currentLayer} / ${progress.totalLayers - 1} (layer 0–${progress.totalLayers - 1})`,
  '- Mỗi layer kết thúc bằng checkpoint duyệt; layer N+1 chỉ bắt đầu khi layer N xong + được duyệt.',
  '',
  '## Tổng quan layer',
  '',
  '| Layer | Nội dung | Trạng thái |',
  '|---|---|---|',
];
for (const [layer, tasks] of [...layers].sort((a, b) => a[0] - b[0])) {
  const mark = layer === progress.currentLayer ? ' ← đang mở' : '';
  lines.push(`| ${layer} | ${layerNames.get(layer) ?? ''} | ${layerStatus(tasks)}${mark} |`);
}

for (const [layer, tasks] of [...layers].sort((a, b) => a[0] - b[0])) {
  lines.push('', `## Layer ${layer} — ${layerStatus(tasks)}`, '', '| Task | Nội dung | Trạng thái | Review | Ngày |', '|---|---|---|---|---|');
  for (const t of tasks) {
    const d = done.get(t.id);
    const status = d ? '✅' : '⏳';
    const review = d ? `${d.review} (round ${d.round})` : '';
    lines.push(`| [${t.id}](../${TASK_DIR}/${t.file}) | ${t.title.replace(/\|/g, '\\|')} | ${status} | ${review} | ${d?.completedAt ?? ''} |`);
  }
}

writeFileSync(OUT, lines.join('\n') + '\n');
console.log(`${OUT}: ${doneCount}/${allTasks.length} task xong, layer đang mở ${progress.currentLayer}`);
