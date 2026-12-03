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

### Decision 1: Fixture weather provider cho demo — **SUPERSEDED bởi Decision 57 (2026-12-02)**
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

### Decision 21: Jest dùng bản CommonJS của lucide-react-native thay vì transform ESM
- **Date:** 2026-11-30 (reviewer L3-T01 chấp nhận, user duyệt wave 1)
- **Context:** AC5 L3-T01 yêu cầu Jest render icon lucide thật; transform bản ESM (~5k file icon) làm suite cold cache 187 s thay vì ~25 s, phá AC6.
- **Decision:** `jest.config.js` map `^lucide-react-native$` và `^lucide-react-native/icons/(.*)$` sang `dist/cjs` của package (+ `testTimeout: 15000` cho cold cache). Icon thật vẫn render, không cần `jest.mock`.
- **Ref:** layer-3-task-01, apps/mobile/jest.config.js

### Decision 22: Khối AQI — ngưỡng màu theo bảng OWM, ẩn khi aqi ngoài 1–5
- **Date:** 2026-11-30 (reviewer L3-T03 chấp nhận, user duyệt wave 1)
- **Context:** design-spec §4.17 không quy định ngưỡng màu từng chất; spec chỉ nói ẩn khi `air: null`.
- **Decision:** Ngưỡng thanh chất theo bảng OWM Air Pollution (PM2.5 10/25/50/75; PM10 20/50/100/200; O₃ 60/100/140/180; NO₂ 40/70/150/200, cận dưới `>=`). Ẩn cả khối (kèm header) khi `air` null hoặc `aqi` thiếu/ngoài 1–5. Mức UV tính trên số đã làm tròn. Màu AQI mức 4–5 vẫn là ĐX chưa duyệt.
- **Ref:** layer-3-task-03, design-spec §4.17, §8

### Decision 23: La bàn gió và pha trăng
- **Date:** 2026-11-30 (reviewer L3-T04 chấp nhận, user duyệt wave 2)
- **Decision:** Kim la bàn bất đối xứng, đầu chỉ hướng gió THỔI TỪ (quy ước khí tượng, khớp "Hướng {deg}° · {tên}"). Tên pha trăng làm tròn về 1/8 gần nhất (`Math.round(phase*8) % 8`). Glyph trăng vẽ theo bán cầu Bắc. Ngoài giờ mọc–lặn ẩn chấm + cung đã đi, giữ cung nét đứt.
- **Ref:** layer-3-task-04, decisions #15

### Decision 24: Màn chi tiết theo ngày (S9) — tab đầu "Hôm nay", summary chỉ tiếng Anh
- **Date:** 2026-11-30 (reviewer L3-T06 chấp nhận, user duyệt wave 2; tab 0 cần design xác nhận)
- **Decision:** Tab 0 hiện "Hôm nay"/"Today" (khớp hàng đầu DailyList ở Home) thay vì thứ + ngày. `summary` của OWM chỉ hiện khi ngôn ngữ app đã resolve = en. DetailRow tách ra `src/ui/DetailRow.tsx` dùng chung Home + S9.
- **Ref:** layer-3-task-06, design-spec S9

### Decision 25: Màn Vị trí (S4) — sắp xếp bằng nút, xoá cache sau cửa sổ hoàn tác
- **Date:** 2026-11-30 (reviewer L3-T07 chấp nhận, user duyệt wave 3)
- **Decision:** Sắp xếp bằng nút Lên/Xuống (AC cho phép, dễ truy cập hơn kéo). Xoá vị trí chỉ dọn cache thời tiết khi lần xoá thành chính thức (hết 5 s / lần xoá khác / rời màn); Hoàn tác giữ cache. Nút xoá chưa dùng `status.danger` vì `IconButton` chưa có prop màu (lệch design-spec S4a, chờ task thêm prop).
- **Ref:** layer-3-task-07, design-spec S4a

### Decision 26: Cài đặt — nhãn tự làm mới, một nơi áp ngôn ngữ
- **Date:** 2026-11-30 (reviewer L3-T09/T10 chấp nhận, user duyệt wave 3–4)
- **Decision:** Hàng "Tự động làm mới" hiện nhãn lựa chọn ("1 giờ") thay vì "Mỗi giờ" của mockup (không thêm key). Ngôn ngữ chỉ được áp ở root (`useAppLanguage`, cả khi "Tự động" theo máy lúc AppState active); SettingsScreen chỉ gọi `setLanguage`.
- **Ref:** layer-3-task-09, layer-3-task-10

### Decision 27: Cổng khởi động ở `(drawer)/_layout`, xoá `app/index.tsx`
- **Date:** 2026-11-30 (reviewer L3-T10 chấp nhận, user duyệt wave 4)
- **Context:** `app/index.tsx` và `app/(drawer)/index.tsx` cùng resolve `/` → redirect về Home tự lặp.
- **Decision:** Xoá `app/index.tsx`; gate `<Redirect>` (onboarding → add-location → Home) đặt ở `(drawer)/_layout.tsx`, chạy sau khi settings + locations store hydrate. Gate chỉ phủ `/` — deep link thẳng vào màn khác bỏ qua onboarding (residual). Header drawer "{vị trí} · {nhiệt độ}" hoãn sang layer-4-task-01; header mặc định 'Home' là tạm.
- **Ref:** layer-3-task-10

### Decision 28: Đọc storage lỗi → hydrate mặc định (residual m6 chấp nhận)
- **Date:** 2026-11-30 (user chọn "ghi residual")
- **Context:** zustand 5.1.0 không set `hasHydrated` khi đọc lỗi → màn trắng vĩnh viễn (reviewer L3-T10 M1).
- **Decision:** `createSafeJSONStorage`: đọc lỗi (AsyncStorage reject / JSON hỏng) → `console.warn` + coi như không có dữ liệu. **Residual chấp nhận:** lỗi đọc thoáng qua → app mở mặc định, lần ghi đầu (GPS refresh lúc mở app) đè dữ liệu cũ → có thể mất danh sách vị trí. Xử lý sau nếu gặp thực tế.
- **Ref:** layer-3-task-10, apps/mobile/src/storage/safeJsonStorage.ts
- **Cập nhật Layer 5 (2026-12-01, task 06) — ĐÃ THAY bởi decision #45:** App vẫn mở khi bộ nhớ đọc lỗi. Chặn ghi và xoá khóa bị lỗi cho tới khi đọc lại và nạp xong dữ liệu. Thử đọc lại khi app trở về foreground. Khi khôi phục, ưu tiên dữ liệu đã lưu nếu trùng dữ liệu trong phiên lỗi. Tạm hoãn giới hạn cache thời tiết khi chưa đọc được danh sách vị trí đã lưu.

