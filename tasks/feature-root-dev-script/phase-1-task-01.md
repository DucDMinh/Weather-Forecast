# Task 01: Lệnh `pnpm dev` ở root chạy backend + Expo trong một terminal (CR-008)

## Type
feature (ADDITIVE): tooling dev, không đổi behavior app/API

## Classification / Risk
- Work item type: FEATURE
- Bug severity: n/a
- Feature change type: ADDITIVE
- Scope: TOOLING (dev-only)
- Root cause category: n/a
- Review level expected: NORMAL (không đụng auth/schema/API contract; quản lý process + Windows tree-kill nên không để FAST)
- Blast radius: `package.json` (root, mới), `scripts/dev.mjs` (mới), `README.md`, `apps/mobile/README.md`, `docs/DEMO.md`, (`crates/api/README.md` nếu cần cho nhất quán), `.claude/scripts/sync-dev.sh` ALLOW (session chính sửa, không phải builder)
- Doc impact: README root + `apps/mobile/README.md` + `docs/DEMO.md` (mục chạy nhanh). Không spec delta (không đổi R-xx) → không bump `spec_version`
- Decision impact: không

## Phase
1

## Description
Thêm một lệnh ở root repo để chạy cùng lúc backend (`cargo run -p weather-api`) và Metro/Expo, thay cho việc gõ tay 2 lệnh. Viết bằng Node thuần, không thêm dependency.

Scripts trong root `package.json`:
| Script | Chạy |
|---|---|
| `dev` | backend + Expo Go LAN (`expo start --go --lan`) |
| `dev:api` | chỉ backend |
| `dev:app` | chỉ Expo Go LAN |
| `dev:client` | backend + Expo cho dev build (`expo start --dev-client`) |

## Acceptance Criteria
- [x] Từ root repo, `pnpm dev` khởi động backend (cổng 8080) và Metro/Expo trong cùng một terminal — PASS (backend 8080 + Expo; Expo tự chuyển sang 8083 vì 8081 đang bị process khác giữ, xem Verification summary)
- [x] Chạy được trên Windows (Git Bash) không cài thêm package (không `concurrently`/`cross-env`) — PASS qua Git Bash; PowerShell chưa chạy trực tiếp (residual nhỏ)
- [x] Env backend có default `GEONAMES_PATH=crates/api/data/cities15000.txt`, `WEATHER_PROVIDER=fixture`, `PORT=8080`; biến môi trường có sẵn được ưu tiên — PASS (default: healthz + geo/search 200; `WEATHER_PROVIDER=owm` truyền xuống backend, backend báo thiếu `OWM_API_KEY`)
- [ ] Ctrl+C / một bên thoát → tắt cả backend lẫn Expo, không để `weather-api.exe` mồ côi giữ cổng — một bên thoát: PASS (giết weather-api → script thoát, cargo/weather-api không còn; giết Expo → script thoát, 8080 free). **Ctrl+C thật CHƯA test được từ tool → nhờ user nghiệm thu**
- [x] Thiếu file GeoNames → in rõ cách tải (`sh crates/api/scripts/fetch-geonames.sh`) rồi thoát mã ≠ 0, không spawn cargo — PASS
- [x] Cổng backend (theo `PORT` đang dùng) bị chiếm → in rõ lý do + gợi ý tắt process cũ, không spawn cargo — PASS (holder `0.0.0.0` và holder `::`)
- [x] Thiếu `apps/mobile/node_modules` (expo CLI) → in rõ "chạy `pnpm --dir apps/mobile install`" — PASS (chạy bản copy của script ngoài repo, không đụng node_modules thật)
- [x] README root + `apps/mobile/README.md` + `docs/DEMO.md` có mục chạy nhanh bằng `pnpm dev` (kèm cách override env trên PowerShell và Bash) — PASS (+ `crates/api/README.md` một dòng)
- [x] CI (`.github/workflows/ci.yml`, dùng `pnpm --dir apps/mobile ...`) và `apps/mobile/pnpm-lock.yaml` không đổi; typecheck/lint/test mobile vẫn PASS khi có root `package.json` — PASS

