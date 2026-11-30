# Architecture Decisions Log

## Format

```markdown
### Decision {N}: {Title}
- **Date:** YYYY-MM-DD
- **Context:** {Why this decision was needed}
- **Decision:** {What was decided}
- **Alternatives Considered:** {Other options}
- **Rationale:** {Why this option was chosen}
- **Consequences:** {Trade-offs, follow-up needed}
```

## Decisions

### Decision 1: Fixture weather provider cho demo
- **Date:** 2026-11-29 (user duyệt tại checkpoint Layer 0)
- **Context:** Demo không được chặn bởi OQ#3 (key OWM One Call 3.0).
- **Decision:** `WEATHER_PROVIDER=fixture|owm` (default `fixture`); `FixtureProvider` đọc fixture OWM nhúng sẵn.
- **Ref:** layer-1-task-01

### Decision 2: Env backend mới
- **Date:** 2026-11-29 (user duyệt tại checkpoint Layer 0)
- **Context:** Backend cần cấu hình geo + bind/port + provider; spec R-70 chưa có.
- **Decision:** Thêm `GEONAMES_PATH` (bắt buộc), `WEATHER_PROVIDER`, `BIND_ADDR` (default `0.0.0.0`), `PORT` (default 8080); `WEATHER_CACHE_TTL_SECS` (600, đã có trong R-70). Bổ sung R-70 qua spec delta 1.1.2.
- **Ref:** layer-0-task-01

### Decision 3: GeoNames cities15000 không commit
- **Date:** 2026-11-29 (user duyệt tại checkpoint Layer 0)
- **Context:** File dữ liệu vài MB.
- **Decision:** Tải bằng `crates/api/scripts/fetch-geonames.sh` / Docker build vào `crates/api/data/` (git-ignored); attribution CC-BY 4.0 ở README/About.
- **Ref:** layer-1-task-04

### Decision 4: i18n demo chỉ en + vi
- **Date:** 2026-11-29 (user duyệt tại checkpoint Layer 0)
- **Context:** Rút gọn để demo sớm (Layer 4).
- **Decision:** Demo có copy en + vi; ngôn ngữ khác fallback UI en nhưng `lang` gửi OWM đúng. Đủ 9 ngôn ngữ ở Layer 5.
- **Ref:** layer-1-task-07

### Decision 5: expo-router (file-based)
- **Date:** 2026-11-29 (user duyệt tại checkpoint Layer 0)
- **Context:** Tránh registry điều hướng chung giữa các task song song.
- **Decision:** Mỗi màn = 1 file route trong `apps/mobile/app/` (không tạo `src/app/`).
- **Ref:** layer-0-task-02

### Decision 6: Rate limit khi thiếu X-Install-Id
- **Date:** 2026-11-29 (user duyệt tại checkpoint Layer 0)
- **Context:** Spec không nói; curl/health tool vẫn cần dùng được.
- **Decision:** Thiếu `X-Install-Id` → rate-limit theo IP nguồn (không trả 400). Geo endpoints và `/healthz` không rate-limit.
- **Ref:** layer-1-task-03, API_SPEC G4

### Decision 7: BannerSlot 0 dp trong demo
- **Date:** 2026-11-29 (user duyệt tại checkpoint Layer 0)
- **Context:** R-41: banner chỉ chiếm chỗ sau `onAdLoaded`.
- **Decision:** BannerSlot cao 0 dp trong demo, prop `collapsed` để Phase 3 nối AppLovin.
- **Ref:** layer-2-task-03

### Decision 8: Postgres từ Layer 5
- **Date:** 2026-11-29 (user duyệt tại checkpoint Layer 0)
- **Context:** Demo (Layer 0–4) không cần DB.
- **Decision:** Postgres/sqlx + CI Postgres service thêm ở Layer 5.
- **Ref:** layer-1-task-10, layer-5-task-09