### Decision 29: Helper định dạng dùng chung nằm ở `@/weather/format`
- **Date:** 2026-11-30 (user yêu cầu tại checkpoint wave 2)
- **Decision:** Helper thuần dùng ≥2 nơi (compassPoint, formatHourLabel, popPercent, locationWeekday, formatShortDate, uvLevel, formatWindSpeed, formatDegrees) đặt ở `src/weather/format.ts`; component dùng chung ở `src/ui/`. Helper chỉ 1 nơi dùng giữ tại component.
- **Ref:** layer-3-task-11

### Decision 30: Chưa có vị trí → Home hiện S11, không ép sang S5
- **Date:** 2026-11-30 (user duyệt checkpoint Layer 3, Q1)
- **Context:** Gate L3-T10 redirect `/add-location` khi chưa có vị trí; Back ở S5 gọi `replace('/')` → bị redirect lại S5 → kẹt, không vào được drawer/Cài đặt (spec-validator L3 G2).
- **Decision:** Đúng design S11: khi chưa có vị trí, Home hiện trạng thái S11 (StateView + "CHỌN THÀNH PHỐ"), drawer/Cài đặt vẫn dùng được; gate không redirect sang add-location nữa.
- **Ref:** layer-4-task-01, design-spec S11

### Decision 31: Chạm hàng ngày ở Home mở S9 đúng ngày
- **Date:** 2026-11-30 (user duyệt, Q2)
- **Decision:** DailyRow bấm được → `/daily?day={index}`; S9 đã hỗ trợ tham số `day`.
- **Ref:** layer-4-task-01, design-spec S9

### Decision 32: Số thập phân theo locale làm sau demo
- **Date:** 2026-11-30 (user duyệt, Q3)
- **Decision:** Demo chấp nhận "4.2"; định dạng số theo ngôn ngữ app (vi "4,2") làm ở layer-5-task-02.
- **Ref:** layer-5-task-02

### Decision 33: Deep link bỏ qua onboarding — chấp nhận tạm
- **Date:** 2026-11-30 (user duyệt, Q4)
- **Decision:** Gate chỉ phủ `/`; chưa có deep link thật nên chấp nhận. Khi có deep link từ push (layer-13-task-04), mọi route phải qua gate.
- **Ref:** layer-4-task-02, layer-13-task-04

### Decision 34: Hoãn card xem trước thời tiết ở Onboarding bước °C/°F (S1c)
- **Date:** 2026-11-30 (user: "hoãn m1")
- **Context:** design-spec S1c có card xem trước (tên vị trí, nhiệt độ, cảm giác thực); AC L4-T02 không yêu cầu; card cần gọi API thời tiết từ onboarding (reviewer L4-T02 m1).
- **Decision:** Hoãn, chưa gán task. Key `onboarding:units.preview` giữ lại chưa dùng. Làm lại khi user mở change request.
- **Ref:** layer-4-task-02, design-spec S1c