## Thiết kế (chốt bởi change-request)
1. **Root `package.json` chỉ gồm `name`, `private: true`, `scripts`.**
   - KHÔNG `workspaces`: Metro tìm server root bằng cách đi ngược lên `package.json` cha có `workspaces`, có field này thì bundle root bị dời ra root repo.
   - KHÔNG `packageManager`: `pnpm/action-setup` đọc root `package.json` và báo lỗi nếu field này lệch input `version:`.
   - KHÔNG `type`, KHÔNG `dependencies`, KHÔNG tạo `pnpm-workspace.yaml`, KHÔNG đụng `apps/mobile/.npmrc`.
2. **`scripts/dev.mjs`**: ESM thuần như `scripts/gen-progress.mjs`, chỉ dùng `node:` built-in. Comment đầu file ghi cách dùng.
   - Tham số: `api` | `app` | (không có = cả hai); cờ `--dev-client` đổi Expo sang `start --dev-client`.
   - `cwd` của backend = root repo (resolve từ vị trí script, không phụ thuộc thư mục user đứng gõ).
3. **Spawn Expo không qua shell**: `spawn(process.execPath, [<apps/mobile/node_modules/expo/bin/cli>, 'start', '--go', '--lan'], { cwd: apps/mobile, stdio: 'inherit' })`. Node ≥ 20 trên Windows không cho spawn shim `.cmd` mà không có shell. File CLI có sẵn trong cây hoisted `apps/mobile/node_modules/expo/bin/cli`; vắng → in lời nhắc install rồi thoát.
4. **Expo dùng `stdio: 'inherit'`** để giữ QR code + phím tắt (r/a/j…). Vì thế chỉ output backend mang prefix `[api]`; tiền tố `[app]` dùng cho log vòng đời của chính script (khởi động/thoát Expo). **Lệch đề xuất "prefix cả hai"** trong change doc: prefix stdout Expo sẽ làm hỏng QR + chế độ tương tác. Đề xuất đó không phải acceptance.
5. **Backend**: `spawn('cargo', ['run', '-p', 'weather-api'], { stdio: ['ignore', 'pipe', 'pipe'], env })`, với `env = { GEONAMES_PATH, WEATHER_PROVIDER: 'fixture', PORT: '8080', ...process.env }` (env có sẵn thắng). `stdin: 'ignore'` để không tranh input console với Expo. stdout/stderr đọc theo dòng (`node:readline`) và thêm prefix `[api] `. `cargo` là `.exe` nên spawn được không cần shell.
6. **Pre-check trước khi spawn backend**: (a) file `GEONAMES_PATH` tồn tại (resolve theo root), thiếu thì báo lệnh tải; (b) cổng `PORT` đang dùng còn rảnh, bận thì báo "cổng N đang bận (có thể còn weather-api cũ)" kèm gợi ý `netstat -ano | findstr :N` + `taskkill /PID <pid> /F`. **Lệch so với đề xuất `net.createServer().listen(port)`**: xem Verification summary, mục Deviation.
7. **Dừng an toàn**:
   - Trên Windows, `cargo run` vẫn sống làm cha của `weather-api.exe`, nên `child.kill()` sẽ để lại process mồ côi. Win32 dùng `taskkill /PID <pid> /T /F`; POSIX dùng `child.kill('SIGTERM')` (trên Unix cargo `exec` thẳng sang binary).
   - Expo bật raw mode cho console, nên Ctrl+C tới Expo dưới dạng phím chứ không phải signal cho cả nhóm. Vì vậy: **child nào thoát trước thì giết child còn lại**, rồi thoát với mã của child thoát trước.
   - Script cũng bắt `SIGINT`, `SIGTERM`, `SIGHUP` (đóng cửa sổ) để giết cả hai rồi thoát. Hàm shutdown chỉ chạy 1 lần (idempotent).
   - Lỗi `spawn` (vd không có `cargo` trong PATH) → in rõ, giết child kia, thoát ≠ 0.

