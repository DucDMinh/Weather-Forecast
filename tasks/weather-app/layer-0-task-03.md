# Task 03: Hợp đồng API `docs/API_SPEC.md` (payload chuẩn hoá /v1/weather, geo, lỗi)

## Layer
0

## Type
build (initial)

## Requirements
R-02, R-03 (`stale`), R-05, R-06 (header `X-Install-Id`), R-10

## OQ Gate
none

## Description
Viết hợp đồng API dùng chung cho backend và app **trước** khi 2 bên code song song: query/validation, schema JSON chuẩn hoá (đơn vị metric) từng field mà R-21, R-26, R-27 dùng, field optional, mã lỗi, header, và 1 ví dụ JSON đầy đủ. Đây là nguồn sự thật để L1 backend (normalizer) và L1 mobile (TS types + fixture) khớp nhau.

## Dependencies
- none (docs-only, độc lập scaffold)

## Acceptance Criteria
- [ ] `GET /healthz`, `GET /v1/weather?lat&lon&lang`, `GET /v1/geo/countries`, `GET /v1/geo/cities?country=XX`, `GET /v1/geo/search?q=` có: params + ràng buộc (lat −90..90, lon −180..180), response, mã lỗi
- [ ] Schema weather liệt kê đủ: `current` (dt, temp, feels_like, humidity, uvi, visibility, dew_point, clouds, pressure, wind_speed/deg/gust, weather[{id, main, description, icon}]), `minutely[]`, `hourly[48]` (+ pop, rain/snow 1h, wind_gust…), `daily[8]` (summary, temp morn/day/eve/night/min/max, feels_like theo buổi, pop, rain, snow, uvi, humidity, dew_point, wind_speed/deg/gust, pressure, clouds, sunrise/sunset, moonrise/moonset/moon_phase), `alerts[]`, `air` (aqi 1–5, pm2_5, pm10, o3, no2) | `null`, `timezone`, `timezone_offset`, `stale`, thời điểm dữ liệu
- [ ] Ghi rõ đơn vị metric (°C, m/s, hPa, m, mm) — app tự convert; mọi field response mới optional (R-10)
- [ ] Ghi map `lang` → OWM (`zh` → `zh_cn`) và quy tắc cache/stale (R-03) + 503 codes
- [ ] Đối chiếu: mọi chỉ số trong design-spec S2/S8/S9 đều có field tương ứng (bảng trace ở cuối file)

## Verify
- skip, docs-only (không có code để verify); reviewer đối chiếu nội dung với spec/design-spec

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed

## Files to Create/Modify
- `docs/API_SPEC.md`

## Notes
- Doc as-built ban đầu = intent của contract; khi code đổi contract phải reconcile file này (Doc Impact).
- Không ghi giá trị key/URL thật.
