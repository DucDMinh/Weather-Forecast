# weather-api (backend)

Backend Axum: `GET /v1/weather`, `GET /v1/geo/*`, `GET /healthz`. Hợp đồng API: `docs/API_SPEC.md`.
Hướng dẫn chạy demo đầy đủ (backend + app + checklist): `docs/DEMO.md`.

## Biến môi trường

Chỉ ghi tên + mặc định. Secret (`OWM_API_KEY`, …) chỉ đặt qua env / secret nơi deploy, **không** commit (R-70).

| Biến | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|
| `GEONAMES_PATH` | có | — | Đường dẫn file GeoNames `cities15000.txt` |
| `WEATHER_PROVIDER` | không | `owm` | Chỉ nhận `owm`; giá trị khác (vd `fixture`) → lỗi khởi động |
| `OWM_API_KEY` | có | — | Secret, chỉ qua env; thiếu/rỗng → lỗi khởi động `missing required env var OWM_API_KEY`. Không bao giờ được log |
| `DATABASE_URL` | không | — | Secret kết nối Postgres. Thiếu/rỗng → chạy không có DB. Có giá trị → kết nối trước khi phục vụ request, mặc định xác minh TLS và tên máy chủ |
| `BILLING_REF_SECRET` | có khi `DATABASE_URL` được đặt | — | Secret HMAC-SHA256 để sinh `billingRef` từ `install_id` (R-06). Thiếu/rỗng khi có DB → lỗi khởi động. Đổi secret làm đổi mọi `billingRef` — không đổi tuỳ tiện. Không bao giờ được log |
| `WEATHER_CACHE_TTL_SECS` | không | `600` | TTL cache thời tiết (giây) |
| `BIND_ADDR` | không | `0.0.0.0` | IP lắng nghe |
| `PORT` | không | `8080` | Cổng |
| `RATE_LIMIT_IP_PER_MIN` | không | `300` | Trần request/phút theo IP, áp riêng cho từng nhóm route: `/v1/weather`, `/v1/billing/verify`, `/v1/me` (mỗi nhóm có bucket riêng; tính cả mọi install id của IP đó; > 0) |
| `WEATHER_CACHE_MAX_ENTRIES` | không | `5000` | Số entry tối đa của cache thời tiết; đầy → bỏ key không dùng quá TTL rồi LRU (> 0) |
| `GOOGLE_PLAY_PACKAGE` | không (bắt buộc cặp với service account) | — | Package name Android dùng cho Play Developer API. Phải đặt cùng `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, nếu không khởi động lỗi |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | không (bắt buộc cặp với package) | — | Secret: JSON service account Google Play. Không bao giờ được log |
| `PLAY_REQUERY_TTL_SECS` | không | `21600` | Số giây tối thiểu giữa hai lần truy vấn lại Play cho một subscription (`/v1/me`). Phải > 0; `0` → lỗi khởi động (`positive integer (seconds)`) |

Hằng giới hạn (trong code, không phải env):

| Hằng | Giá trị | Nơi dùng |
|---|---|---|
| `VERIFY_RATE_LIMIT_PER_MIN` | 10 request/phút/install | `POST /v1/billing/verify` (`billing/mod.rs`) |
| `ME_RATE_LIMIT_PER_MIN` | 60 request/phút/install | `GET /v1/me` (`billing/mod.rs`) |
| `REQUERY_FAILURE_BACKOFF` | 300 giây | Backoff truy vấn Play lại theo token (`billing/play.rs`) |
| `ME_REQUERY_DEADLINE` | 3 giây | Deadline truy vấn Play trong `/v1/me` (`me.rs`) |

Cả hai route billing dùng `RATE_LIMIT_IP_PER_MIN` làm trần theo IP, độc lập với budget weather.

Nguồn sự thật: `src/config.rs`.

Các biến billing/FCM dùng ở các layer sau. Danh sách đầy đủ ở `SPECIFICATIONS.md` R-70.

> Backend gọi One Call 3.0 + Air Pollution thật (timeout 8 s mỗi call, song song). Fixture OWM chỉ còn là test double cho test/CI, không chạy được qua env.

## Tải dữ liệu GeoNames

File `cities15000` (vài MB) không commit (decision #3). Cần `curl` + `unzip`:

```sh
sh crates/api/scripts/fetch-geonames.sh            # → crates/api/data/cities15000.txt (git-ignored)
```

Dữ liệu thành phố: [GeoNames](https://www.geonames.org/), giấy phép CC-BY 4.0.

## Chạy local

Chạy từ root repo, trong Git Bash / shell POSIX (cú pháp `BIẾN=giá_trị lệnh`). Cần `OWM_API_KEY` (chạy trực tiếp cargo thì phải tự set):

```sh
GEONAMES_PATH=crates/api/data/cities15000.txt OWM_API_KEY=<OWM_API_KEY> PORT=8080 \
  cargo run -p weather-api
```

Hoặc `pnpm dev:api` ở root repo (chỉ backend): script tự đọc `OWM_API_KEY` từ `.env.local` ở root nếu shell chưa set — xem `README.md` gốc.

Thử:

```sh
curl http://localhost:8080/healthz
curl "http://localhost:8080/v1/weather?lat=21.03&lon=105.85&lang=vi" -H "X-Install-Id: dev"
curl "http://localhost:8080/v1/geo/search?q=Hanoi"
```

Fixture OWM (dữ liệu mẫu) chỉ dùng làm test double trong test/CI, không chạy được qua env.

## Postgres và migration

Khi cần bật Postgres, thiết lập `DATABASE_URL` cho database riêng rồi chạy migration từ gốc repo trước khi chạy server. Với database local chỉ lắng nghe trên loopback và không có TLS, thêm `?sslmode=disable` vào URL. Với database từ xa, dùng `?sslmode=verify-full` để cả CLI lẫn server xác minh TLS.

```sh
sqlx migrate run --source crates/api/migrations
```

Đặt `TEST_DATABASE_URL` trỏ tới database test đã migration để chạy kiểm tra tích hợp Postgres cùng `cargo test -p weather-api`. CI cấp một dịch vụ Postgres riêng và áp dụng migration trước bước test.

## Docker

Build từ root repo (Dockerfile tự tải GeoNames lúc build, cổng 8080). Khi chạy container phải truyền `OWM_API_KEY`. Dùng `-e OWM_API_KEY` (lấy từ env của shell, đã `export`/`$env:` trước) thay vì ghi giá trị vào dòng lệnh, để key không nằm trong shell history và process list. Hoặc `--env-file <file-key-riêng>` (không commit file đó):

```sh
docker build -f crates/api/Dockerfile -t <tag> .
docker run --rm -e OWM_API_KEY -p 8080:8080 <tag>
```

## Kiểm tra

```sh
cargo fmt --all --check
cargo clippy -p weather-api --all-targets -- -D warnings
cargo test -p weather-api
```