## Verification (builder phải chạy + ghi kết quả)
1. `pnpm dev:api` chạy nền → `curl -s http://127.0.0.1:8080/<health hoặc endpoint có sẵn>` trả OK → dừng; kiểm tra cổng 8080 đã rảnh.
2. `pnpm dev` chạy nền → chờ 8080 + 8081 lắng nghe → chỉ giết process Expo (node expo cli) → xác nhận `netstat -ano | grep :8080` trống và `tasklist | grep -i weather-api` trống.
3. `GEONAMES_PATH=khong-co.txt pnpm dev:api` → thông báo tải GeoNames, exit ≠ 0, không chạy cargo.
4. Giữ 8080 bằng một listener tạm → `pnpm dev:api` → thông báo cổng bận, exit ≠ 0.
5. `pnpm --dir apps/mobile typecheck`, `lint`, `test` PASS khi có root `package.json`; `git diff --stat apps/mobile/pnpm-lock.yaml .github` trống.
- Residual risk (không test được từ Bash tool): Ctrl+C thật trong terminal tương tác và đóng cửa sổ terminal. Nhờ user thử 1 lần khi nghiệm thu.

## Verification summary

Ngày chạy: 2026-12-01, Windows 11, Git Bash, Node v22.22.0, pnpm 10.28.0, branch `staging`. Không commit, không stage.

| # | Lệnh / kịch bản | Kết quả |
|---|---|---|
| 1 | `pnpm dev:api` (nền) → `GET /healthz` và `GET /v1/geo/search?q=Hanoi` trên 127.0.0.1:8080 | 200 OK, 200 OK. Kill weather-api (PID của chính backend) → script thoát tự động, cargo và weather-api không còn, 8080 free |
| 2 | `pnpm dev` (nền) → chờ 8080 + Expo → kill chỉ process Expo (node expo cli, PID 3900) | Expo chạy ở **8083** (8081 bị process khác giữ, 8082 cũng bận, Expo tự chọn cổng khác). Sau kill Expo: script (PID 13032) thoát, 8080 free, không còn weather-api/cargo. Process Expo của phiên khác (PID 34288 trên 8081) không bị đụng |
| 3 | `GEONAMES_PATH=khong-co.txt pnpm dev:api` | In `[api] thiếu dữ liệu GeoNames: ...` + `sh crates/api/scripts/fetch-geonames.sh`, EXIT=1, không có cargo |
| 4 | Giữ 8080 bằng node listener, `pnpm dev:api` — 4a: listener `0.0.0.0`, 4b: listener `::` (mặc định Node) | Cả hai: `[api] cổng 8080 đang bận ...`, EXIT=1, cargo không spawn. Sau đó listener đã được kill, 8080 free |
| 4b' | Thử thêm: `WEATHER_PROVIDER=owm pnpm dev:api` (không có key) | Backend nhận `WEATHER_PROVIDER=owm` từ env ngoài, báo `missing required env var OWM_API_KEY`, EXIT=1 (chứng minh env có sẵn thắng default) |
| 5a | `pnpm --dir apps/mobile typecheck` | EXIT 0 |
| 5b | `pnpm --dir apps/mobile lint` | EXIT 0 |
| 5c | `pnpm --dir apps/mobile test` | EXIT 0, 36/36 suites, 858/858 tests |
| 5d | `git status --short apps/mobile .github`, `git diff --stat -- apps/mobile/pnpm-lock.yaml .github` | Không có thay đổi trong `.github` và `pnpm-lock.yaml`. Trong `apps/mobile` chỉ có `README.md` (task cho phép sửa) |
| 6 | Thiếu expo CLI: chạy `node dev.mjs app` từ một bản copy script đặt ngoài repo (không có `apps/mobile`) | In `[app] chưa có expo CLI ...` + `pnpm --dir apps/mobile install`, EXIT=1, không spawn |
| 7 | `node --check scripts/dev.mjs` | OK |

