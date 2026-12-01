# weather-api (backend)

Backend Axum: `GET /v1/weather`, `GET /v1/geo/*`, `GET /healthz`. Hợp đồng API: `docs/API_SPEC.md`.
Hướng dẫn chạy demo đầy đủ (backend + app + checklist): `docs/DEMO.md`.

## Biến môi trường

Chỉ ghi tên + mặc định. Secret (`OWM_API_KEY`, …) chỉ đặt qua env / secret nơi deploy, **không** commit (R-70).

| Biến | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|
| `GEONAMES_PATH` | có | — | Đường dẫn file GeoNames `cities15000.txt` |
| `WEATHER_PROVIDER` | không | `fixture` | `fixture` \| `owm` |
| `OWM_API_KEY` | có khi `WEATHER_PROVIDER=owm` | — | Secret, chỉ qua env; thiếu/rỗng → lỗi khởi động. Không bao giờ được log |
| `DATABASE_URL` | không | — | Secret kết nối Postgres. Thiếu/rỗng → chạy không có DB. Có giá trị → kết nối trước khi phục vụ request, mặc định xác minh TLS và tên máy chủ |
| `BILLING_REF_SECRET` | có khi `DATABASE_URL` được đặt | — | Secret HMAC-SHA256 để sinh `billingRef` từ `install_id` (R-06). Thiếu/rỗng khi có DB → lỗi khởi động. Đổi secret làm đổi mọi `billingRef` — không đổi tuỳ tiện. Không bao giờ được log |
| `WEATHER_CACHE_TTL_SECS` | không | `600` | TTL cache thời tiết (giây) |
| `BIND_ADDR` | không | `0.0.0.0` | IP lắng nghe |
| `PORT` | không | `8080` | Cổng |
| `RATE_LIMIT_IP_PER_MIN` | không | `300` | Trần request/phút theo IP trên `/v1/weather` (tính cả mọi install id của IP đó; > 0) |
| `WEATHER_CACHE_MAX_ENTRIES` | không | `5000` | Số entry tối đa của cache thời tiết; đầy → bỏ key không dùng quá TTL rồi LRU (> 0) |

Nguồn sự thật: `src/config.rs`.

Các biến billing/FCM dùng ở các layer sau. Danh sách đầy đủ ở `SPECIFICATIONS.md` R-70.

> `WEATHER_PROVIDER=owm` gọi One Call 3.0 + Air Pollution thật (timeout 8 s mỗi call, song song). Demo vẫn dùng `fixture` để chạy không cần key.

## Tải dữ liệu GeoNames

File `cities15000` (vài MB) không commit (decision #3). Cần `curl` + `unzip`:

```sh
sh crates/api/scripts/fetch-geonames.sh            # → crates/api/data/cities15000.txt (git-ignored)
```

Dữ liệu thành phố: [GeoNames](https://www.geonames.org/), giấy phép CC-BY 4.0.

## Chạy local

Chạy từ root repo, trong Git Bash / shell POSIX (cú pháp `BIẾN=giá_trị lệnh`):

```sh
GEONAMES_PATH=crates/api/data/cities15000.txt WEATHER_PROVIDER=fixture PORT=8080 \
  cargo run -p weather-api
```

Hoặc chạy cùng Expo bằng một lệnh ở root repo: `pnpm dev:api` (chỉ backend, cùng mặc định env ở trên) — xem `README.md` gốc.

Thử:

```sh
curl http://localhost:8080/healthz
curl "http://localhost:8080/v1/weather?lat=21.03&lon=105.85&lang=vi" -H "X-Install-Id: dev"
curl "http://localhost:8080/v1/geo/search?q=Hanoi"
```

Provider `fixture` trả dữ liệu mẫu (chữ tiếng Anh, bỏ qua `lang`), chọn 1 trong 4 kịch bản theo toạ độ — xem `docs/DEMO.md` §2 "Dữ liệu fixture".

## Postgres và migration

Khi cần bật Postgres, thiết lập `DATABASE_URL` cho database riêng rồi chạy migration từ gốc repo trước khi chạy server. Với database local chỉ lắng nghe trên loopback và không có TLS, thêm `?sslmode=disable` vào URL. Với database từ xa, dùng `?sslmode=verify-full` để cả CLI lẫn server xác minh TLS.

```sh
sqlx migrate run --source crates/api/migrations
```

Đặt `TEST_DATABASE_URL` trỏ tới database test đã migration để chạy kiểm tra tích hợp Postgres cùng `cargo test -p weather-api`. CI cấp một dịch vụ Postgres riêng và áp dụng migration trước bước test.

## Docker

Build từ root repo (Dockerfile tự tải GeoNames lúc build, mặc định `WEATHER_PROVIDER=fixture`, cổng 8080):

```sh
docker build -f crates/api/Dockerfile -t <tag> .
docker run --rm -p 8080:8080 <tag>
```

## Kiểm tra

```sh
cargo fmt --all --check
cargo clippy -p weather-api --all-targets -- -D warnings
cargo test -p weather-api
```
