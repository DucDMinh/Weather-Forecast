# Spec Update — 2026-11-29 r70-backend-env
**spec_version:** 1.1.1 → 1.1.2 (PATCH)
**Trigger:** initial-build (spec delta giữa build — user duyệt tại checkpoint Layer 0, work item `start/weather-app`)
**Requirements:**
- SỬA: R-70 dòng "Env backend" — bổ sung `GEONAMES_PATH` (bắt buộc — đường dẫn file GeoNames `cities15000`), `WEATHER_PROVIDER` (`fixture`|`owm`, mặc định `fixture`), `BIND_ADDR` (mặc định `0.0.0.0`), `PORT` (mặc định `8080`).
- Không thêm/xoá requirement; không đổi behavior user-facing.
**Lý do:** backend skeleton layer-0-task-01 cần các env này. Quyết định: `.context/decisions.md` #2 (env backend mới), #1 (fixture weather provider cho demo).
**Ảnh hưởng:** `crates/api` — đọc cấu hình lúc khởi động (bind/port, nguồn GeoNames, chọn provider thời tiết). Test: khởi động backend với env mặc định / thiếu `GEONAMES_PATH`; chọn provider `fixture` vs `owm`.
**Scope sinh:** — (giữa initial build; `spec/test-scope/current.json` sinh ở bước 5h sau layer cuối, sẽ bao gồm R-70 cập nhật)
