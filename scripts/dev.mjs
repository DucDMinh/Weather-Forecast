#!/usr/bin/env node
// Chạy backend (cargo run -p weather-api) + Expo (Metro) trong cùng một terminal.
// Usage (từ root repo, qua pnpm):
//   pnpm dev            → backend + Expo Go LAN (expo start --go --lan)
//   pnpm dev:api        → chỉ backend
//   pnpm dev:app        → chỉ Expo Go LAN
//   pnpm dev:client     → backend + Expo dev build (expo start --dev-client)
// Env backend: GEONAMES_PATH, PORT có default. OWM_API_KEY bắt buộc; DATABASE_URL,
// BILLING_REF_SECRET, FCM_PROJECT_ID, FCM_SERVICE_ACCOUNT_JSON tuỳ chọn. Các biến này lấy từ shell,
// thiếu thì đọc từ <ROOT>/.env.local (chỉ những biến này, không in giá trị).
// WEATHER_PROVIDER tuỳ chọn, chỉ nhận 'owm'.
// Biến đã có trong shell thắng:
//   PowerShell: $env:OWM_API_KEY='...'; pnpm dev
//   Bash:       OWM_API_KEY=... pnpm dev
// Child nào thoát trước thì tắt child còn lại (Windows: taskkill /T để không để weather-api.exe mồ côi).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXPO_CLI = join(ROOT, 'apps', 'mobile', 'node_modules', 'expo', 'bin', 'cli');
const GEONAMES_HINT = 'sh crates/api/scripts/fetch-geonames.sh';
const ENV_LOCAL_FILE = join(ROOT, '.env.local');
const OWM_KEY_NAME = 'OWM_API_KEY';

const args = process.argv.slice(2);
const runApi = !args.includes('app');
const runApp = !args.includes('api');
const devClient = args.includes('--dev-client');

const children = [];
let stopping = false;

function unquote(value) {
  const quote = value[0];
  const wrapped = (quote === '"' || quote === "'") && value.length >= 2 && value.endsWith(quote);
  return wrapped ? value.slice(1, -1) : value;
}

// Parser tối giản: chỉ quan tâm dòng `[export ]NAME=VALUE` khớp `name`; mọi dòng khác bỏ qua.
// Không throw và không bao giờ đưa giá trị vào thông báo lỗi.
function parseEnvLine(rawLine, name) {
  const line = rawLine.trim();
  if (line === '' || line.startsWith('#')) return undefined;
  const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
  if (!match || match[1] !== name) return undefined;
  return unquote(match[2].trim()).trim();
}

// Chuỗi chỉ gồm khoảng trắng coi như chưa set (backend cũng trim rồi báo thiếu).
function hasValue(value) {
  return typeof value === 'string' && value.trim() !== '';
}