### Decision 9: Demo chạy local
- **Date:** 2026-11-29 (user duyệt tại checkpoint Layer 0)
- **Context:** Nơi deploy backend chưa chốt (OQ#2).
- **Decision:** Demo chạy backend local + dev client; deploy ở bước DevOps.
- **Ref:** graph plan

### Decision 10: Fallback lang = en
- **Date:** 2026-11-29 (user duyệt tại checkpoint Layer 0)
- **Context:** Thiếu/không hỗ trợ `lang`.
- **Decision:** Request thiếu hoặc `lang` ngoài 9 ngôn ngữ → dùng `en`.
- **Ref:** layer-2-task-01, API_SPEC G4

### Decision 11: Geo search chỉ theo tên GeoNames
- **Date:** 2026-11-29 (user duyệt tại checkpoint Layer 0)
- **Context:** layer-1-task-04 AC lệch R-05 (spec-validator F1).
- **Decision:** Search prefix, không phân biệt dấu/hoa thường, CHỈ trên `name` GeoNames (không alternatenames) — theo R-05; bản địa hoá tên TP vẫn chờ OQ#4.
- **Ref:** R-05, API_SPEC §4.3

### Decision 12: Crate nội bộ `publish = false` + cargo-deny allow CDLA-Permissive-2.0
- **Date:** 2026-11-29 (user duyệt khi task-10 escalate)
- **Context:** Job CI security (cargo-deny) fail: webpki-roots license CDLA-Permissive-2.0; path-deps bị coi wildcard.
- **Decision:** `deny.toml` allow `CDLA-Permissive-2.0`, `allow-wildcard-paths = true`; `publish = false` cho crates/api, core, tools.
- **Ref:** layer-1-task-10

### Decision 13: Bỏ chrono
- **Date:** 2026-11-29 (user duyệt)
- **Context:** RUSTSEC-2026-0543 (chrono unmaintained); backend chỉ cần UNIX timestamp.
- **Decision:** Dùng std `SystemTime` qua `weather::provider::unix_now()`; khi cần xử lý ngày giờ phức tạp chọn `jiff`/`time`.
- **Ref:** layer-1-task-10, crates/api

### Decision 14: Geo search tối đa 20 kết quả, không geonameid/vùng
- **Date:** 2026-11-29 (user duyệt tại checkpoint Layer 1)
- **Context:** API_SPEC G2 (layer-1-task-04 đề xuất).
- **Decision:** `/v1/geo/search` trả tối đa 20 thành phố khớp, đông dân nhất trước; không trả `geonameid`/vùng hành chính (thêm sau = field optional, R-10).
- **Ref:** API_SPEC §4.3, G2

### Decision 15: Tên pha trăng tiếng Việt theo thuật ngữ thiên văn
- **Date:** 2026-11-29 (user duyệt)
- **Decision:** Trăng non · Lưỡi liềm đầu tháng · Thượng huyền · Trăng lồi đầu tháng · Trăng tròn · Trăng lồi cuối tháng · Hạ huyền · Lưỡi liềm cuối tháng.
- **Ref:** apps/mobile/src/i18n/locales/vi/astro.json

### Decision 16: Banner riêng khi lỗi server mà vẫn có cache
- **Date:** 2026-11-30 (user duyệt tại checkpoint Layer 2)
- **Context:** Weather store (layer-2-task-07) phân biệt mất mạng (`offline`) và lỗi server 429/5xx (`error`); AC cũ của layer-4-task-01 ghi "mọi lỗi + cache → banner ngoại tuyến" (spec-validator L2 F2).
- **Decision:** Mất mạng + cache → "Ngoại tuyến — cập nhật lúc HH:MM"; lỗi server + cache → copy riêng "Không thể cập nhật — dữ liệu lúc HH:MM" (en: "Couldn't update — data from HH:MM"). Không cache → màn lỗi + "Thử lại".
- **Ref:** R-30, layer-4-task-01

### Decision 17: R-31 tính độ cũ theo `fetched_at` của server
- **Date:** 2026-11-30 (user duyệt)
- **Context:** Bản `stale: true` hiện reset mốc auto-refresh về lúc app nhận → phải chờ đủ chu kỳ dù dữ liệu đã cũ (reviewer L2-T07 MINOR-2).
- **Decision:** "Dữ liệu cũ hơn chu kỳ" tính theo `fetched_at` (giờ server lấy dữ liệu) → bản stale được thử lại sớm khi upstream hồi phục.
- **Ref:** R-31, layer-4-task-01

### Decision 18: SegmentedControl dùng ô chạm 44 dp thay cho hitSlop; ô không bắt buộc bằng nhau
- **Date:** 2026-11-30 (mặc định đề xuất tại checkpoint Layer 2, user không phản đối)
- **Context:** RN `hitSlop` không vượt bounds của parent trên Android → không đạt 44 dp như design-spec §4.9/§5 mô tả (layer-2-task-04).
- **Decision:** Mỗi ô tự cao 44 dp, track 32/36 vẽ phía sau (margin âm); design-spec cập nhật cho khớp. Full-width ("Giao diện", Onboarding): ô rộng theo nhãn + chia phần dư, không bắt buộc bằng nhau.
- **Ref:** design-spec §4.9, §5, layer-2-task-04

### Decision 19: Timeout reverse geocode gộp vào layer-3-task-07
- **Date:** 2026-11-30 (mặc định đề xuất, user không phản đối)
- **Context:** `reverseGeocodeAsync` không timeout → `refreshGpsLocation` có thể treo (spec-validator L2 F3).
- **Decision:** Thêm AC vào layer-3-task-07 (task đầu tiên nối GPS vào UI): timeout có tên, hết giờ lưu toạ độ với `name: null`.
- **Ref:** layer-3-task-07, apps/mobile/src/locations/gps.ts

### Decision 20: Task chống lạm dụng trước khi bật OWM thật
- **Date:** 2026-11-30 (user duyệt)
- **Context:** Install id do client chọn → xoay id né rate limit; cache server + map rate limit không evict (reviewer L2-T01 MINOR-1, spec-validator L2 F4).
- **Decision:** Thêm layer-4-task-04: trần theo IP + giới hạn kích thước cache/map; layer-5-task-01 phụ thuộc task này.
- **Ref:** layer-4-task-04, layer-5-task-01, R-04
