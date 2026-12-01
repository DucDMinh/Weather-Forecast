---
id: root-dev-script
type: feature
status: done
created: 2026-12-01
---

# Lệnh `pnpm dev` ở root chạy cả backend + app (giống script Node.js)

## Yêu cầu
User muốn lưu việc chạy dự án thành **một lệnh script kiểu Node.js** (như `npm run dev`) thay vì gõ tay 2 lệnh
(backend `cargo run -p weather-api` + Metro/Expo). Gõ 1 lệnh ở root repo → chạy cả 2.

Đề xuất (agent change-request chốt khi xử lý):
- Thêm `package.json` ở root (private, chỉ có `scripts`, không dependency) với:
  - `"dev"` → chạy backend + Expo Go LAN (`expo start --go --lan`) — cách user đang dùng (`.env.local` trỏ IP LAN).
  - (tuỳ chọn) `"dev:api"`, `"dev:app"` chạy riêng từng phần; `"dev:client"` dùng dev build (`expo start --dev-client`).
- Thêm `scripts/dev.mjs` (Node thuần, không thêm dep như `concurrently`/`cross-env`): spawn backend với env
  `GEONAMES_PATH=crates/api/data/cities15000.txt`, `WEATHER_PROVIDER=fixture` (cho override bằng env có sẵn, vd `owm`),
  `PORT=8080`; spawn Expo; log có prefix `[api]` / `[app]`; Ctrl+C dừng **cả hai** process (Windows-safe).

## Acceptance (bắt buộc)
- [ ] Từ root repo, `pnpm dev` khởi động backend (cổng 8080) và Metro/Expo trong cùng một terminal.
- [ ] Chạy được trên Windows (PowerShell + Git Bash), không cần cài thêm package.
- [ ] Env backend có default fixture nhưng override được bằng biến môi trường (vd `WEATHER_PROVIDER=owm`, `OWM_API_KEY`).
- [ ] Ctrl+C tắt cả backend lẫn Expo, không để process `weather-api` mồ côi giữ cổng 8080.
- [ ] Thiếu `crates/api/data/cities15000.txt` → báo rõ cách tải (`sh crates/api/scripts/fetch-geonames.sh`), không crash khó hiểu.
- [ ] README (root) + `apps/mobile/README.md` / `docs/DEMO.md` cập nhật mục chạy nhanh bằng `pnpm dev`.
- [ ] Không ảnh hưởng CI (`.github/workflows/ci.yml` vẫn dùng `pnpm --dir apps/mobile ...`) và lockfile của `apps/mobile`.

## Ghi chú
- Tooling dev, không đổi behavior app/API → không đổi requirement R-xx (no spec delta dự kiến; agent xác nhận).
- Lưu ý `pnpm` ở root có thể coi root là workspace riêng: không tạo `pnpm-workspace.yaml`, không đụng `apps/mobile/.npmrc` (node-linker=hoisted).
