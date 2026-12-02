# Task 01: Backend chỉ chạy OWM thật — gỡ `fixture` khỏi runtime, giữ làm test double (CR-009)

## Type
feature (MODIFY) — đổi cấu hình khởi động backend; KHÔNG đổi API contract `/v1/weather`.

## Classification / Risk
- Work item type: FEATURE · Change type: MODIFY (spec 1.4.0, decision #57)
- Scope: backend `crates/api` + `.github/workflows/ci.yml` + `crates/api/Dockerfile`
- Review level expected: STRICT (config khởi động + xử lý secret `OWM_API_KEY`)
- Blast radius: mọi cách chạy backend (dev, Docker, CI, test). Không đụng app mobile, không đụng `scripts/dev.mjs`/README (task 02).
- Doc impact: `SPECIFICATIONS.md`, `.context/decisions.md` (#57) đã cập nhật ở session chính. `docs/API_SPEC.md` không đổi (contract giữ nguyên) → ghi `no doc impact`. Doc README/DEMO do task 02.
- Decision impact: decision #57 (đã ghi)

## Phase
1

## Bối cảnh / root cause
`WEATHER_PROVIDER` mặc định `fixture` → `FixtureProvider` chọn kịch bản mẫu theo hash toạ độ (`crates/api/src/weather/provider.rs:146-151`); Cầu Giấy rơi vào `onecall_overcast.json` (`temp -0.5`) → app hiện `0°`. Hướng xử lý do user chốt: backend luôn lấy thời tiết thật.

## Yêu cầu (thiết kế đã chốt, KHÔNG tự đổi)
1. `OWM_API_KEY` **bắt buộc**: thiếu/rỗng/chỉ khoảng trắng → `Config::from_lookup` trả `ConfigError::Missing("OWM_API_KEY")` (server không khởi động, lỗi nêu đúng tên biến). `Config.owm_api_key` thành `OwmApiKey` (không còn `Option`). Hiện tại: `crates/api/src/config.rs` ~dòng 150-162.
2. `WEATHER_PROVIDER` **tuỳ chọn**, chỉ chấp nhận `owm` (mặc định = `owm`). Giá trị khác (kể cả `fixture`) → `ConfigError::Invalid { var: "WEATHER_PROVIDER", expected: "owm" ... }`. Chuỗi rỗng/khoảng trắng: giữ hành vi hiện tại của `lookup` (Invalid) và có test.
3. Bỏ `WeatherProviderKind` và field `Config.weather_provider` (không còn ý nghĩa). `provider_from_env` → chỉ dựng `OwmProvider` từ key (đổi tên hợp lý, vd `owm_provider`; cập nhật `crates/api/src/weather/mod.rs:19`). Bỏ `ProviderInitError::OwmApiKeyMissing` nếu không còn dùng.
4. **Giữ** `FixtureProvider` (+ `crates/api/fixtures/owm/*`) làm **test double**: vẫn `pub` để integration test dùng trực tiếp, nhưng KHÔNG còn đường chọn nó qua env khi chạy binary. Cập nhật doc-comment đầu `provider.rs` (không còn "demo without an OWM key") và doc của `FixtureProvider`.
5. Test cần cập nhật (hiện dùng `WEATHER_PROVIDER=fixture` hoặc `provider_from_env(Fixture, None)`):
   - `crates/api/tests/db_migrate.rs:14`, `crates/api/tests/me_api.rs:25`: bỏ `WEATHER_PROVIDER=fixture` khỏi lookup, thêm `OWM_API_KEY` giả (vd `"test-key"`) để `Config::from_lookup` vẫn thành công.
   - `crates/api/tests/weather_normalize.rs:5,8,252`: dùng `FixtureProvider::new()` trực tiếp (không qua `provider_from_env`/`WeatherProviderKind`).
   - Test unit trong `config.rs` (default fixture ~dòng 240, owm ~249) và `provider.rs` (`owm_kind_*`, `fixture_kind_*`) viết lại theo hành vi mới.
6. **Test mới bắt buộc** (trong `config.rs`): (a) thiếu `OWM_API_KEY` → `Missing("OWM_API_KEY")`; (b) key rỗng/khoảng trắng → `Missing`; (c) có key, không set `WEATHER_PROVIDER` → OK; (d) `WEATHER_PROVIDER=owm` + key → OK; (e) `WEATHER_PROVIDER=fixture` → `Invalid`; (f) giá trị lạ → `Invalid`. Thông báo lỗi nêu đúng tên biến và KHÔNG chứa giá trị key.
7. `crates/api/Dockerfile:30`: bỏ dòng `WEATHER_PROVIDER=fixture \`. Image không được set mặc định `fixture`; `OWM_API_KEY` truyền khi `docker run` (không bake vào image).
8. `.github/workflows/ci.yml:41`: bỏ `WEATHER_PROVIDER: fixture`. CI vẫn không có secret: test dùng `FixtureProvider` trực tiếp + `OWM_API_KEY` giả qua lookup trong test. Sửa comment đầu file (dòng 3) cho đúng thực tế. Không thêm secret vào CI.
9. Không log/in giá trị `OWM_API_KEY` ở bất kỳ đâu (kiểm `Debug` của `OwmApiKey` đã che chưa; giữ nguyên nếu đã che).

## Acceptance Criteria
- [ ] Thiếu `OWM_API_KEY` → lỗi khởi động nêu `OWM_API_KEY`; không panic, không lộ giá trị.
- [ ] `WEATHER_PROVIDER=fixture` (hoặc giá trị lạ) → `ConfigError::Invalid`; không set → dùng OWM.
- [ ] Không còn `WeatherProviderKind` / `Config.weather_provider`; `provider_from_env` cũ không còn nhánh Fixture.
- [ ] `FixtureProvider` vẫn dùng được trực tiếp trong test; 5 bộ integration test (`db_migrate`, `me_api`, `weather_api`, `weather_normalize`, `weather_ratelimit`) PASS.
- [ ] `Dockerfile` và `ci.yml` không còn `WEATHER_PROVIDER=fixture`; CI không có secret mới.
- [ ] `cargo fmt --all --check`, `cargo clippy -p weather-api --all-targets -- -D warnings`, `cargo test -p weather-api` PASS (test cần Postgres: dùng `TEST_DATABASE_URL` nếu có; không có thì ghi rõ test nào skip và vì sao).
- [ ] Không đổi `docs/API_SPEC.md`, không đổi contract trong `crates/api/src/weather/routes.rs`.

## Files được phép sửa (manifest)
`crates/api/src/config.rs`, `crates/api/src/weather/mod.rs`, `crates/api/src/weather/provider.rs`, `crates/api/src/main.rs` / `lib.rs` (chỉ nếu cần), `crates/api/tests/{db_migrate,me_api,weather_normalize}.rs` (+ test khác nếu compile lỗi), `crates/api/Dockerfile`, `.github/workflows/ci.yml`.
KHÔNG sửa: `scripts/dev.mjs`, README / `docs/*`, `SPECIFICATIONS.md`, `.context/*`, `apps/mobile/*`, fixture JSON. KHÔNG đọc nội dung `.env.local` (chứa key thật).

## Verification summary
- `cargo fmt --all --check` → PASS (exit 0; rustfmt chạy trên đúng các file đã sửa trước đó).
- `cargo clippy -p weather-api --all-targets -- -D warnings` → PASS (exit 0).
- `cargo test -p weather-api` → PASS, 0 failed: unit 48; `db_migrate` 3; `geo_api` 7; `healthz` 1; `installs_repo` 4; `me_api` 7; `owm_provider` 9; `owm_route` 4; `owm_secrecy` 1; `ratelimit` 7; `weather_api` 9; `weather_normalize` 8; `weather_ratelimit` 3. Trong đó 9 config test mới/viết lại gồm các case (a)-(f).
- Case DB (Postgres) không chạy vì không có `TEST_DATABASE_URL`: các test DB-backed return sớm, không được thực thi. Residual risk: chưa kiểm `DATABASE_URL` + migration path với Postgres thật.
- Smoke binary (không bind cổng): `WEATHER_PROVIDER=fixture` → `Invalid WEATHER_PROVIDER expected owm`, exit 1; `OWM_API_KEY` rỗng → `missing required env var OWM_API_KEY`, exit 1. Không in giá trị key.
- Không gọi OWM thật; test dùng key giả `test-key` / `test-key-value`; không đọc `.env.local`.
- Deviation (xem Builder summary): `src/weather/cache.rs` test block, `tests/healthz.rs`, `tests/geo_api.rs`, `tests/db_migrate.rs` (bỏ nhánh `/v1/weather`), `tests/weather_api.rs` + `tests/weather_ratelimit.rs` (dùng seam `app_with_weather_provider`), `src/lib.rs` + `src/weather/mod.rs` (thêm seam `router_with_provider` / `app_with_weather_provider`).
- `docs/API_SPEC.md`, `routes.rs` không đổi. `no doc impact`.

## Repro Verification
- Original repro: backend mặc định (fixture) + GPS ~21.03,105.78 → `/v1/weather` trả kịch bản overcast (`current.temp -0.5`) → app `0°`.
- Expected: backend không còn chế độ fixture khi chạy; nhiệt độ lấy từ OWM thật.
- Actual before fix: `WEATHER_PROVIDER` mặc định `fixture` (config.rs `None | Some("fixture")`); server trả `-0.5` cho 21.0286,105.7836 và 21.0369,105.7907 (session chính đã gọi API 2026-12-02).
- Actual after fix: cấu hình không còn đường fixture (`WEATHER_PROVIDER` không set → OWM; `fixture`/lạ → `ConfigError::Invalid`; thiếu/rỗng `OWM_API_KEY` → `Missing`). Kiểm LIVE 2026-12-02 ~10:00 (+07) sau khi user chạy `pnpm dev:api` với key thật: `GET /v1/weather?lat=21.0286&lon=105.7836&lang=vi` → HTTP 200, `current.temp 23.03`, `feels_like 23.63`, `weather Clouds`; `21.03,105.79` → `23.04` / `Clouds`. Không còn `-0.5` (fixture overcast) và không còn `31.5` (fixture sun_alerts).
- Evidence: config tests (a)-(f) PASS (`crates/api/src/config.rs`); smoke binary fixture/no-key → exit 1 đúng thông báo; live API như trên (weather-api.exe PID 20404 do cargo PID 11724 khởi động 09:54-09:55, đây là bản mới); reviewer STRICT PASS.
- Status: PASS (live OWM xác nhận 2026-12-02; test Postgres chưa chạy local → CI job `api`)