### Decision 35: Replan 2 lane cho team 2 người fullstack
- **Date:** 2026-11-30 (user duyệt đề xuất `graph`)
- **Context:** Kế hoạch cũ (16 layer) thiên về 1 người làm: nhiều layer chỉ 1 task, chuỗi phụ thuộc theo tầng kỹ thuật. Team = 2 người, cả hai fullstack (Rust + mobile).
- **Decision:** Phần còn lại chia lại thành Layer 4–14 (tổng 15 layer, 0–14). Mỗi layer có 2 lane A/B độc lập, không chung file. Chia theo lát dọc tính năng. Thứ tự: core hoàn chỉnh (L4–L5) → nền móng không chặn OQ (L6) → ads ∥ billing (L7–L11) → push (L11–L13) → release (L14). Lane A: billing/VIP end-to-end + push server + audit/store listing. Lane B: ads/analytics + push client + AAB. Dependency trong cùng layer bị cấm (dispatcher chạy song song mọi task của layer), nên bước phụ thuộc được gộp task hoặc dời layer. Q1: gộp cũ L10-T01 + L11-T01 → layer-7-task-01; mọi native deps → layer-7-task-03; G8 → layer-5-task-02; G6 → layer-10-task-01; G7 → layer-13-task-02. Q2: task chỉ mang gate theo layer (layer-7-task-02, layer-11-task-02/03, layer-12-task-01, layer-12-task-03) chạy trước khi OQ chốt, gate cứng giữ nguyên. Q3: lane bị gate chặn → đóng layer một phần, lane kia đi tiếp. Q4: OQ#9 còn mở, phải chốt trước layer-8-task-01. Q5: sinh lại task file theo số mới (Layer 4 giữ số file 03/04/05). Q6: người cố định theo lane. Q7: không gộp L6 vào L5.
- **Lưu ý ID:** Ref task trong Decision ≤ 34 dùng số cũ. Theo số mới: G8 (decision #32) ở layer-5-task-02; G7 (decision #33) ở layer-13-task-02. Bảng ánh xạ đầy đủ ở `docs/diagrams/layer-plan.md` §3.
- **Ref:** `docs/diagrams/layer-plan.md`

### Decision 36: OQ#3 đóng — key OWM One Call 3.0 hoạt động
- **Date:** 2026-12-01 (user duyệt)
- **Context:** OQ#3 chặn provider thật (layer-5-task-01). Key ở `.env.local` gốc repo (`OWM_API_KEY`, gitignored) ngày 2026-11-30 trả 401.
- **Decision:** Thử lại 2026-12-01: One Call 3.0, Air Pollution, Geocoding, `/data/2.5/weather` đều HTTP 200 → OQ#3 đóng về kỹ thuật. Response One Call tại Hà Nội **không có `minutely`** (có `current`, `hourly` 48, `daily` 8; `alerts` vắng khi không có cảnh báo) → provider/normalize ở layer-5-task-01 phải chịu `minutely`/`alerts` vắng. Quota One Call by Call (mặc định 1.000 lượt/ngày miễn phí) user tự kiểm ở trang OWM.
- **Ref:** layer-5-task-01, SPECIFICATIONS OQ#3

### Decision 37: Mặc định chống lạm dụng backend — 300 request/phút/IP, 5000 entry cache
- **Date:** 2026-12-01 (user duyệt)
- **Context:** Decision #20 chọn trần theo IP + cap cache nhưng không nêu số; builder layer-4-task-04 đề xuất.
- **Decision:** `RATE_LIMIT_IP_PER_MIN` mặc định 300 (5× bucket install id 60/phút, đủ rộng cho NAT nhà mạng), `WEATHER_CACHE_MAX_ENTRIES` mặc định 5000. Cả hai > 0, đổi qua env. Cache đầy → bỏ key không được hỏi trong 1 TTL rồi LRU; không evict slot đang fetch.
- **Ref:** layer-4-task-04, `docs/API_SPEC.md` §3.2/§3.3

### Decision 38: Chỉ ô tìm ở S4 mở S5 với bàn phím bật sẵn; cache app giới hạn 20 vị trí khi lưu
- **Date:** 2026-12-01 (user duyệt)
- **Decision:** Ô tìm ở S4 mở S5 với `focus=1` (khớp design-spec S4). Nút + (FAB) và nút "chọn thành phố" ở S11 mở S5 không focus. Cache thời tiết app: dọn entry mồ côi sau khi weather + locations hydrate xong (bỏ qua khi đọc locations lỗi); lúc persist giữ tối đa 20 entry, không bao giờ bỏ entry của vị trí đã lưu/GPS. Bộ nhớ trong phiên không giới hạn (chỉ cap khi lưu).
- **Ref:** layer-4-task-05

### Decision 39: Rủi ro reverse proxy / IPv6 của trần IP → task trước deploy
- **Date:** 2026-12-01 (user duyệt)
- **Context:** Trần IP dùng địa chỉ TCP peer (`ConnectInfo`). Sau reverse proxy/LB mọi client chung 1 IP → toàn dịch vụ chỉ còn 300 request/phút. IPv6 xoay địa chỉ trong /64 vượt được trần (reviewer L4-T04 MINOR-1/-2).
- **Decision:** Tạo layer-14-task-04 (lane B, trước DevOps/deploy): IP client từ `X-Forwarded-For` chỉ khi peer thuộc danh sách proxy tin cậy (env), gom IPv6 theo /64. Chưa code tới khi chốt nơi deploy (OQ#2).
- **Ref:** layer-14-task-04, layer-4-task-04

### Decision 40: Checkpoint Layer 4 — spec delta ngay, m6 sửa ở L5, file dài, DEMO bổ sung
- **Date:** 2026-12-01 (user duyệt checkpoint L4, spec-validator L4 = GAPS không HIGH)
- **Decision:** Q1 spec delta R-04 (trần theo IP) + R-70 (env `RATE_LIMIT_IP_PER_MIN`, `WEATHER_CACHE_MAX_ENTRIES`) làm ngay ở close-out L4 → spec 1.1.4. Q3 residual m6 (decision #28) → layer-5-task-06 (lane B): sau đọc lỗi không ghi đè key đó tới khi đọc lại OK. Q4 file > 300 dòng: `AddLocationScreen.tsx` gộp vào layer-5-task-06; `crates/api/tests/weather_api.rs` (322), `weather/cache.rs` (589 gồm unit test) giữ residual. Q5 bổ sung `docs/DEMO.md` (dòng mưa 60', header drawer, focus S5, banner lỗi server, fixture luôn tiếng Anh) trước khi user nghiệm thu. M2: sửa layer-5-task-01 (AC `minutely`/`alerts` vắng, thêm `normalize.rs`/`model.rs` vào Files, bỏ gate OQ#3, note eviction cũ). Card S1c (#34) vẫn hoãn, chưa gán task.
- **Ref:** `.context/review-reports/build-weather-app-layer-4-spec-validation.md`, layer-5-task-01, layer-5-task-06

### Decision 41: Duyệt 4 lệch design G13 + nghiệm thu demo Layer 4
- **Date:** 2026-12-01 (user: "duyệt hết")
- **Decision:** Giữ như code, design-spec cập nhật cho khớp: S9 tab đầu "Hôm nay" (#24); Cài đặt hiện nhãn lựa chọn "1 giờ" (#26); màu AQI mức 4–5 hết ĐX (#22); S4a sắp xếp bằng nút Lên/Xuống + nút xoá `status.danger` (#25, đã sửa ở layer-4-task-05). Checkpoint Layer 4 duyệt → mở Layer 5.
- **Ref:** `docs/DEMO.md` §4, `.context/design-spec.md` S4a, S6, S9, §8

### Decision 42: OWM HTTP 401 → 503 `upstream_unavailable` (đóng gap G3)
- **Date:** 2026-12-01 (user duyệt)
- **Context:** `docs/API_SPEC.md` §7 G3 để mở mapping OWM 401 (key sai/bị thu hồi). Reviewer layer-5-task-01 F2.
- **Decision:** OWM 401 → `ProviderError::Upstream` → route trả 503 `upstream_unavailable` với message cố định; chi tiết (lỗi cấu hình key) chỉ ghi log, đã redact key. Không dùng `quota_exceeded` vì 401 là lỗi cấu hình server, không phải hết quota.
- **Ref:** layer-5-task-01, `docs/API_SPEC.md` §3.2, §7 G3

### Decision 43: Tiếng Bồ Đào Nha = pt-BR
- **Date:** 2026-12-01 (user duyệt)
- **Context:** layer-5-task-03 dịch pt theo giả định pt-BR; chưa có decision (reviewer L5-T03 MINOR 4).
- **Decision:** Bản dịch `pt` theo chuẩn tiếng Bồ Đào Nha Brasil (pt-BR). Mã ngôn ngữ app giữ `pt`; người bản ngữ duyệt ở Layer 14 theo pt-BR.
- **Ref:** layer-5-task-03, `apps/mobile/src/i18n/locales/pt/`

### Decision 44: Tiếng Tây Ban Nha = es-ES
- **Date:** 2026-12-01 (user duyệt)
- **Context:** Bản dịch `es` của layer-5-task-03 trộn es-ES (Añadir, Ajustes, Previsión, Valorar) và es-419 (vd "compraste") — reviewer L5-T03 MINOR 3.
- **Decision:** Bản dịch `es` theo chuẩn Tây Ban Nha (es-ES), xưng "tú". Chuỗi đang lệch es-419 phải chuẩn hoá về es-ES (follow-up); người bản ngữ duyệt ở Layer 14 theo es-ES.
- **Ref:** layer-5-task-03, `apps/mobile/src/i18n/locales/es/`

### Decision 45: Storage đọc lỗi — tách lỗi parse khỏi lỗi I/O; gộp vị trí khi hồi phục
- **Date:** 2026-12-01 (user duyệt, sau reviewer STRICT layer-5-task-06 round 1 FAIL — MAJOR-1)
- **Context:** Bản đầu của layer-5-task-06 chặn ghi mọi key đọc lỗi tới khi đọc lại OK. JSON hỏng thì đọc lại luôn lỗi → key bị khoá vĩnh viễn (onboarding hiện mãi, không lưu được vị trí/GPS, cache thời tiết không cap). Đoạn "Cập nhật Layer 5" thêm vào #28 ghi "dữ liệu đĩa thắng nếu trùng" không đúng hành vi (locations/settings thay cả field).
- **Decision:** (1) Lỗi I/O (AsyncStorage reject): giữ chặn ghi/xoá key đó, thử đọc lại (về foreground). (2) JSON hỏng: chép bản thô sang key phụ `<key>:corrupt:<timestamp>` để giữ dấu vết, coi lần đọc là rỗng thành công → ghi lại bình thường ngay, app tự lành. (3) Khi đọc lại thành công sau lỗi I/O: locations giữ danh sách trên đĩa + thêm các vị trí tạo trong phiên lỗi (không trùng); settings giữ bản đĩa; cache thời tiết gộp theo key, giữ bản mới hơn. Decision này thay đoạn "Cập nhật Layer 5" trong #28.
- **Ref:** layer-5-task-06, `.context/review-reports/build-weather-app-layer-5-task-06-round-1-review.md`, `apps/mobile/src/storage/safeJsonStorage.ts`

### Decision 46: Checkpoint Layer 5 — DEMO cập nhật ngay, 3 task follow-up L6, không spec delta biến thể ngôn ngữ
- **Date:** 2026-12-01 (user, checkpoint L5, spec-validator L5 = GAPS không HIGH)
- **Decision:** M1 cập nhật `docs/DEMO.md` cho Layer 5 trước khi nghiệm thu (chế độ owm, 9 ngôn ngữ, G8, màn 360dp). Tạo task follow-up: layer-6-task-06 (L6-A3, hardening storage trước release), layer-6-task-08 (L6-B4, parity khoá đủ 9 ngôn ngữ). M2 hi lineHeight toàn app (design-spec §0.8): **không** tạo task lúc này — giữ residual, chưa gán. Không làm spec delta pt-BR/es-ES (decision #43/#44 là đủ). Không thêm quy tắc riêng cho code import từ PR ngoài pipeline (xử lý từng lần như lane B L5). Sau nghiệm thu DEMO (không chuỗi nào bị cắt trên màn hẹp): bỏ task rút gọn chuỗi dài 360dp (layer-6-task-07 đã tạo rồi xoá). Card trăng ẩn ô khi trăng không mọc trong ngày → change request backlog CR-001 (MODIFY, xử lý qua `/change`).
- **Ref:** `.context/review-reports/build-weather-app-layer-5-spec-validation.md`, layer-6-task-06/08, `docs/DEMO.md`, `spec/changes/2026-12-01-moon-no-rise-display.md`

### Decision 47: Giữ chặn ghi sau khi hết lượt thử đọc storage
- **Date:** 2026-12-01 (user duyệt cho layer-6/task-06)
- **Decision:** Sau lần đọc đầu, thử đọc lại tối đa ba lần cho mỗi khóa gặp lỗi I/O liên tiếp trong phiên. Nếu hết lượt mà vẫn lỗi, tiếp tục chặn cả ghi lẫn xóa khóa đó để giữ dữ liệu trên đĩa. Phiên mới thử đọc lại từ đầu. Nếu một lần đọc lại thành công, đặt lại số lượt và xử lý hồi phục theo decision #45.
- **Ref:** layer-6-task-06, R-30, R-31, decision #45

### Decision 48: Giờ 12h dùng 1 helper + vị trí buổi theo template i18n (hoàn thiện #29)
- **Date:** 2026-12-01 (user chốt khi resume CR-003, bug `bug-12h-time-format` T01)
- **Context:** `formatTime` hard-code `AM/PM` tiếng Anh, còn `formatHourLabel` tự dựng lại nhãn với `forecast:period.*` và luôn nối buổi phía sau. Hai helper cho hai output: header "2:21 PM" vs dải giờ "3:00 CH" / "3:00 午後" (device test B2).
- **Decision:** (1) `formatTime(unixSeconds, offset, timeFormat, t)` là nơi duy nhất dựng nhãn giờ 12h; buổi lấy từ `forecast:period.am|pm`, ghép theo template `forecast:time12h` = `"{{time}} {{period}}"` (en, vi, es, hi, id, pt, ru) hoặc `"{{period}}{{time}}"` (ja "午後3:00", zh "下午3:00"). (2) Dải giờ Home (T02, user chốt 2026-12-01; **nhãn 2 dòng** theo decision 50) dùng `formatHourStripParts` → `{ hour, period? }`: dòng trên số giờ (key `forecast:hourOnly12h` = `"{{hour}}"`; ja "{{hour}}時", zh "{{hour}}时"; mốc lẻ phút "3:30"), dòng dưới buổi (caption; vi "CH", en "PM", ja "午後"). Key cũ `forecast:hour12h` đã xoá. S8 HourlyDetail giữ dạng đầy đủ và gọi `formatTime` trực tiếp; `formatHourLabel` (pass-through) đã xoá. (3) 24h không đổi ("07:05"); không đổi backend/API. (4) Giữ nguyên giá trị `forecast:period.*` hiện có (vi SA/CH, es "a. m."/"p. m.", ja 午前/午後, zh 上午/下午).
- **Ref:** tasks/bug-12h-time-format/phase-1-task-01.md, tasks/bug-12h-time-format/phase-1-task-02.md, spec/changes/2026-12-01-12h-ampm-inconsistent.md, spec/changes/2026-12-01-hourly-12h-label-overflow.md, `apps/mobile/src/weather/format.ts`, `apps/mobile/src/features/home/HourlyStrip.tsx`, `apps/mobile/src/i18n/locales/*/forecast.json` (keys `time12h`, `hourOnly12h`); redesign vòng 3: decision 50

### Decision 49: Card trăng giữ ô khi trong ngày không có moonrise/moonset — hiện chữ trạng thái (CR-001)
- **Date:** 2026-12-01 (user chốt khi resume CR-001, change `spec/changes/2026-12-01-moon-no-rise-display.md`, task `tasks/feature-moon-no-rise-display/phase-1-task-01.md`)
- **Context:** OWM trả `moonrise`/`moonset` = 0 vào ngày trăng không mọc/không lặn; backend bỏ field (đúng contract `docs/API_SPEC.md` §3.5). Trước đây `SunMoonCard` ẩn ô → card chỉ còn 2 phần, user tưởng là lỗi.
- **Decision:** (1) Card trăng luôn giữ đủ 3 phần "Trăng mọc · pha trăng · Trăng lặn". Thiếu `moonrise` → ô hiện chữ "Không mọc hôm nay" (key `astro:noMoonrise`); thiếu `moonset` → "Không lặn hôm nay" (key `astro:noMoonset`). Chữ dùng `bodyS` `text.secondary`, tối đa rộng 96dp để không đổi chiều cao card. Nhãn a11y ô = "Trăng mọc, Không mọc hôm nay" (đọc đúng trạng thái). (2) Dạng chữ, không dùng "—". 2 key × 9 ngôn ngữ (en es hi id ja pt ru vi zh), parity test PASS. (3) Mặt trời (vùng cực) không đổi: vẫn card "Không có mặt trời mọc/lặn hôm nay". (4) Card trăng vẫn ẩn khi không có cả moonrise, moonset lẫn pha (không có dữ liệu trăng). (5) Không đổi backend/API.
- **Ref:** `spec/changes/2026-12-01-moon-no-rise-display.md`, `tasks/feature-moon-no-rise-display/phase-1-task-01.md`, `apps/mobile/src/features/home/SunMoonCard.tsx` (`MissingStat`, `MoonCard`), `apps/mobile/src/i18n/locales/*/astro.json`, `SPECIFICATIONS.md` R-21, `.context/design-spec.md` §4.18

### Decision 50: Nhãn giờ 12h 2 dòng + hàng ngày 2 tầng (CR-002 / CR-004, redesign vòng 3)
- **Date:** 2026-12-01 (user chốt sau device verify #2 FAIL trên Samsung A51, Expo Go, 360 dp và 411 dp)
- **Context:** Nhãn 12h một dòng vẫn dính hoặc cắt ở ja/hi/vi/ru (`午後4時`, `4 अपराह्न`, "Bây giờ"→"Bây"). Trên Android (RN 0.88) `adjustsFontSizeToFit` KHÔNG co chữ: `numberOfLines={1}` xuống dòng và dòng 2 bị che. `android_hyphenationFrequency` không cứu ru (máy locale vi, không có từ điển ru). Hàng ngày 1 tầng cắt mô tả và lệch cột.
- **Decision:** (1) Dải giờ 12h: dòng trên = số giờ, dòng dưới = buổi (`formatHourStripParts`). Mốc 24h giữ 1 dòng. Khối nhãn 12h cao tối thiểu 2 dòng (`minHeight` = 2 × `label.lineHeight`) để các cột thẳng hàng. Nhãn giờ KHÔNG dùng `numberOfLines` cap hay `adjustsFontSizeToFit`. Bỏ `paddingHorizontal` vòng 2. Cột "Bây giờ" không có dòng buổi nhưng cùng chiều cao khối. A11y đọc đầy đủ qua `formatTime` ("4:00 SA"). (2) Hàng ngày 2 tầng: tầng trên = cột ngày (bề rộng chung = nhãn rộng nhất) · glyph 30 · (flex) · cao/thấp `bodyL`/500 (`flexShrink 0`). Tầng dưới thụt tới mép trái glyph (bề rộng cột ngày + gap md 12), gồm mô tả (`body`, tối đa 2 dòng, `flexShrink 1`) và chip mưa nguyên khối (giọt nước + "{pop}% · {lượng}"). Chip có thể xuống dòng riêng khi mô tả đã đủ hàng, nên chip không tách khỏi giọt. Bỏ `android_hyphenationFrequency`. Bề rộng tầng dưới ở 360 dp ≈ 216 dp (288 − (60 + 12)).
- **Ref:** `tasks/bug-12h-time-format/phase-1-task-02.md`, `tasks/bug-daily-list-truncation/phase-1-task-01.md`, `.context/design-spec.md` §4.5 và §4.6, `apps/mobile/src/weather/format.ts` (`formatHourStripParts`), `apps/mobile/src/features/home/HourlyStrip.tsx`, `apps/mobile/src/features/home/DailyList.tsx`, `apps/mobile/src/i18n/locales/*/forecast.json` (`hourOnly12h`)

### Decision 51: Nhãn "Bây giờ" của dải giờ luôn 1 dòng — tự co 1 bước theo bề rộng đo (CR-007, thay phần cột now của #50)
- **Date:** 2026-12-01
- **Context:** Theo #50, nhãn now có khoảng trắng (vi "Bây giờ") được giữ 13 sp và xuống dòng ở khoảng trắng. Ở 360 dp nhãn này thành 2 dòng, nên cột now cao hơn các cột giờ và glyph/nhiệt độ lệch xuống (review round 2 CR-002, F1). Ngoài ra, `minHeight` số cứng của #50 đã bị thay bằng dòng buổi giữ chỗ ở device verify #4.
- **Decision:** Mọi nhãn now, có hay không có khoảng trắng, đều co 1 bước: `fitNowFontSize(natural, available, base)`. `natural` đo bằng một Text ẩn 1 dòng, `base` = `theme.type.label.fontSize`, sàn 9 sp. Safety net (-1 sp mỗi lần layout) chỉ chạy khi đã đo xong. Ở 12h, cột now có 1 dòng buổi trống (`hour-period-spacer`) thay cho `minHeight`; ở 24h không có. Nhãn giờ thường không co. Vẫn không dùng `adjustsFontSizeToFit` hay `numberOfLines`.
- **Ref:** `tasks/bug-hourly-now-label-360dp/phase-1-task-01.md`, `apps/mobile/src/features/home/HourlyStrip.tsx` (`NowLabel`, `fitNowFontSize`), `.context/design-spec.md` §4.5

### Decision 52: Chốt OQ#8 (token Play đã gắn install khác) + OQ#9 (cập nhật trạng thái subscription) + contract `/v1/me`
- **Date:** 2026-12-01. User uỷ quyền trong session này: "mọi quyết định do bạn tự thực hiện, không hỏi lại".
- **Context:** Hai OQ chặn layer-7-task-01 (migration billing + `/v1/me`) và layer-8-task-01 (verify). Design chưa có endpoint RTDN.
- **Decision:** (1) OQ#8: token đã gắn install khác thì **chuyển sang install mới**: install verify/restore sau cùng sở hữu token, install cũ mất VIP. Cách này cho cài lại/đổi máy restore được và chặn dùng chung đồng thời. `superseded_by` = token mới thay token cũ theo `linkedPurchaseToken` của Play. (2) OQ#9: **re-query Play API** khi `/v1/me` gặp bản ghi hết hạn hoặc `last_verified_at` quá TTL, và khi app reconcile; không RTDN. Migration có sẵn cột `last_verified_at`, `will_renew` nullable để L8 không cần migration mới. (3) Contract `/v1/me`: giữ camelCase theo R-06 (đóng gap G6). `expiresAt` = unix giây. Field `productId`/`expiresAt`/`willRenew` vắng khi install chưa có subscription. Thiếu/sai `X-Install-Id` → 400 `invalid_params`. Backend không cấu hình DB → 503 `upstream_unavailable` (không thêm code lỗi mới). (4) `BILLING_REF_SECRET` chỉ bắt buộc khi có `DATABASE_URL` (demo fixture vẫn chạy không DB).
- **Ref:** `SPECIFICATIONS.md` R-07 + §9, `docs/API_SPEC.md` (`/v1/me`), `tasks/weather-app/layer-7-task-01.md`, `tasks/weather-app/layer-7-task-02.md`

- **Bổ sung 2026-12-01 (L7 phase validation G-3):** TTL re-query Play = env `PLAY_REQUERY_TTL_SECS`, mặc định 21600 giây (6 giờ). Play lỗi/timeout khi re-query → `/v1/me` trả dữ liệu DB hiện có. Ngữ nghĩa `superseded_by` = chuỗi token Play (`linkedPurchaseToken`); chuyển install theo OQ#8 = cập nhật `install_id` trên cùng bản ghi.

### Decision 53: Tên app + Android package (OQ#1)
- **Date:** 2026-12-01 (user chốt)
- **Decision:** Tên trên Play Store: "Live Weather, Rain & AQI" (24/30 ký tự). Nhãn dưới icon (`name` trong app config): "Live Weather", vì launcher cắt khoảng 12 ký tự. Android package / `applicationId`: `app.liveweather.android` (thay `com.example.weather`; không đổi được sau khi phát hành). Giá trị MAX/Adjust/sub ID dùng chung lấy từ `docs/MONETIZATION_PLAYBOOK.md` §1.2, đưa vào `apps/mobile/.env.local` (git-ignored), không hard-code. `google-services.json` là giá trị riêng của từng package: user tạo app Firebase cho `app.liveweather.android`.
- **Ref:** `SPECIFICATIONS.md` §0 + §9 mục 1, `tasks/weather-app/layer-7-task-03.md`, `apps/mobile/app.config.ts`

### Decision 54: Nối native SDK ở L8/L9 bằng config plugin cục bộ, không sửa package.json
- **Date:** 2026-12-01 (session chính tự chốt theo uỷ quyền; xuất phát từ review STRICT L7-B1 MINOR-3)
- **Decision:** MAX mediation adapter (Gradle deps + Maven repo Pangle/Mintegral), Adjust, react-native-iap và cài đặt Gradle cần thêm đều đặt trong config plugin cục bộ ở `apps/mobile/plugins/` (dùng `@expo/config-plugins` có sẵn: `withProjectBuildGradle`, `withAppBuildGradle`, `withAndroidManifest`), theo mẫu `with-admob-app-id.js`. KHÔNG thêm `expo-build-properties` hay dependency mới sau L7 (giữ luật đóng băng `package.json`/lockfile). Nếu thật sự phải thêm dependency thì làm qua change request riêng. App-open unit ID được khai trong env nhưng không dùng (playbook không có định dạng app-open).
- **Ref:** `tasks/weather-app/layer-7-task-03.md`, `.context/review-reports/build-weather-app-layer-7-task-03-round-1-review.md`, `apps/mobile/plugins/`

### Decision 55: Đóng Layer 7 — hoãn dev build trên máy, phân quyền app.config.ts ở L8/L9, crate timezone cho L12
- **Date:** 2026-12-01 (session chính tự chốt theo uỷ quyền; từ phase validation L7 lane B G-1/G-3/G-4)
- **Decision:** (1) G-1: gate "dev build Android chạy với package mới" của L7 **hoãn** tới trước khi dispatch L8 lane B (L8-B1 ads cần dev build). Muộn nhất là tại đó phải cold-start dev build trên máy thật, chưa cần `google-services.json`. Nếu lib native (MAX/Adjust/RNFB/iap) không tương thích RN 0.88 → change request (luật đóng băng). Lý do hoãn: chưa có máy/Android build trong session; `expo prebuild` đã PASS. (2) G-3: ở L8 chỉ lane B (L8-B1) sửa `app.config.ts` để đăng ký plugin cục bộ (decision #54). L8-A2 không sửa; plugin billing (nếu cần) do L9 lane A đăng ký. (3) G-4: L12-A2 được thêm `jiff` (bundled tzdb) vào `crates/api/Cargo.toml`. Đây là ngoại lệ đã duyệt của luật đóng băng (mobile `package.json` vẫn đóng băng tuyệt đối).
- **Ref:** `.context/review-reports/build-weather-app-layer-7b-spec-validation.md`, `docs/diagrams/layer-plan.md` (bảng sở hữu file), `tasks/weather-app/layer-8-task-02.md`, `layer-11-task-02.md`, `layer-12-task-02.md`

### Decision 56: Cấu hình gói Play Billing và checkpoint thiết bị cho Layer 8
- **Date:** 2026-12-02 (user chốt)
- **Decision:** OQ#5 đã rõ cho việc tích hợp app. Product ID tuần, năm, tháng lấy từ các biến `EXPO_PUBLIC_SUB_*_ID`; gói tháng được bỏ qua nếu env trống. Giá theo khu vực và trial đủ điều kiện do Play Console cấu hình và SDK Play trả về. Hoãn cold-start của Task 03 tới khi có máy Android thật; các task Layer 8 độc lập tiếp tục theo tiêu chí riêng.
- **Ref:** `SPECIFICATIONS.md` §9, `layer-8-task-02`, `layer-8-task-03`

### Decision 57: Backend luôn lấy thời tiết thật (OWM), bỏ chế độ demo `fixture` khi chạy (CR-009, thay Decision 1)
- **Date:** 2026-12-02 (user chốt qua `/fix-bug` "khu vực Cầu Giấy hiển thị sai nhiệt độ")
- **Context:** Backend mặc định `WEATHER_PROVIDER=fixture`; `FixtureProvider` chọn 1 trong 4 kịch bản mẫu theo hash toạ độ, không xét địa lý. Toạ độ Cầu Giấy (~21.03, 105.78) rơi vào `onecall_overcast.json` (`temp -0.5`, daily `-3/2`), app làm tròn `-0.5` → `0°`. Root cause là dữ liệu demo, không phải lỗi hiển thị (`units.ts` đúng).
- **Decision:** (1) Server chỉ chạy OWM thật: `OWM_API_KEY` bắt buộc, thiếu → không khởi động, lỗi nêu tên biến. (2) `WEATHER_PROVIDER` tuỳ chọn, chỉ chấp nhận `owm` (mặc định); giá trị khác (kể cả `fixture`) → lỗi khởi động, để lệnh cũ không âm thầm đổi chế độ. (3) `FixtureProvider` + fixture JSON **giữ làm test double** cho test/CI (CI không có secret), không chọn được qua env khi chạy thật. (4) `scripts/dev.mjs` tự nạp `OWM_API_KEY` từ `.env.local` ở root (không in key ra log; biến đã set trong shell thắng); thiếu key → báo lỗi rõ rồi dừng. (5) `Dockerfile` bỏ `WEATHER_PROVIDER=fixture`.
- **Hệ quả:** máy dev/staging bắt buộc có `OWM_API_KEY`; hết quota OWM → app hiện banner "Không thể cập nhật" (R-30) thay vì số demo.
- **Ref:** `spec/changes/2026-12-02-backend-real-weather-only.md`, `spec/updates/2026-12-02-backend-real-weather-only.md`, SPECIFICATIONS.md R-70 (Env backend + bảo mật key OWM)

### Decision 58: Giới hạn gọi Play API — tinh chỉnh Decision 52 + rate limit cho billing/me (CR-010)
- **Date:** 2026-12-02 (user duyệt plan CR-010 sau review độc lập STRICT L8-T01: M1/M2)
- **Context:** Decision 52 nói re-query Play "khi `/v1/me` gặp bản ghi hết hạn hoặc quá TTL". Code đọc đúng chữ: `!active || stale` → subscription đã hết hạn bị hỏi lại Play ở MỌI request, mãi mãi; Play lỗi thì không ghi nhận lần thử nên request sau gọi lại; mỗi lần chờ tới 8 s (OAuth) + 8 s (request) → `/v1/me` có thể treo ~16 s. `/v1/billing/verify` và `/v1/me` không có rate limit, mỗi request token rác = 1 lời gọi Google → dùng hết quota Play chung toàn app.
- **Decision:** (1) Bản ghi hết hạn chỉ re-query khi `last_verified_at < expires_at` (chưa từng xác nhận sau lúc hết hạn) hoặc `last_verified_at` quá `PLAY_REQUERY_TTL_SECS`; sau khi Play xác nhận hết hạn (kể cả 400/404/410 — code ánh xạ cả 400 vào InvalidPurchase, nên Play trả 400 do cấu hình sai cũng bị coi là "token không còn"; chấp nhận, ghi nhận để theo dõi) thì theo TTL. (2) Play lỗi/timeout khi re-query → ghi nhận lần thử thất bại theo token (in-memory trong `PlayClient`, không migration), không thử lại token đó trong cửa sổ backoff (đề xuất 300 s); single-flight: 1 lời gọi Play đồng thời cho mỗi token. (3) Re-query trong `/v1/me` có deadline ngắn (đề xuất 3 s), quá hạn → trả dữ liệu DB (giữ Decision 52 bổ sung). `/v1/billing/verify` giữ timeout hiện tại. (4) Rate limit riêng cho `POST /v1/billing/verify` (đề xuất 10/phút/install) và `GET /v1/me` (60/phút/install) + trần IP `RATE_LIMIT_IP_PER_MIN`; instance limiter tách khỏi `/v1/weather`; vượt → 429 `rate_limited`, không gọi Play. (5) `PLAY_REQUERY_TTL_SECS` phải > 0 (0 = khởi động lỗi). Các con số trên là mặc định đề xuất, chỉnh được ở một chỗ khai báo hằng/config.
- **Hand-off L9 lane A (client):** 429/503/timeout từ `POST /v1/billing/verify` là lỗi TẠM, không phải `purchase_invalid`: client giữ giao dịch Play CHƯA finish/acknowledge và retry có backoff; `GET /v1/me` trả 429 → giữ nguyên VIP đang có. Thời gian chờ verify tối đa ~16 s (8 s OAuth + 8 s request) nên timeout phía client phải lớn hơn hoặc xử lý như lỗi tạm. Cần thêm AC tương ứng vào task L9 lane A khi dispatch (file task L9 là của team).
- **Rủi ro deploy (gate):** trần IP lấy từ TCP peer; sau reverse proxy/LB mọi người dùng chung 1 IP và bị 429 ở 300 req/phút mỗi nhóm → cần trusted proxy + `X-Forwarded-For` (L14-T04, decision #39) trước khi deploy; trần IP riêng cho verify nên hạ thấp hơn 300 (đề xuất CR riêng).
- **Không đổi:** Decision 52 (1) chuyển token sang install mới; `firstPurchase` theo token (vẫn mở, quyết riêng); `billingRef` tính lại (F1).
- **Ref:** `spec/changes/2026-12-02-billing-play-requery-ratelimit.md`, `.context/review-reports/build-weather-app-layer-8-task-01-independent-review.md` (M1, M2, m8), `.context/review-reports/build-weather-app-layer-8-spec-validation.md` (G-2, G-3), SPECIFICATIONS.md R-04 / R-07 / R-70

### Decision 59: Gate cold-start dev build trên máy thật (G-1, decision #55) — ĐÃ ĐẠT
- **Date:** 2026-12-02 (user chọn ghi nhận sau khi session chính kiểm bằng chứng trên máy)
- **Context:** Decision 55 hoãn gate "dev build Android chạy với package `app.liveweather.android`" của Layer 7 tới trước L8 lane B; luật đóng băng `package.json`/lockfile nên lib native (MAX/Adjust/RNFB/iap) không tương thích RN 0.88 sẽ phải qua change request. Team ghi cold-start đạt ngày 2026-12-02 trên Samsung SM-A515F, Android 13 (`tasks/weather-app/layer-8-task-03.md`).
- **Bằng chứng (session chính, chỉ đọc, 2026-12-02 ~11:18):** máy `SM-A515F` (Android 13) có bản **debug** của `app.liveweather.android` cài 10:05, cập nhật 10:08, tiến trình đang sống; `AppLovinInitProvider` có trong package và APK chứa SDK AppLovin; log crash không có lỗi nào của app (`FATAL EXCEPTION` duy nhất là của 2026-12-01 14:05, trước khi cài). Không cần `google-services.json` (Firebase gate theo file).
- **Decision:** Gate G-1 coi là **đạt** cho phạm vi: thư viện native của L7 (MAX, Adjust, RNFB, react-native-iap, expo-notifications) không làm vỡ cold-start trên RN 0.88; không cần change request sửa `package.json`/lockfile vì lý do tương thích.
- **Giới hạn (chưa kiểm):** bản đang cài (10:05–10:08) nằm SAU commit billing/analytics `a3ddd88` (09:45) nhưng TRƯỚC commit ads `c9bdee4` (10:40), và không biết cây làm việc lúc build có khớp commit nào. Vì vậy chưa kiểm trên máy thật: khởi tạo MAX + consent UMP + mediation adapter (`with-max-mediation.js`) + Adjust sau consent (code ads mới), cũng như billing lifecycle (L9). Máy đang mở Expo Go (SDK native không chạy trong Expo Go). Cần dev build mới bằng code hiện tại (`expo run:android`) cho phần đó.
- **Ref:** `.context/decisions.md` #55, #56; `tasks/weather-app/layer-8-task-03.md`; `.context/review-reports/build-weather-app-layer-7b-spec-validation.md` (G-1)

### Decision 60: `firstPurchase` theo INSTALL, không theo token (CR-011, làm rõ R-46)
- **Date:** 2026-12-02 (user chốt "Theo install", duyệt plan CR-011)
- **Context:** `verify.rs` tính `first_purchase = rows_affected() == 1` của sự kiện idempotency `verify:<token>` ⇒ `true` một lần MỖI TOKEN; `docs/API_SPEC.md` §4B viết "một lần trên mỗi token". Spec R-46 nói `Aj_Purchase` "chỉ lần mua đầu". Resubscribe/đổi gói/nâng-hạ cấp sinh token mới ⇒ app bắn `Aj_Purchase` lần nữa cho cùng một người, số liệu conversion của Adjust bị đếm thừa (review độc lập L8: T04/T05 MINOR-4, spec-validator G-11, T01 m3).
- **Decision:** `firstPurchase` = (sự kiện `verify` của token này vừa được ghi mới) AND (install CHƯA từng có sự kiện `billing_events` kind `verify` của token KHÁC). Kiểm trong cùng transaction, khoá theo install để hai token khác nhau của cùng install verify đồng thời không cùng nhận `true`. Không migration (dùng `billing_events.install_id`). Replay cùng token → `false`; restore token cũ trên install mới (OQ#8, sự kiện `verify:<token>` đã tồn tại) → `false`; token pending/không hợp lệ/hết hạn không ghi sự kiện nên không tiêu lượt "đầu". Giới hạn chấp nhận: cài lại app (install id mới) rồi mua token MỚI vẫn `true`, vì app không có tài khoản.
- **Không đổi:** shape response `/v1/billing/verify`; Decision 52 (chuyển token OQ#8); Decision 58.
- **Ref:** `spec/changes/2026-12-02-first-purchase-per-install.md`, `spec/updates/2026-12-02-first-purchase-per-install.md`, SPECIFICATIONS.md R-07 + R-46, `docs/API_SPEC.md` §4B

### Decision 61: Chốt các gap L9 — phụ đề paywall, miễn trừ R-43 ở Cài đặt, consent/banner, backoff R-50
- **Date:** 2026-12-03 (user chọn đúng các khuyến nghị O-2..O-5 trong sổ gap, resume L9)
- **Decision:** (O-2) Đổi phụ đề paywall sang câu trung tính không thể đọc thành "không quảng cáo" (vd "Dành chỗ cho dự báo, không phải cho banner"), 9 locale + design-spec S7 — CHƯA làm, chủ: task mới sau L9. (O-3) Chấp nhận miễn trừ R-43: `SettingRow` + hàng chọn trong `OptionSheet` thuộc nhóm `noInterstitial`, không bọc TapGate; R-43 đã ghi rõ. (O-4) Giao L10-A1: khi mở lại consent/Ad privacy từ Cài đặt thì bật `consentOpen` qua `setInterstitialFlags` và `BannerHost` đọc cờ này (R-41). (O-5) Làm rõ R-50 + #58: "reconcile mỗi lần mở" trừ khi đang trong cửa sổ backoff sau lỗi tạm (sàn 60 s → 15 phút).
- **Không đổi:** O-1 (link Terms/Privacy ở paywall S7) vẫn chờ URL thật OQ#6, không bịa URL.
- **Ref:** `docs/changes/TECHNICAL_REQUIREMENT_GAPS.md` O-2..O-5, SPECIFICATIONS.md R-43/R-50 (spec 1.5.2), `.context/review-reports/build-weather-app-layer-9-spec-validation-addendum.md`

### Decision 62: Chốt OQ#7 theo GIẢ ĐỊNH — ngưỡng cảnh báo mưa + nội dung tóm tắt hàng ngày
- **Ngày:** 2026-12-03. **Người quyết:** user ("Dùng mặc định tôi đề xuất, ghi là giả định").
- **Decision:** (1) Cảnh báo mưa: dùng `minutely` nếu có — gửi khi tổng lượng mưa 60 phút tới ≥ **0,5 mm** và thời điểm hiện tại **không đang mưa**; không có `minutely` thì dùng `hourly`: xác suất mưa (`pop`) ≥ **60%** trong **2 giờ tới** và hiện tại không đang mưa. Giữ nguyên chống trùng: tối đa 1 lần / 3 giờ / thiết bị. (2) Tóm tắt hàng ngày: nhiệt độ cao/thấp hôm nay, xác suất mưa hôm nay, tình trạng thời tiết chính; 1 lần/ngày theo timezone thiết bị (mặc định 07:00). (3) Tất cả là **GIẢ ĐỊNH chưa kiểm thực tế**: ngưỡng phải là hằng số đặt tên rõ trong `notify/select.rs` (`RAIN_MM_THRESHOLD`, `RAIN_POP_THRESHOLD`, `RAIN_WINDOW_*`) để đổi sau chỉ cần sửa hằng số.
- **Hệ quả:** mở `layer-12-task-02` (gate OQ#7) và Layer 13. OQ#7 chuyển trạng thái "chốt theo giả định, chờ kiểm thực tế".
- **Ref:** SPECIFICATIONS.md R-09 (dòng 94), `tasks/weather-app/layer-12-task-02.md`, layer-13-task-01/02.

### Decision 63: Hỏi quyền thông báo ở lần mở đầu, sau paywall (gap L13-g, R-60 step 4)
- **Ngày:** 2026-12-03. **Người quyết:** user (chọn phương án b).
- **Decision:** lần mở đầu (sau onboarding, sau khi paywall đóng) app hỏi quyền thông báo **một lần** dù `notificationsEnabled` đang tắt. Đồng ý → bật `notificationsEnabled` và đăng ký push. Từ chối → giữ tắt, không tự hỏi lại (user vẫn bật được ở Cài đặt). Cần một cờ lưu bền "đã hỏi lần đầu".
- **Làm rõ (user 2026-12-03):** chỉ bật thông báo khi user **thực sự trả lời đồng ý**. Quyền hệ điều hành cấp sẵn (Android 12 trở xuống, không có hộp thoại) KHÔNG được coi là đồng ý, app không được tự bật.
- **Ref:** SPECIFICATIONS.md R-60 (dòng 243), sổ gap L13-g, `tasks/weather-app/layer-13-task-02.md`.
