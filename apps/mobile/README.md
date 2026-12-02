# weather-mobile (app Android, Expo)

App Expo (SDK 58, expo-router). Backend: `crates/api` (xem `crates/api/README.md`).
Hướng dẫn chạy demo đầy đủ + checklist nghiệm thu: `docs/DEMO.md`.

## Cài đặt

Cần Node + pnpm 10 (`apps/mobile/.npmrc` dùng `node-linker=hoisted`). Chạy từ root repo:

```sh
pnpm --dir apps/mobile install --frozen-lockfile
cp apps/mobile/.env.example apps/mobile/.env.local
```

Điền `EXPO_PUBLIC_API_URL` trong `apps/mobile/.env.local` (file git-ignored, **không commit**):

| Chạy trên | `EXPO_PUBLIC_API_URL` |
|---|---|
| Android emulator | `http://10.0.2.2:8080` (10.0.2.2 = localhost của máy dev) |
| Máy thật (Expo Go hoặc dev build) | `http://<IP-LAN-máy-dev>:8080` — điện thoại và máy dev cùng mạng Wi-Fi |

- Biến `EXPO_PUBLIC_*` bị nhúng vào bundle JS → **không** đặt secret vào đó. Key OWM chỉ ở backend (R-70).
- Các biến ads/Adjust/billing trong `.env.example` chưa dùng ở demo, để trống được.
- Đổi `.env.local` xong phải **dừng và chạy lại Metro** (giá trị đọc lúc khởi động, `app.config.ts`).
- Máy thật không gọi được backend → kiểm tra firewall Windows có chặn cổng 8080 không (backend mặc định nghe `0.0.0.0`).

## Chạy nhanh bằng `pnpm dev` (từ root repo)

`pnpm dev` ở root chạy backend (`crates/api`, cổng 8080) và Expo Go LAN trong cùng một terminal. Dùng `pnpm dev:api` (chỉ backend), `pnpm dev:app` (chỉ Expo Go; không cần key) hoặc `pnpm dev:client` (Expo dev build). Backend cần `OWM_API_KEY` (thời tiết thật): đặt một dòng `OWM_API_KEY=<OWM_API_KEY>` trong `.env.local` ở root repo (git-ignored, không commit, script không in giá trị), hoặc đặt trong shell:

```powershell
# PowerShell
$env:OWM_API_KEY='<OWM_API_KEY>'; pnpm dev
```

```sh
# Bash (Git Bash)
OWM_API_KEY=<OWM_API_KEY> pnpm dev
```

`EXPO_PUBLIC_API_URL` vẫn đặt trong `apps/mobile/.env.local` (IP LAN của máy dev, xem bảng bên dưới); đổi file này thì dừng và chạy lại `pnpm dev`. Chi tiết hành vi script: `README.md` gốc, mục "Chạy nhanh bằng `pnpm dev`".

## Cách 1 — Expo Go (nhanh, không cần build)

Dùng được **tới trước Layer 7**: từ layer-7-task-03 app thêm SDK native (ads, Firebase, Adjust, Billing) mà Expo Go không có → khi đó chỉ chạy được bằng dev build.

```sh
pnpm --dir apps/mobile exec expo start --go --lan
```

- Cài app **Expo Go** trên điện thoại, bản phải hỗ trợ **SDK 58**; quét QR trong terminal.
- `EXPO_PUBLIC_API_URL` dùng IP LAN của máy dev (không dùng `localhost` / `10.0.2.2`).
- Không dùng `pnpm --dir apps/mobile start` cho Expo Go: script đó là `expo start --dev-client` (chỉ cho dev build).

## Cách 2 — Dev build (`expo run:android`)

Cần Android SDK + emulator hoặc máy thật bật USB debugging.

```sh
pnpm --dir apps/mobile android      # = expo run:android: build + cài dev build, tự mở Metro
pnpm --dir apps/mobile start        # lần sau: chỉ mở Metro cho dev build đã cài
```

- Emulator: `EXPO_PUBLIC_API_URL=http://10.0.2.2:8080`.
- HTTP (cleartext): demo gọi backend local qua `http://`. Bản build debug của Android thường cho phép cleartext nên không cần cấu hình thêm; chỉ dùng HTTP cho dev. Bản release phải gọi backend HTTPS (R-70, deploy ở bước DevOps).

## Kiểm tra

```sh
pnpm --dir apps/mobile typecheck
pnpm --dir apps/mobile lint
pnpm --dir apps/mobile test
```
