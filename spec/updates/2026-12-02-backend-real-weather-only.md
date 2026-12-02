# Spec Update — 2026-12-02 backend-real-weather-only
**spec_version:** 1.3.1 → 1.4.0 (MINOR)
**Trigger:** feature-update (MODIFY, CR-009)
**Requirements:** SỬA R-70 (Env backend): `WEATHER_PROVIDER` chỉ còn `owm` (mặc định `owm`, `fixture` bị từ chối khi chạy); `OWM_API_KEY` bắt buộc — thiếu thì server không khởi động. Không đổi R-02/R-03 (contract `/v1/weather` giữ nguyên). Decision 1 superseded bởi decision #57.
**Ảnh hưởng:** backend `config`/`provider` (khởi động), `scripts/dev.mjs` (`pnpm dev`), `Dockerfile`, `.github/workflows/ci.yml`; test config. Fixture OWM chỉ còn là test double.