// Đọc một biến từ ROOT/.env.local. Thiếu file = bình thường (trả undefined); lỗi khác chỉ in mã lỗi.
function readVarFromEnvLocal(name) {
  let text;
  try {
    text = readFileSync(ENV_LOCAL_FILE, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') console.error(`[api] không đọc được ${ENV_LOCAL_FILE} (${err.code})`);
    return undefined;
  }
  // BOM (escape để không lẫn ký tự vô hình) + CRLF: file tạo trên Windows hay có cả hai.
  for (const rawLine of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const value = parseEnvLine(rawLine, name);
    if (value !== undefined) return value;
  }
  return undefined;
}

// Shell thắng: chỉ khi shell không có key (hoặc chỉ khoảng trắng) mới lấy từ .env.local.
function backendEnv() {
  const env = {
    GEONAMES_PATH: 'crates/api/data/cities15000.txt',
    PORT: '8080',
    ...process.env,
  };
  // DATABASE_URL + BILLING_REF_SECRET bật Postgres cho /v1/me; thiếu thì backend trả 503 (VIP luôn unknown).
  // FCM_* bật gửi push (cần thêm DATABASE_URL); thiếu một trong hai thì backend tắt phần gửi.
  for (const name of [OWM_KEY_NAME, 'DATABASE_URL', 'BILLING_REF_SECRET', 'FCM_PROJECT_ID', 'FCM_SERVICE_ACCOUNT_JSON']) {
    if (hasValue(env[name])) continue;
    const fileValue = readVarFromEnvLocal(name);
    if (fileValue !== undefined) env[name] = fileValue;
  }
  return env;
}

// Chặn cấu hình cũ: WEATHER_PROVIDER chỉ còn 'owm' (fixture không còn chạy được qua env).
function checkWeatherProvider(env) {
  if (env.WEATHER_PROVIDER === undefined || env.WEATHER_PROVIDER === 'owm') return true;
  console.error(`[api] WEATHER_PROVIDER=${env.WEATHER_PROVIDER} không còn được hỗ trợ (chỉ còn 'owm').`);
  console.error('      Bỏ biến này: PowerShell: Remove-Item Env:WEATHER_PROVIDER   Bash: unset WEATHER_PROVIDER');
  return false;
}

function checkOwmKey(env) {
  if (hasValue(env[OWM_KEY_NAME])) return true;
  console.error(`[api] thiếu ${OWM_KEY_NAME} (không có trong shell lẫn ${ENV_LOCAL_FILE}).`);
  console.error(`      Cách sửa: đặt ${OWM_KEY_NAME}=<OWM_API_KEY> vào .env.local ở root repo (không commit),`);
  console.error(`      hoặc PowerShell: $env:${OWM_KEY_NAME}='...'   Bash: export ${OWM_KEY_NAME}=...`);
  return false;
}

// Trên Windows, listener 0.0.0.0 và listener `::` không chặn nhau khi probe một host,
// nên probe cả hai (hoặc đúng BIND_ADDR nếu có). Chỉ EADDRINUSE mới là "bận";
// lỗi khác (vd máy tắt IPv6) coi như rảnh để không báo bận oan.
function isPortFreeOn(port, host) {
  return new Promise((done) => {
    const probe = createServer();
    probe.once('error', (err) => done(err.code !== 'EADDRINUSE'));
    probe.listen(port, host, () => probe.close(() => done(true)));
  });
}

async function isPortFree(port, env) {
  const hosts = env.BIND_ADDR ? [env.BIND_ADDR] : ['0.0.0.0', '::'];
  for (const host of hosts) {
    if (!(await isPortFreeOn(port, host))) return false;
  }
  return true;
}

async function preflightBackend(env) {
  if (!checkWeatherProvider(env) || !checkOwmKey(env)) return false;
  const geonamesFile = resolve(ROOT, env.GEONAMES_PATH);
  if (!existsSync(geonamesFile)) {
    console.error(`[api] thiếu dữ liệu GeoNames: ${geonamesFile}`);
    console.error(`      Tải về bằng: ${GEONAMES_HINT}`);
    return false;
  }
  const port = Number(env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error(`[api] PORT không hợp lệ: ${env.PORT}`);
    return false;
  }
  if (!(await isPortFree(port, env))) {
    console.error(`[api] cổng ${port} đang bận (có thể còn weather-api cũ đang chạy).`);
    console.error(`      Tìm process: netstat -ano | findstr :${port}`);
    console.error('      Tắt process đó: taskkill /PID <pid> /F');
    return false;
  }
  return true;
}

function preflightExpo() {
  if (existsSync(EXPO_CLI)) return true;
  console.error('[app] chưa có expo CLI (apps/mobile/node_modules trống).');
  console.error('      Cài đặt bằng: pnpm --dir apps/mobile install');
  return false;
}

function prefixLines(stream, prefix, output) {
  createInterface({ input: stream }).on('line', (line) => output.write(`${prefix}${line}\n`));
}

function killTree(child) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

// Idempotent: lần gọi đầu quyết định mã thoát, các lần sau bỏ qua.
function stopAll(exitCode) {
  if (stopping) return;
  stopping = true;
  for (const child of children) killTree(child);
  process.exit(exitCode);
}

function supervise(child, label, name) {
  children.push(child);
  child.on('error', (err) => {
    console.error(`${label} không khởi động được ${name}: ${err.message}`);
    stopAll(1);
  });
  child.on('exit', (code) => {
    console.log(`${label} ${name} đã thoát (mã ${code ?? 'signal'}), đang tắt phần còn lại`);
    stopAll(code ?? 1);
  });
}

function startBackend(env) {
  const child = spawn('cargo', ['run', '-p', 'weather-api'], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  prefixLines(child.stdout, '[api] ', process.stdout);
  prefixLines(child.stderr, '[api] ', process.stderr);
  supervise(child, '[api]', 'backend');
}

// stdio inherit: giữ QR code + phím tắt của Expo (r/a/j…), nên không prefix output của Expo.
function startExpo() {
  const expoArgs = devClient ? ['start', '--dev-client'] : ['start', '--go', '--lan'];
  const child = spawn(process.execPath, [EXPO_CLI, ...expoArgs], {
    cwd: join(ROOT, 'apps', 'mobile'),
    stdio: 'inherit',
  });
  supervise(child, '[app]', 'Expo');
}

// `dev:app` không chạy backend nên không đọc .env.local (không đụng secret).
async function main() {
  const env = runApi ? backendEnv() : null;
  if (runApi && !(await preflightBackend(env))) process.exit(1);
  if (runApp && !preflightExpo()) process.exit(1);

  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => stopAll(0));
  }
  if (runApi) startBackend(env);
  if (runApp) startExpo();
}

main();
