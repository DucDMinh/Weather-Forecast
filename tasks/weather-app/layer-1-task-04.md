# Task 04: Geo: nạp GeoNames `cities15000` + `/v1/geo/countries|cities|search`

## Layer
1

## Type
build (initial)

## Requirements
R-05, R-10 (`not_found`)

## OQ Gate
none

## Description
Nạp file GeoNames `cities15000` lúc khởi động (đường dẫn `GEONAMES_PATH`) thành index: quốc gia → thành phố (sắp theo dân số giảm dần), và chỉ mục tìm theo prefix tên đã fold dấu + lowercase. 3 endpoint geo trong `geo::router()`. Script tải data + Dockerfile copy data vào image.

## Dependencies
- layer-0-task-01 (stub `geo/*`, router đã mount, Dockerfile)

## Acceptance Criteria
- [ ] Test với fixture nhỏ `tests/fixtures/cities_sample.txt` (format GeoNames tab-separated)
- [ ] `GET /v1/geo/countries` → danh sách mã ISO có thành phố
- [ ] `GET /v1/geo/cities?country=VN` → (name, lat, lon, population) giảm dần theo dân số; `country=ZZ` → 404 `not_found`
- [ ] `GET /v1/geo/search` theo prefix, không phân biệt dấu/hoa thường, CHỈ trên `name` GeoNames (không alternatenames — R-05, API_SPEC §4.3, decisions #11): `q=HA` / `q=hà` / `q=han` → `Hanoi`, `q=sao` → `São Paulo`; `q=ha noi` KHÔNG khớp `Hanoi` — test pass
- [ ] Chốt G2 (giới hạn số kết quả search + field region/id) và cập nhật `docs/API_SPEC.md` §4.3 + §7
- [ ] Thiếu/sai `q`, `country` → 400 `invalid_params`
- [ ] `crates/api/scripts/fetch-geonames.sh` tải + giải nén `cities15000` vào `crates/api/data/` (git-ignored); Dockerfile đưa file vào image

## Verify
- `cargo check -p weather-api --all-targets` (api_typecheck)
- `cargo fmt --all --check && cargo clippy -p weather-api --all-targets -- -D warnings` (api_lint)
- `cargo test -p weather-api` (phần cargo của test_command)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed

## Files to Create/Modify
- `crates/api/src/geo/index.rs`
- `crates/api/src/geo/mod.rs`
- `crates/api/tests/geo_api.rs`
- `crates/api/tests/fixtures/cities_sample.txt`
- `crates/api/scripts/fetch-geonames.sh`
- `crates/api/Dockerfile`
- `.gitignore`
- `docs/API_SPEC.md` (chỉ §4.3 + G2 trong §7)

## Notes
- **Quyết định cần user duyệt:** không commit `cities15000.txt` (~vài MB) — tải bằng script/Docker build; attribution GeoNames CC-BY 4.0 ghi ở README/About.
- Tên thành phố = tên GeoNames (OQ#4 bản địa hoá chưa chốt).
