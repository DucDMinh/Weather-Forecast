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

## Verification Summary (2026-11-29)
- Doc-only: 5 JSON block `JSON.parse` OK (builder); reviewer kiểm tay (guard chặn node). AC field coverage đủ; error table khớp `crates/api/src/error.rs` (R-10).
- Review: STRICT round 1 FAIL (M1 ví dụ search `q=ha noi` → Hà Nội trái R-05/OQ#4) → fix → round 2 PASS. Commit fcf5472.

## Residual Risk
- Gaps mở trong API_SPEC §7: G1 (HTTP 500 không code), G2 (limit search/region — chủ: layer-1-task-04), G3 (map OWM 401, chờ OQ#3), G4 ([plan] items chờ user duyệt), G5 (`Retry-After`), G6 (casing snake_case vs camelCase `/v1/me` — layer-11-task-01).
- `layer-1-task-04` AC hiện yêu cầu `q=ha noi`/`q=HÀ` → "Hà Nội" — mâu thuẫn API_SPEC §4.3 (spec-validator F1) → cần chốt trước Layer 1.