### Deviation so với Thiết kế
- **Pre-check cổng (mục 6b)**: thiết kế ghi `net.createServer().listen(port)`. Test cho thấy cách đó bỏ sót listener `0.0.0.0` (đúng dạng `weather-api` bind trên Windows): probe báo rảnh, cargo vẫn được spawn và chỉ fail ở bước bind. Đã đổi: probe trên `0.0.0.0` và `::` (hoặc đúng `BIND_ADDR` nếu user đặt), chỉ `EADDRINUSE` mới tính là bận. Sau đổi, cả hai dạng listener đều bị chặn trước khi cargo chạy (mục 4).
- Không có lệch nào khác so với Thiết kế. Chi tiết `[api]`/`[app]` prefix, Expo `stdio: inherit`, `taskkill /T /F` đúng như thiết kế.

### Ghi chú vận hành (không phải lỗi của script, cần user biết)
- **Có một lần tôi kill nhầm một process không phải của mình.** Khi chạy kịch bản 1, cổng 8080 đã có một `weather-api.exe` (PID 27196) do phiên/worktree khác khởi động từ trước; `curl` thành công là trả về từ process đó. Tôi kill PID 27196 tưởng là của mình. Dấu vết xác nhận: `node scripts/dev.mjs` của tôi (PID 20172) được tạo sau, và backend của nó là PID 22368. Nếu có phiên khác đang dùng 8080 thì nó đã bị dừng; cần thông báo/khởi động lại.
- Trên máy hiện có một Expo khác (PID 34288) giữ 8081 từ trước; không liên quan tới script, nhưng làm kịch bản 2 không khớp đúng "8081 lắng nghe".
- `pnpm` in cảnh báo `WARN Local package.json exists, but node_modules missing` khi chạy ở root. Vô hại; root không có dependency nên không cần `node_modules`.
- Tất cả process test (listener tạm, backend, Expo của tôi) đã dừng. Không còn process nền nào của task.

### Residual risk
- Ctrl+C thật trong terminal tương tác và đóng cửa sổ terminal: chưa test được từ tool. Cần user thử 1 lần khi nghiệm thu.
- PowerShell chưa chạy trực tiếp; cú pháp `$env:...; pnpm dev` mới được viết trong docs.
- Expo trên Windows: spawn qua `process.execPath` + file `cli` đã chạy được (Expo lắng nghe ở 8083, log `Starting Metro Bundler`; chưa gọi HTTP tới Metro); chưa kiểm tra `dev:client` (`expo start --dev-client`) và `dev:app` ở chế độ chạy riêng.
- Probe cổng là kiểm tra trước khi spawn; nếu một process khác chiếm cổng trong khoảng giữa probe và bind, backend vẫn fail và script vẫn thoát (không tự mất an toàn).

## Notes
- KHÔNG commit (rule dự án: chỉ commit khi user duyệt). Làm trên cây chính.
- KHÔNG sửa `.claude/scripts/sync-dev.sh` (session chính tự thêm `package.json` vào ALLOW để root `package.json` lên được `dev`).
- Không spec delta, không spec-validator, không sinh lại `spec/test-scope/current.json` (tooling dev, không có behavior app để test; tiền lệ CR-006). Cần user duyệt.

## Sau review (session chính, doc-only)
- Reviewer round 1 NORMAL PASS (`.context/review-reports/feature-root-dev-script-phase-1-task-01-round-1-review.md`), 6 MINOR.
- Sửa MINOR #6 (doc-only, `docs/DEMO.md` §1): ghi chú ngoại lệ PowerShell, thêm cách nạp key từ `.env.local` root (dạng comment thay thế), nhắc `$env:` tồn tại tới khi đóng cửa sổ + cách gỡ. Không đổi code.
- Session chính chạy lại 2 check reviewer bị guard chặn: `node --check scripts/dev.mjs` OK; `GEONAMES_PATH=khong-co.txt pnpm dev:api` → hint tải GeoNames, exit 1, cổng 8080 trống, không có `weather-api.exe`.
- MINOR #1–#5 để follow-up tuỳ user.
