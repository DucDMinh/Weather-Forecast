# Weather App

Ứng dụng thời tiết Android (React Native / Expo) + backend Rust (Axum) làm proxy cho OpenWeatherMap và tra cứu thành phố GeoNames.

> Trạng thái: đang build theo kế hoạch 16 layer (`docs/diagrams/layer-plan.md`). Demo chạy được dự kiến sau Layer 4.

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `crates/api/` | Backend `weather-api` (Axum): `GET /v1/weather`, `GET /v1/geo/*`, `/healthz` |
| `apps/mobile/` | App Expo (TypeScript): `src/ui` component, `src/weather` / `src/locations` / `src/settings` store, `src/i18n`, `src/theme` |
| `SPECIFICATIONS.md`, `spec/` | Đặc tả sản phẩm (yêu cầu R-xx) + changelog phiên bản spec |
| `docs/API_SPEC.md` | Hợp đồng API backend ↔ app |
| `docs/specs/` | Design doc đã duyệt |
| `docs/diagrams/layer-plan.md` | Kế hoạch triển khai theo layer |
| `docs/PROGRESS.md` | **Tiến độ** (tự sinh): layer nào xong, task nào xong/chưa |
| `.context/progress.json` | Nguồn sự thật về tiến độ (`currentLayer`, `completedTasks`) |
| `tasks/weather-app/` | Task theo layer (`layer-N-task-NN.md`): mô tả, acceptance criteria, file liên quan |
| `.context/decisions.md` | Các quyết định đã chốt (#1…) |
| `.context/design-spec.md` | Screen spec + component spec UI |

## Yêu cầu môi trường

- Rust stable (xem `rust-toolchain.toml`, cần `clippy`, `rustfmt`)
- Node + pnpm 10 (`apps/mobile/.npmrc` dùng `node-linker=hoisted`)
- Android SDK / emulator để chạy app bằng dev build; hoặc Expo Go (SDK 58) trên máy thật, dùng được tới trước Layer 7 — xem `apps/mobile/README.md`
- `curl`, `unzip` để tải dữ liệu GeoNames

## Chạy nhanh bằng `pnpm dev`

Từ root repo, một lệnh chạy backend (`cargo run -p weather-api`, cổng 8080) và Expo trong cùng một terminal:

```sh
pnpm dev            # backend + Expo Go LAN (expo start --go --lan)
pnpm dev:api        # chỉ backend
pnpm dev:app        # chỉ Expo Go LAN
pnpm dev:client     # backend + Expo dev build (expo start --dev-client)
```

Script (`scripts/dev.mjs`) chỉ dùng module có sẵn của Node, không cài thêm package. Backend cần `OWM_API_KEY` (bắt buộc, thời tiết thật từ OpenWeatherMap). `pnpm dev` / `pnpm dev:api` tự đọc `OWM_API_KEY` từ `.env.local` ở root repo (git-ignored, không commit, script không in giá trị); biến đã có sẵn trong shell được ưu tiên. Thiếu key ở cả hai nơi → script báo lỗi rõ và thoát, không chạy cargo. Backend có mặc định `GEONAMES_PATH=crates/api/data/cities15000.txt`, `PORT=8080`. `WEATHER_PROVIDER` tuỳ chọn, chỉ nhận `owm`; chế độ fixture không còn chạy được (fixture chỉ là test double cho test/CI):

```powershell
# PowerShell (tuỳ chọn, thay cho .env.local)
$env:OWM_API_KEY='<OWM_API_KEY>'; pnpm dev
```

```sh
# Bash (Git Bash, tuỳ chọn, thay cho .env.local)
OWM_API_KEY=<OWM_API_KEY> pnpm dev
```

`.env.local` ở root (một dòng là đủ): `OWM_API_KEY=<OWM_API_KEY>`. Giá trị đứng một mình trên dòng (không ghi `# ghi chú` cùng dòng); lưu UTF-8 (PowerShell 5.1 `echo … > .env.local` ghi UTF-16 → script báo thiếu key; dùng editor hoặc `Set-Content -Encoding utf8`). `pnpm dev` xử lý được BOM/CRLF; nạp thủ công bằng `set -a; . ./.env.local` thì cần UTF-8 không BOM và xuống dòng LF.

- Thiếu file GeoNames → script in lệnh tải `sh crates/api/scripts/fetch-geonames.sh` rồi thoát, không chạy cargo. Thiếu `apps/mobile/node_modules` → chạy `pnpm --dir apps/mobile install`.
- Cổng backend đang bận (thường do `weather-api` cũ) → script báo lỗi kèm cách tìm và tắt process đó, rồi thoát.
- Ctrl+C, hoặc backend/Expo thoát trước → script tắt cả hai.
- `apps/mobile/.env.local` vẫn giữ `EXPO_PUBLIC_API_URL` trỏ tới IP LAN của máy dev (xem `apps/mobile/README.md`).

Các lệnh chạy thủ công từng bước bên dưới vẫn dùng được.

## Backend (`crates/api`)

```sh
# 1. Tải dữ liệu thành phố GeoNames (cities15000, CC-BY 4.0) → crates/api/data/ (git-ignored)
sh crates/api/scripts/fetch-geonames.sh

# 2. Chạy thật (cần OWM_API_KEY; đặt trong shell, hoặc dùng `pnpm dev:api` để tự đọc .env.local)
GEONAMES_PATH=crates/api/data/cities15000.txt OWM_API_KEY=<OWM_API_KEY> PORT=8080 \
  cargo run -p weather-api

# 3. Thử
curl "http://localhost:8080/v1/weather?lat=21.03&lon=105.85&lang=vi" -H "X-Install-Id: dev"
```

Biến môi trường chính: `GEONAMES_PATH` (bắt buộc), `OWM_API_KEY` (bắt buộc; thiếu → server không khởi động với lỗi `missing required env var OWM_API_KEY`), `WEATHER_PROVIDER` (tuỳ chọn, chỉ nhận `owm`; giá trị khác → lỗi khởi động), `BIND_ADDR` (mặc định `0.0.0.0`), `PORT` (mặc định `8080`), `WEATHER_CACHE_TTL_SECS`. Danh sách đầy đủ: `SPECIFICATIONS.md` R-70.

Docker: `crates/api/Dockerfile` (build từ root repo). Image không chứa key: khi `docker run` phải truyền `OWM_API_KEY` (xem `crates/api/README.md`), thiếu thì container dừng với lỗi rõ. Khi dựng staging/prod, đưa `OWM_API_KEY` vào secret của nơi deploy.

## Mobile (`apps/mobile`)

```sh
pnpm --dir apps/mobile install --frozen-lockfile
cp apps/mobile/.env.example apps/mobile/.env.local   # điền EXPO_PUBLIC_API_URL; KHÔNG commit
pnpm --dir apps/mobile android                       # build + cài dev build lên emulator/máy
pnpm --dir apps/mobile start                          # Metro cho dev client
```

## Kiểm tra trước khi push (giống CI)

```sh
# Backend
cargo fmt --all --check
cargo clippy -p weather-api --all-targets -- -D warnings
cargo test -p weather-api
cargo deny check

# Mobile
pnpm --dir apps/mobile typecheck
pnpm --dir apps/mobile lint
pnpm --dir apps/mobile test
```

CI: `.github/workflows/ci.yml` (job api + supply-chain + mobile) chạy trên push/PR vào `dev`, `staging`.

## Tiến độ

- Xem nhanh: `docs/PROGRESS.md`. Nguồn sự thật: `.context/progress.json`.
- Làm theo thứ tự layer: chỉ nhận task thuộc layer đang mở (`currentLayer`); layer sau chỉ mở khi layer trước xong hết + được duyệt (không tự tăng `currentLayer`).
- Nhận task: báo trong team / tạo PR draft có tên task (vd `layer-3/task-02`) để không trùng người.
- Xong 1 task (code + test + check commands PASS + đã review): thêm 1 phần tử vào `completedTasks` trong `.context/progress.json`:

  ```json
  { "task": "layer-3/task-02", "review": "PASS (<người review>)", "round": 1, "report": "", "completedAt": "YYYY-MM-DD" }
  ```

  rồi chạy `node scripts/gen-progress.mjs` và commit cả `progress.json` + `docs/PROGRESS.md` cùng commit code của task.
- Task file (`tasks/weather-app/layer-N-task-NN.md`) là đặc tả việc cần làm: Acceptance Criteria, Files, Dependencies, Notes (residual từ layer trước).

## Quy ước

- Secret không bao giờ commit: `.env*` (trừ `.env.example`), `google-services.json`, keystore, `docs/MONETIZATION_PLAYBOOK.md`.
- Key OWM chỉ ở backend, không đưa vào app.
- Hành vi/contract đổi → cập nhật `docs/API_SPEC.md`; yêu cầu sản phẩm đổi → cập nhật `SPECIFICATIONS.md` + `spec/CHANGELOG.md`.
