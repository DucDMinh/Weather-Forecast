# API_SPEC — `weather-api` (Rust Axum) ↔ app Android (Expo)

> **Hợp đồng dùng chung** cho backend (`crates/api`) và app (`apps/mobile`). Nguồn sự thật cho normalizer backend
> (layer-1-task-01) và TS types + fixture phía app (layer-1-task-09).
> Loại doc: **as-built** (bản đầu = intent của contract). Code đổi contract → reconcile file này (Doc Impact).
> Nguồn: `SPECIFICATIONS.md` R-01..R-06, R-10 · `docs/specs/2026-11-28-weather-app-design.md` §Backend endpoints,
> §Data Flow, §Error Handling · `.context/design-spec.md` S2, S4, S5, S8, S9, S10b.
> Doc không ghi giá trị key/URL thật. Base URL của app = env `EXPO_PUBLIC_API_URL`.

Ký hiệu nguồn của từng quy tắc:
- **[spec R-xx]**: lấy từ `SPECIFICATIONS.md`.
- **[plan]**: đề xuất của task plan (`tasks/weather-app/*`), spec chưa nói; các mục [plan] hiện có đã được **user duyệt 2026-11-29** (`.context/decisions.md`).
- **[contract]**: quyết định của tài liệu này để 2 bên khớp nhau (không đổi behavior spec). Reviewer/user có thể chỉnh.

---

## 1. Quy ước chung

### 1.1 Transport & version
- HTTPS, JSON UTF-8 (`Content-Type: application/json`) cho mọi endpoint `/v1/*`; `/healthz` ngoại lệ (§2). Mọi endpoint nghiệp vụ nằm dưới prefix `/v1`.
- **Tương thích ngược [spec R-10]:** mọi field response **mới** phải optional. Client **phải bỏ qua field lạ**.
  Đổi tên/xoá field/đổi kiểu = breaking → cần prefix mới (`/v2`), không làm trong `/v1`.

### 1.2 Header

| Header | Chiều | Bắt buộc | Mô tả |
|---|---|---|---|
| `X-Install-Id` | request | app luôn gửi | UUID ẩn danh sinh trên máy lần đầu, lưu storage **[spec R-06]**. App gửi ở **mọi** request (layer-1-task-08). Dùng làm key rate limit `/v1/weather` **[spec R-04]**. |
| `Content-Type: application/json` | response | có | Mọi response của `/v1/*` (kể cả lỗi). Không áp cho `/healthz` (body/content-type ngoài hợp đồng, §2). |

- Request **thiếu** `X-Install-Id`: server **không** trả 400; rate limit theo IP nguồn **[plan, layer-1-task-03]**.
- `X-Install-Id` không ảnh hưởng nội dung response weather/geo.

### 1.3 Envelope lỗi **[spec R-10]**

```json
{ "error": { "code": "invalid_params", "message": "lat must be a number in [-90, 90]" } }
```

| `code` | HTTP | Khi nào |
|---|---|---|
| `invalid_params` | 400 | Query thiếu / sai kiểu / ngoài phạm vi |
| `purchase_invalid` | 400 | Token mua không hợp lệ (`POST /v1/billing/verify` — R-07) |
| `not_found` | 404 | Tài nguyên không tồn tại (vd mã quốc gia không có trong dữ liệu) |
| `rate_limited` | 429 | Vượt rate limit theo `X-Install-Id` hoặc trần theo IP nguồn trên `/v1/weather`, `GET /v1/me`, `POST /v1/billing/verify` (R-04, §3.3) |
| `upstream_unavailable` | 503 | OWM lỗi/timeout và **không có cache** (R-03); `GET /v1/me` khi backend không có `DATABASE_URL` hoặc lỗi DB (§4A) |
| `quota_exceeded` | 503 | OWM hết quota và **không có cache** (R-03) |

- `message`: chuỗi tiếng Anh cho debug/log. **App không hiển thị `message`**; app map `code` → chuỗi i18n (design-spec S10b).
- `code` lạ, response lỗi không đúng envelope (vd HTTP 500, 404 route không tồn tại) → app xử lý như hàng **"Khác"**
  của S10b ("Không tải được dự báo"). Spec không định nghĩa code cho lỗi nội bộ 500 → xem §7 (gap).

---

## 2. `GET /healthz` **[spec R-01]**

- Không prefix `/v1`, không cần header, không rate limit.
- **200** khi service chạy. Body **không thuộc hợp đồng** (client/deploy health check chỉ kiểm HTTP status).
- Lỗi: không có lỗi nghiệp vụ; service không chạy → không phản hồi / khác 200. Lỗi nội bộ xem G1 (§7).

---

## 3. `GET /v1/weather?lat&lon&lang` **[spec R-02, R-03, R-04]**

Gộp OWM One Call 3.0 (`current`, `minutely`, `hourly` 48h, `daily` 8 ngày, `alerts`) + Air Pollution, gọi 2 nguồn
**song song**, chuẩn hoá về JSON dưới đây, **đơn vị metric**.

### 3.1 Query params

| Param | Kiểu | Bắt buộc | Ràng buộc | Lỗi |
|---|---|---|---|---|
| `lat` | số thực (decimal) | có | hữu hạn, `-90 ≤ lat ≤ 90` | thiếu / không phải số / NaN / ngoài phạm vi → 400 `invalid_params` **[spec R-02]** |
| `lon` | số thực (decimal) | có | hữu hạn, `-180 ≤ lon ≤ 180` | như `lat` |
| `lang` | chuỗi | không | 1 trong `en, vi, id, hi, zh, ru, ja, pt, es` (mã ngôn ngữ app, chữ thường) | thiếu hoặc ngoài 9 mã → dùng `en`, **không** trả lỗi **[plan, layer-2-task-01]** |

- As-built (layer-2-task-01): `lat`/`lon` được kiểm (hữu hạn + phạm vi, biên bao gồm) **trước** khi làm tròn — vd `lat=90.004` → 400 dù làm tròn ra `90.00`. `lang` so khớp **chính xác** 1 trong 9 mã chữ thường (vd `VI`, `zh_cn` → `en`).

Map `lang` app → tham số `lang` của OWM **[spec R-02]** (làm ở backend; app luôn gửi mã app):

| `lang` app | `lang` gửi OWM |
|---|---|
| `zh` | `zh_cn` |
| `en`, `vi`, `id`, `hi`, `ru`, `ja`, `pt`, `es` | giữ nguyên |

Backend gọi OWM với `units=metric`.

### 3.2 Cache, stale, timeout **[spec R-03]**

- **Key cache** = (`lat` làm tròn 2 số lẻ, `lon` làm tròn 2 số lẻ, `lang` app sau fallback). Làm tròn 2 số lẻ ≈ 1,1 km.
- Backend gọi OWM bằng **toạ độ đã làm tròn** (để nội dung cache khớp key) **[contract]**; response trả `lat`/`lon` đã làm tròn.
- **TTL** = env `WEATHER_CACHE_TTL_SECS` (mặc định 600 s).
- **Trần số key cache** = env `WEATHER_CACHE_MAX_ENTRIES` (mặc định 5000, phải ≥ 1) **[plan, layer-4-task-04]**. As-built: khi đầy và cần thêm key mới → bỏ mọi key **không được request trong 1 TTL** trước, còn đầy thì bỏ key ít dùng gần đây nhất (LRU). "Hết hạn" tính theo lần request gần nhất, không theo tuổi dữ liệu → key nóng đang phục vụ `stale: true` khi upstream lỗi vẫn được giữ. Key đang có fetch dở dang không bị bỏ (giữ single-flight) → map có thể vượt trần tạm thời đúng bằng số fetch đang chạy.
- Request đồng thời cùng key → chỉ 1 lần gọi OWM (single-flight, layer-1-task-02). AC R-03: 2 request cùng key trong TTL → 1 lần gọi OWM.
- **Timeout upstream: 8 s** (mỗi lần gọi One Call / Air Pollution).
  As-built (layer-2-task-01, cập nhật layer-5-task-01): route bọc **toàn bộ** lần gọi provider bằng backstop `routes::UPSTREAM_TIMEOUT` = **9 s**, bên trong closure của cache → quá hạn = `upstream_unavailable` hoặc phục vụ bản cũ `stale: true` như mọi lỗi upstream khác. Backstop 9 s **lớn hơn** timeout từng call OWM 8 s (`owm::OWM_CALL_TIMEOUT`), để Air chậm không bao giờ đua và làm hỏng One Call OK: mỗi call One Call / Air Pollution chạy song song, có timeout riêng 8 s; One Call quá hạn = `Timeout` → `upstream_unavailable`; Air quá hạn/lỗi → `air: null`, request vẫn 200 (`stale: false`).

Bảng quyết định:

| Tình huống | Response |
|---|---|
| Có cache còn hạn TTL | 200, payload từ cache, `stale: false` |
| Hết hạn / chưa có → gọi OWM thành công | 200, payload mới (ghi đè cache), `stale: false` |
| One Call lỗi (timeout, mạng, 5xx, hết quota…) **và có bản cũ** (kể cả quá TTL) | 200, payload bản cũ, `stale: true`, `fetched_at` giữ thời điểm gốc của bản cũ |
| One Call lỗi do **hết quota** và **không có bản cũ** | 503 `quota_exceeded` |
| One Call lỗi khác (timeout 8 s, mạng, 5xx, phản hồi không đọc được) và **không có bản cũ** | 503 `upstream_unavailable` |
| One Call OK nhưng Air Pollution lỗi/timeout | 200, payload mới với `air: null`, `stale: false` **[spec R-02]** |

- Phân loại "hết quota" [contract]: OWM trả HTTP 429 → `quota_exceeded`; mọi lỗi upstream khác → `upstream_unavailable`.
  As-built (layer-5-task-01): OWM 429 → `quota_exceeded`; OWM 401 (key sai/hết hạn) → `upstream_unavailable` + log lỗi cấu hình; 5xx/mạng/body lỗi → `upstream_unavailable`. Message 503 cố định, không lộ URL/body/key (chi tiết chỉ vào log).
- Bản stale **không** ghi đè thời điểm dữ liệu: client dùng `fetched_at` để hiện "Cập nhật lúc" (design-spec S2).

### 3.3 Rate limit **[spec R-04]**
- ~60 request/phút cho mỗi `X-Install-Id`, trên `/v1/weather`. Vượt → 429 `rate_limited`. Install khác không bị ảnh hưởng.
- Billing có budget riêng, không chia với weather (decision #58): `GET /v1/me` 60 request/phút/install; `POST /v1/billing/verify` 10 request/phút/install. Request vượt budget bị từ chối 429 trước khi tới handler, nên **không** gọi Play. Mỗi nhóm route cũng chịu trần theo IP (`RATE_LIMIT_IP_PER_MIN`) như weather.
- `/healthz` và `/v1/geo/*` không bị rate limit **[plan, layer-2-task-01]**.
- As-built (layer-2-task-01): limiter gắn bằng `route_layer` trên từng route có limiter (`/v1/weather`, `/v1/me`, `/v1/billing/verify`, mỗi nhóm một instance riêng) → mọi request khớp route đều bị đếm, **kể cả** request trả 400 `invalid_params`; path không tồn tại không bị đếm. Thiếu `X-Install-Id` → đếm theo IP nguồn (`ConnectInfo`, `main.rs` serve bằng `into_make_service_with_connect_info`).
- **Trần theo IP nguồn** **[plan, layer-4-task-04, decision #20]**: ngoài bucket theo install id, **mọi** request `/v1/weather` có IP nguồn (`ConnectInfo`) — kể cả có `X-Install-Id` — đều đếm vào bucket chung của IP đó; trần = env `RATE_LIMIT_IP_PER_MIN` (mặc định 300 request/phút, phải ≥ 1; rộng để nhiều máy sau cùng NAT nhà mạng không bị chặn oan). Cùng 1 IP xoay nhiều install id → vượt trần → 429 `rate_limited` (cùng envelope, không có `Retry-After`); IP khác không bị ảnh hưởng. Request bị từ chối **không** được đếm và không tạo bucket mới. Không có `ConnectInfo` → không áp trần IP. Trần IP được tính riêng cho từng nhóm limiter (weather / `/v1/me` / `/v1/billing/verify`); mỗi nhóm dùng cùng giá trị `RATE_LIMIT_IP_PER_MIN`.
- **Caveat triển khai** [as-built]: trần IP dùng địa chỉ TCP peer (`ConnectInfo`). Chạy sau reverse proxy / load balancer thì mọi client chung 1 IP (của proxy) → trần IP thành giới hạn chung cho toàn bộ người dùng. Cần thêm trusted-proxy / `X-Forwarded-For` trước khi deploy sau proxy — **chưa làm** trong layer-4-task-04 (không tin XFF khi chưa biết proxy, tránh client giả IP).
- Map bucket dọn các bucket hết cửa sổ tối đa 1 lần mỗi cửa sổ (khi có request) → bộ nhớ giới hạn theo số client của ~2 cửa sổ gần nhất.

### 3.4 Đơn vị (metric — app tự convert khi render theo Cài đặt R-23)

| Đại lượng | Đơn vị trong payload | Field |
|---|---|---|
| Nhiệt độ, cảm giác thực, điểm sương | **°C** | `temp`, `feels_like`, `dew_point` (+ `temp.*`, `feels_like.*` của daily) |
| Tốc độ gió, gió giật | **m/s** | `wind_speed`, `wind_gust` |
| Hướng gió | độ (0–360, khí tượng: hướng gió **thổi từ**, 0 = Bắc) | `wind_deg` |
| Áp suất (mực nước biển) | **hPa** | `pressure` |
| Tầm nhìn | **m** (OWM giới hạn tối đa 10000) | `visibility` |
| Lượng mưa / tuyết trong 1 giờ | **mm** | `rain["1h"]`, `snow["1h"]` (current, hourly) |
| Lượng mưa / tuyết trong ngày | **mm** | `rain`, `snow` (daily — là **số**, không phải object) |
| Cường độ mưa theo phút | **mm/h** | `minutely[].precipitation` |
| Độ ẩm, mây che phủ | % (0–100) | `humidity`, `clouds` |
| Xác suất giáng thuỷ | **phân số 0–1** (không phải %; app nhân 100 khi hiển thị) | `pop` |
| Chỉ số UV | số thực ≥ 0 | `uvi` |
| Pha trăng | 0–1: `0` và `1` = trăng non, `0.25` = thượng huyền, `0.5` = trăng tròn, `0.75` = hạ huyền | `moon_phase` |
| AQI | số nguyên **1–5** (thang OWM: 1 tốt … 5 rất kém) | `air.aqi` |
| Nồng độ chất ô nhiễm | **µg/m³** | `air.pm2_5`, `air.pm10`, `air.o3`, `air.no2` |
| Thời điểm | **unix giây, UTC** | `dt`, `sunrise`, `sunset`, `moonrise`, `moonset`, `start`, `end`, `fetched_at` |
| Lệch múi giờ của vị trí | **giây** so với UTC | `timezone_offset` |

Giờ địa phương của vị trí = `dt + timezone_offset` (hoặc dùng IANA `timezone`). App hiển thị ngày giờ theo timezone của vị trí (R-21).

### 3.5 Quy tắc có mặt / vắng mặt (optional) **[spec R-10, R-26, R-27]**

- **Luôn có** (server bảo đảm): `lat`, `lon`, `timezone`, `timezone_offset`, `fetched_at`, `stale`, `current`, `current.dt`,
  `hourly` (mảng), `daily` (mảng), `air` (object **hoặc** `null`).
- **Mọi field khác là optional.** Field optional không có dữ liệu thì **vắng mặt** (không phải `null`, không giá trị giả
  như `0`, `""`, `"--"`). Backend: `skip_serializing_if = "Option::is_none"`; TS: `field?: T`.
- **`air` là field duy nhất có thể là `null`** [spec R-02]: `null` = Air Pollution lỗi → app ẩn cả khối AQI.
- `minutely`, `alerts`: vắng mặt khi OWM không cung cấp. App coi **vắng mặt và `[]` là như nhau** (không mưa phút / không cảnh báo).
- `hourly` tối đa 48 phần tử, `daily` tối đa 8, `minutely` tối đa 61 (theo OWM) — **có thể ít hơn**, app không giả định độ dài.
  `daily[0]` = ngày hôm nay theo timezone của vị trí; `hourly[0]` = giờ hiện tại.
- OWM trả `moonrise`/`moonset`/`sunrise`/`sunset` = `0` khi không có sự kiện trong ngày (vùng cực, trăng không mọc) →
  backend **bỏ field** (vắng mặt) [contract]. App: sunrise/sunset thiếu → thay cung bằng dòng "Không có mặt trời mọc/lặn hôm nay"; moonrise/moonset thiếu → **giữ ô**, hiện "Không mọc hôm nay"/"Không lặn hôm nay" (CR-001, design-spec §4.18, decision #49).
- `weather[]`: mảng điều kiện của OWM; app dùng phần tử `[0]`. Mảng rỗng/vắng → app dùng fallback (design-spec §3.1 dòng 5).
- Client đọc thiếu `stale` (server cũ) → coi `false`.
- App ẩn ô/dòng/khối khi field vắng (R-26/R-27 AC, design-spec S2 "không hiện `--`") — **ngoại lệ:** card trăng Home giữ ô mọc/lặn với chữ trạng thái (CR-001, R-21).

### 3.6 Schema response 200

Tên field giữ **snake_case như OWM** để normalizer và TS types map 1:1.

**Top-level `WeatherResponse`**

| Field | Kiểu | Có mặt | Mô tả |
|---|---|---|---|
| `lat` | number | luôn | Vĩ độ đã làm tròn 2 số lẻ (key cache) |
| `lon` | number | luôn | Kinh độ đã làm tròn 2 số lẻ |
| `timezone` | string | luôn | IANA timezone của vị trí (từ OWM), vd `Asia/Ho_Chi_Minh` |
| `timezone_offset` | integer | luôn | Lệch UTC, giây |
| `fetched_at` | integer | luôn | **Thời điểm dữ liệu**: unix giây lúc backend nhận dữ liệu từ OWM. Bản stale giữ giá trị gốc. App dùng cho "Cập nhật lúc HH:MM" |
| `stale` | boolean | luôn | `true` = bản cũ trả do OWM lỗi/hết quota (R-03) |
| `current` | `Current` | luôn | Thời tiết hiện tại |
| `minutely` | `Minutely[]` | optional | Mưa theo phút 60' tới |
| `hourly` | `Hourly[]` | luôn (≤ 48) | Theo giờ |
| `daily` | `Daily[]` | luôn (≤ 8) | Theo ngày |
| `alerts` | `Alert[]` | optional | Cảnh báo thời tiết nguy hiểm (nguồn chính phủ qua OWM) |
| `air` | `Air` \| `null` | luôn (giá trị có thể `null`) | Chất lượng không khí hiện tại |

**`Condition`** (phần tử `weather[]`)

| Field | Kiểu | Mô tả |
|---|---|---|
| `id` | integer | Mã điều kiện OWM (vd 800, 501) — dùng map nền (R-28) |
| `main` | string | Nhóm (tiếng Anh, vd `Rain`) |
| `description` | string | Mô tả đã dịch theo `lang` |
| `icon` | string | Mã icon OWM (vd `01d`, `10n`); hậu tố `d`/`n` = ngày/đêm. App tự vẽ glyph, không tải ảnh OWM |

Mọi field của `Condition` optional theo §3.5.

**`Current`** (`dt` luôn có; còn lại optional)

| Field | Kiểu | Đơn vị |
|---|---|---|
| `dt` | integer | unix s — thời điểm quan trắc |
| `sunrise`, `sunset` | integer | unix s |
| `temp`, `feels_like`, `dew_point` | number | °C |
| `pressure` | number | hPa |
| `humidity`, `clouds` | integer | % |
| `uvi` | number | — |
| `visibility` | integer | m |
| `wind_speed`, `wind_gust` | number | m/s |
| `wind_deg` | integer | độ |
| `rain`, `snow` | object `{ "1h": number }` | mm |
| `weather` | `Condition[]` | — |

**`Minutely`**

| Field | Kiểu | Đơn vị |
|---|---|---|
| `dt` | integer | unix s |
| `precipitation` | number | mm/h |

**`Hourly`** (`dt` luôn có trong mỗi phần tử; còn lại optional)

| Field | Kiểu | Đơn vị |
|---|---|---|
| `dt` | integer | unix s (đầu giờ) |
| `temp`, `feels_like`, `dew_point` | number | °C |
| `pressure` | number | hPa |
| `humidity`, `clouds` | integer | % |
| `uvi` | number | — |
| `visibility` | integer | m |
| `wind_speed`, `wind_gust` | number | m/s |
| `wind_deg` | integer | độ |
| `pop` | number | 0–1 |
| `rain`, `snow` | object `{ "1h": number }` | mm |
| `weather` | `Condition[]` | — |

**`Daily`** (`dt` luôn có trong mỗi phần tử; còn lại optional)

| Field | Kiểu | Đơn vị / mô tả |
|---|---|---|
| `dt` | integer | unix s (12:00 giờ địa phương của ngày, theo OWM) |
| `sunrise`, `sunset`, `moonrise`, `moonset` | integer | unix s; vắng khi không có sự kiện (§3.5) |
| `moon_phase` | number | 0–1 (§3.4) |
| `summary` | string | Tóm tắt ngày của OWM; **có thể không dịch theo `lang`** → app chỉ hiện khi ngôn ngữ app = `en` (R-27) |
| `temp` | object `{ morn, day, eve, night, min, max }` (number, mỗi key optional) | °C |
| `feels_like` | object `{ morn, day, eve, night }` (number, mỗi key optional) | °C |
| `pressure` | number | hPa |
| `humidity`, `clouds` | integer | % |
| `dew_point` | number | °C |
| `wind_speed`, `wind_gust` | number | m/s |
| `wind_deg` | integer | độ |
| `pop` | number | 0–1 |
| `rain`, `snow` | number | mm (tổng ngày — **số**, khác shape với current/hourly) |
| `uvi` | number | UV max trong ngày |
| `weather` | `Condition[]` | — |

**`Alert`** (mọi field optional theo §3.5; app bỏ qua alert thiếu `event` [contract])

| Field | Kiểu | Mô tả |
|---|---|---|
| `sender_name` | string | Cơ quan phát cảnh báo |
| `event` | string | Tên sự kiện |
| `start`, `end` | integer | unix s |
| `description` | string | Văn bản nguồn (có thể không cùng ngôn ngữ app) |
| `tags` | string[] | Loại thời tiết nguy hiểm (OWM) |

**`Air`** (object phẳng — backend làm phẳng `list[0].main.aqi` + `list[0].components` của OWM Air Pollution)

| Field | Kiểu | Đơn vị |
|---|---|---|
| `dt` | integer (optional) | unix s — thời điểm số liệu |
| `aqi` | integer (optional) | 1–5 |
| `pm2_5`, `pm10`, `o3`, `no2` | number (optional) | µg/m³ |

Air Pollution trả thành công nhưng không có phần tử nào → `air: null` [contract].

### 3.7 Ví dụ response 200 đầy đủ

Ví dụ hợp lệ JSON. Các mảng **được rút gọn** để dễ đọc (thật: `minutely` ≤ 61, `hourly` ≤ 48, `daily` ≤ 8 phần tử).
Vị trí Hà Nội, `lang=vi`; `current.dt` = 2026-11-29 10:00 giờ địa phương. Ví dụ có `alerts` và `air`.

```json
{
  "lat": 21.03,
  "lon": 105.85,
  "timezone": "Asia/Ho_Chi_Minh",
  "timezone_offset": 25200,
  "fetched_at": 1795921320,
  "stale": false,
  "current": {
    "dt": 1795921200,
    "sunrise": 1795907820,
    "sunset": 1795947360,
    "temp": 24.6,
    "feels_like": 25.1,
    "pressure": 1016,
    "humidity": 78,
    "dew_point": 20.5,
    "uvi": 4.2,
    "clouds": 40,
    "visibility": 10000,
    "wind_speed": 3.1,
    "wind_deg": 120,
    "wind_gust": 5.4,
    "rain": { "1h": 0.3 },
    "weather": [
      { "id": 500, "main": "Rain", "description": "mưa nhẹ", "icon": "10d" }
    ]
  },
  "minutely": [
    { "dt": 1795921200, "precipitation": 0.4 },
    { "dt": 1795921260, "precipitation": 0.6 },
    { "dt": 1795921320, "precipitation": 0 }
  ],
  "hourly": [
    {
      "dt": 1795921200,
      "temp": 24.6,
      "feels_like": 25.1,
      "pressure": 1016,
      "humidity": 78,
      "dew_point": 20.5,
      "uvi": 4.2,
      "clouds": 40,
      "visibility": 10000,
      "wind_speed": 3.1,
      "wind_deg": 120,
      "wind_gust": 5.4,
      "pop": 0.62,
      "rain": { "1h": 0.3 },
      "weather": [
        { "id": 500, "main": "Rain", "description": "mưa nhẹ", "icon": "10d" }
      ]
    },
    {
      "dt": 1795924800,
      "temp": 25.3,
      "feels_like": 25.9,
      "pressure": 1015,
      "humidity": 74,
      "dew_point": 20.3,
      "uvi": 5.1,
      "clouds": 75,
      "visibility": 9000,
      "wind_speed": 3.6,
      "wind_deg": 130,
      "wind_gust": 6.2,
      "pop": 0.35,
      "weather": [
        { "id": 803, "main": "Clouds", "description": "mây cụm", "icon": "04d" }
      ]
    }
  ],
  "daily": [
    {
      "dt": 1795928400,
      "sunrise": 1795907820,
      "sunset": 1795947360,
      "moonrise": 1795941600,
      "moonset": 1795896300,
      "moon_phase": 0.62,
      "summary": "Expect a day of partly cloudy with rain",
      "temp": { "morn": 20.4, "day": 26.8, "eve": 23.9, "night": 21.2, "min": 19.1, "max": 27.3 },
      "feels_like": { "morn": 20.9, "day": 27.9, "eve": 24.5, "night": 21.6 },
      "pressure": 1015,
      "humidity": 72,
      "dew_point": 20.1,
      "wind_speed": 4.2,
      "wind_deg": 115,
      "wind_gust": 8.1,
      "clouds": 60,
      "pop": 0.8,
      "rain": 3.4,
      "uvi": 6.3,
      "weather": [
        { "id": 501, "main": "Rain", "description": "mưa vừa", "icon": "10d" }
      ]
    },
    {
      "dt": 1796014800,
      "sunrise": 1795994280,
      "sunset": 1796033760,
      "moonrise": 1796031000,
      "moonset": 1795986120,
      "moon_phase": 0.66,
      "summary": "There will be clear sky today",
      "temp": { "morn": 18.7, "day": 25.2, "eve": 22.6, "night": 19.8, "min": 18.2, "max": 25.9 },
      "feels_like": { "morn": 18.5, "day": 25.4, "eve": 22.8, "night": 19.9 },
      "pressure": 1018,
      "humidity": 61,
      "dew_point": 16.9,
      "wind_speed": 3.3,
      "wind_deg": 45,
      "wind_gust": 6.0,
      "clouds": 5,
      "pop": 0.05,
      "uvi": 6.8,
      "weather": [
        { "id": 800, "main": "Clear", "description": "bầu trời quang đãng", "icon": "01d" }
      ]
    }
  ],
  "alerts": [
    {
      "sender_name": "Trung tâm Dự báo KTTV Quốc gia",
      "event": "Mưa lớn",
      "start": 1795921200,
      "end": 1795942800,
      "description": "Mưa vừa đến mưa to, cục bộ có nơi mưa rất to.",
      "tags": ["Rain"]
    }
  ],
  "air": {
    "dt": 1795921200,
    "aqi": 3,
    "pm2_5": 30.4,
    "pm10": 41.2,
    "o3": 68.7,
    "no2": 12.9
  }
}
```

Ví dụ biến thể (chỉ khác các field ghi dưới đây):
- Air Pollution lỗi: `"air": null`.
- Bản stale: `"stale": true`, `fetched_at` = thời điểm gốc của bản cũ (cũ hơn TTL).
- Không cảnh báo / không có mưa phút: field `alerts` / `minutely` vắng mặt.

### 3.8 Lỗi của `/v1/weather`

| Tình huống | HTTP | `code` |
|---|---|---|
| `lat`/`lon` thiếu, không phải số, ngoài phạm vi | 400 | `invalid_params` |
| Vượt rate limit theo `X-Install-Id` hoặc trần theo IP nguồn (§3.3) | 429 | `rate_limited` |
| OWM lỗi/timeout, không có cache | 503 | `upstream_unavailable` |
| OWM hết quota, không có cache | 503 | `quota_exceeded` |

---

## 4. Geo **[spec R-05]**

Dữ liệu GeoNames `cities15000` nạp lúc khởi động. Tên thành phố = tên GeoNames (không bản địa hoá — OQ#4).
Tên quốc gia **không** trả từ server: app dịch từ mã ISO (R-22). Không rate limit, không cần header (app vẫn gửi `X-Install-Id`) **[plan, layer-2-task-01]**.

**`City`** [contract — R-05 nêu tên, lat, lon, dân số; `country` thêm để app hiện tên quốc gia ở kết quả tìm kiếm, design-spec S5]

| Field | Kiểu | Có mặt | Mô tả |
|---|---|---|---|
| `name` | string | luôn | Tên GeoNames |
| `country` | string | luôn | Mã ISO 3166-1 alpha-2, chữ hoa (vd `VN`) |
| `lat` | number | luôn | Vĩ độ (độ thập phân) |
| `lon` | number | luôn | Kinh độ (độ thập phân) |
| `population` | integer | luôn | Dân số theo GeoNames |

Response bọc trong object (không trả mảng trần) để có thể thêm field optional sau này (R-10) [contract].
Số liệu trong ví dụ geo chỉ minh hoạ hình dạng, không phải giá trị GeoNames thật.

### 4.1 `GET /v1/geo/countries`
- Không có param.
- 200: `{ "countries": string[] }` — mã ISO alpha-2 chữ hoa của mọi quốc gia có ít nhất 1 thành phố, sắp theo mã tăng dần
  (app tự sắp theo tên đã dịch, design-spec S5).

```json
{ "countries": ["JP", "US", "VN"] }
```

- Lỗi: không có lỗi nghiệp vụ (param thừa bị bỏ qua). Lỗi nội bộ xem G1 (§7).

### 4.2 `GET /v1/geo/cities?country=XX`

| Param | Bắt buộc | Ràng buộc | Lỗi |
|---|---|---|---|
| `country` | có | đúng 2 chữ cái Latin (không phân biệt hoa/thường; server chuẩn hoá về chữ hoa) | thiếu / sai định dạng → 400 `invalid_params`; đúng định dạng nhưng không có trong dữ liệu → 404 `not_found` |

- 200: `{ "cities": City[] }` — **mọi** thành phố của quốc gia, sắp **giảm dần theo dân số**. Không phân trang.

```json
{
  "cities": [
    { "name": "Ho Chi Minh City", "country": "VN", "lat": 10.82302, "lon": 106.62965, "population": 3467331 },
    { "name": "Hanoi", "country": "VN", "lat": 21.0245, "lon": 105.84117, "population": 1431270 }
  ]
}
```

### 4.3 `GET /v1/geo/search?q=`

| Param | Bắt buộc | Ràng buộc | Lỗi |
|---|---|---|---|
| `q` | có | sau khi trim còn ≥ 1 ký tự | thiếu / rỗng → 400 `invalid_params` |

- So khớp **prefix** trên tên thành phố, **không phân biệt dấu và hoa/thường** (cả `q` và tên đều được fold dấu + lowercase).
  Fold chỉ bỏ dấu + hạ chữ thường, **không** bỏ khoảng trắng. Vd `q=HA`, `q=hà`, `q=han` khớp `Hanoi`; `q=sao` khớp `São Paulo`;
  `q=ha noi` **không** khớp `Hanoi` (tên GeoNames viết liền).
- Chỉ tìm trên **tên chính GeoNames** (`name`), **không** tìm theo `alternatenames` / tên bản địa (vd "Hà Nội") — bản địa hoá tên thành phố còn mở (OQ#4).
- 200: `{ "cities": City[] }` — các thành phố khớp, sắp giảm dần theo dân số. Không khớp → `{ "cities": [] }` (200, không phải 404).
- Giới hạn số kết quả: **tối đa 20** thành phố (20 thành phố khớp đông dân nhất) **[đã chốt 2026-11-29 — decisions #14; G2 §7]**.
- `City` của search giữ đúng 5 field ở §4 — **không** trả `geonameid` / vùng hành chính (G2). Cần thêm sau thì thêm field optional (R-10), không breaking.

```json
{
  "cities": [
    { "name": "Hanoi", "country": "VN", "lat": 21.0245, "lon": 105.84117, "population": 1431270 },
    { "name": "Hai Phong", "country": "VN", "lat": 20.86481, "lon": 106.68345, "population": 602695 }
  ]
}
```

---

## 4A. `GET /v1/me` **[spec R-06, R-10; decision #52]**

Trạng thái VIP của install + `billingRef` để app/server đối chiếu. Đã triển khai ở layer-7-task-01 (as-built).

- Header bắt buộc: `X-Install-Id` (UUID, dạng chuẩn `8-4-4-4-12`). Thiếu/sai định dạng → 400 `invalid_params`.
- Install chưa có trong DB → upsert `installs` rồi trả `vip.active = false`, không có `productId`/`expiresAt`/`willRenew`.
- Không có `DATABASE_URL` hoặc lỗi DB → 503 `upstream_unavailable`.
- Vượt 60 request/phút/install (§3.3) → 429 `rate_limited`, không gọi Play.

Response 200 (camelCase, G6 đã chốt):

```json
{
  "vip": { "active": true, "productId": "vip_yearly", "expiresAt": 1798761600, "willRenew": true },
  "billingRef": "3f9c…64 ký tự hex…"
}
```

| Field | Kiểu | Ghi chú |
|---|---|---|
| `vip.active` | bool | `true` khi subscription được chọn có `expires_at > now()` |
| `vip.productId` | string, optional | Vắng khi install chưa có subscription |
| `vip.expiresAt` | number, optional | Unix **giây** (`expires_at` của subscription được chọn) |
| `vip.willRenew` | bool, optional | Vắng khi chưa biết (Play chưa trả) |
| `billingRef` | string | `hex(HMAC-SHA256(BILLING_REF_SECRET, install_id))`, ổn định cho cùng install + secret |

Chọn subscription: bản ghi `play_subscriptions` của install có `superseded_by IS NULL`, `expires_at` lớn nhất. Bản ghi có `superseded_by` (token Play cũ đã được thay bằng token mới qua `linkedPurchaseToken`) bị bỏ qua. Chuyển token sang install mới (OQ#8, decision #52) là `UPDATE install_id` trên chính bản ghi đó (token là khoá chính), không dùng `superseded_by`. Subscription hết hạn vẫn trả `productId`/`expiresAt` với `active = false`.

Nguồn: `crates/api/src/me.rs`, `crates/api/src/installs.rs`, migration `crates/api/migrations/0002_billing.sql`. Test: `crates/api/tests/me_api.rs`, `crates/api/tests/installs_repo.rs` (DB cases cần `TEST_DATABASE_URL`).

**Truy vấn lại Play (re-query)** khi đã cấu hình Google Play. Chỉ xảy ra khi một trong hai điều kiện đúng:

- Bản ghi **stale**: lần xác minh gần nhất cách hiện tại ≥ `PLAY_REQUERY_TTL_SECS` (mặc định 21600 giây).
- Bản ghi **hết hạn chưa được xác nhận**: `vip.active = false` và lần xác minh gần nhất trước lúc `expiresAt` (một khoảng đệm 1 giây cho phép làm tròn). Khi Play trả 400/404/410 (token không còn), backend chỉ ghi thời điểm kiểm tra, không đổi `productId`/`expiresAt`/`active`; nhờ vậy subscription đã hết hạn không bị hỏi Play lại trước khi hết TTL.

Các quy tắc bảo vệ quota Play:

- **Single-flight**: tại một thời điểm chỉ một request truy vấn Play cho mỗi token. Request đồng thời khác trả dữ liệu DB ngay.
- **Backoff 300 giây** theo token khi Play lỗi/timeout, trả về body không parse được, hoặc không có subscription dùng được (ví dụ trạng thái PENDING). Trong cửa sổ backoff không gọi Play lại; trạng thái này nằm trong bộ nhớ process (restart thì xoá).
- **Deadline 3 giây** cho truy vấn Play trong `/v1/me`. Quá hạn coi như thất bại (kích hoạt backoff) và trả dữ liệu DB, không trả 503 vì Play chậm.

`POST /v1/billing/verify` không dùng backoff hay deadline 3 giây. Mỗi lời gọi Play có timeout 8 giây; worst case của verify là 8 giây lấy OAuth token + 8 giây cho request tới Play.

Nếu Play lỗi, timeout hoặc backoff đang bật, `/v1/me` trả dữ liệu hiện có trong DB (200).

## 4B. `POST /v1/billing/verify` **[spec R-07, R-10; decision #52]**

Gửi header `X-Install-Id` (UUID) và JSON `{"purchaseToken":"<Play purchase token>"}`. Backend xác minh qua `purchases.subscriptionsv2.get` rồi acknowledge nếu giao dịch đang cấp quyền VIP và cần acknowledge. Token đã gắn với một lượt cài được chuyển sang lượt cài đang xác minh. Nếu Play trả về token bị thay thế, backend loại token cũ khỏi phép tính VIP, kể cả khi token đó được gửi lên sau.

Response 200 gồm `vip` theo §4A và `firstPurchase` (boolean). `firstPurchase` theo **lượt cài (install)**, không theo token: `true` chỉ khi token vừa xác minh được ghi mới và lượt cài đó CHƯA từng có sự kiện xác minh nào của token khác. Vì vậy:

- Verify lại cùng token trên cùng lượt cài → `false` (idempotent).
- Token thứ hai của cùng lượt cài (resubscribe, đổi gói, nâng/hạ cấp; có hoặc không có `linkedPurchaseToken`) → `false`, `vip` vẫn đúng.
- Token cũ được chuyển sang lượt cài mới (OQ#8) → `false`.
- Lượt cài khác xác minh token của chính nó lần đầu → `true`.
- Giới hạn đã chấp nhận: cài lại app (install id mới) rồi mua token MỚI vẫn → `true`, vì app không có tài khoản để nhận diện.

Hai lần verify đồng thời của cùng lượt cài được tuần tự hoá, nên tối đa một request nhận `true`. Giao dịch đang chờ thanh toán chưa cấp VIP và chưa được acknowledge; không ghi sự kiện nên không tiêu lượt `true` của token hợp lệ đến sau.

| HTTP | Code | Điều kiện |
|---|---|---|
| 400 | `invalid_params` | Header cài đặt sai hoặc JSON không đúng schema |
| 400 | `purchase_invalid` | Token rỗng, sai định dạng hoặc bị Play từ chối |
| 429 | `rate_limited` | Vượt 10 request/phút/install (§3.3). Không gọi Play |
| 503 | `upstream_unavailable` | Chưa cấu hình Play/DB, hoặc Play/DB đang lỗi |

Cấu hình backend qua `GOOGLE_PLAY_PACKAGE` và `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`. Giữ token và thông tin service account ngoài log.

## 4C. `PUT /v1/push`, `DELETE /v1/push` **[spec R-08, R-11]**

Đăng ký/cập nhật và huỷ nhận thông báo của một install. Đã triển khai ở layer-12-task-01 (as-built).

- Header bắt buộc: `X-Install-Id` (UUID). Thiếu/sai định dạng → 400 `invalid_params`.
- Body PUT (JSON camelCase, **tất cả field bắt buộc**):

| Field | Kiểu | Quy tắc |
|---|---|---|
| `fcmToken` | string | 1–4096 ký tự, không có khoảng trắng đầu/cuối. Không bao giờ ghi vào log hoặc message lỗi |
| `lat` | number | `-90`–`90`; lưu **làm tròn 2 số lẻ** (cùng key cache R-03) |
| `lon` | number | `-180`–`180`; lưu làm tròn 2 số lẻ |
| `tz` | string | Tên IANA, chỉ chữ/số và `_ - + /`, tối đa 64 ký tự. Chỉ kiểm định dạng, chưa kiểm tra tên có tồn tại |
| `lang` | string | Một trong 9 mã app: `en vi id hi zh ru ja pt es` |
| `kinds` | string[] | Từ vựng: `summary` (tóm tắt hàng ngày), `rain` (cảnh báo mưa), `severe` (cảnh báo nguy hiểm, khớp `NOTIFICATION_KINDS` của app). Giá trị khác → 400. Trùng được loại bỏ, giữ thứ tự xuất hiện. Mảng rỗng hợp lệ (tắt hết) |
| `summaryTime` | string | `HH:mm`, 24 giờ, `00:00`–`23:59` (ví dụ `07:30`) |

- JSON sai, thiếu field hoặc sai kiểu → 400 `invalid_params`.
- Thứ tự kiểm tra: header (400) → body/validate (400) → cấu hình DB (503).
- Thành công: **200** `{"ok": true}` cho cả PUT lẫn DELETE. Không dùng 204: `apiRequest` của app coi 2xx có body rỗng là lỗi.
- Không có DB (`DATABASE_URL` / `BILLING_REF_SECRET` thiếu) hoặc lỗi DB → 503 `upstream_unavailable`.

**PUT (upsert):** mỗi install có tối đa 1 dòng `push_subscriptions`. PUT lặp cập nhật dòng cũ, không tạo dòng mới. Install chưa có trong `installs` được tạo trong cùng transaction (cùng `billingRef` như `/v1/me`).

**Token thuộc install khác:** FCM token là duy nhất toàn bảng (unique index). Khi PUT từ install B với token đang gắn với install A, cùng transaction sẽ xoá dòng của A rồi gắn token cho B (token mới thuộc install mới). Giới hạn đã chấp nhận: hai PUT đồng thời cùng một token từ hai install có thể khiến một request nhận 503 `upstream_unavailable`; client thử lại.

**DELETE:** xoá dòng của chính install gọi, không ảnh hưởng install khác. Không có dòng vẫn trả 200 (idempotent). Sau DELETE, install không còn dòng nào để cron chọn gửi (L13).

**Chưa có:** rate limit riêng cho `/v1/push` (không nằm trong task này, chưa có quyết định); cron gửi và dedupe (`last_rain_alert_at`, `last_summary_date`, `sent_alert_ids`) đã có ở layer 13 (xem ghi chú cron bên dưới).

**Cron gửi (as-built layer 13, không phải endpoint):** `crates/api/src/notify/cron.rs` chỉ chạy khi có `DATABASE_URL` và cấu hình FCM; thiếu cấu hình thì log và bỏ qua, server vẫn khởi động. Mỗi phút xét tóm tắt hằng ngày; mỗi 15 phút xét thêm cảnh báo mưa và cảnh báo thời tiết nghiêm trọng. Lượt theo phút chỉ lấy thời tiết cho thiết bị đang đến hạn tóm tắt (trong cửa sổ, chưa gửi hôm nay), nên ô toạ độ không có thiết bị đến hạn không tốn lượt gọi OWM. Thời tiết dùng chung cache với `/v1/weather` theo (ô toạ độ 2 số lẻ, `lang` của đăng ký). Trạng thái đã gửi chỉ được ghi cho lần FCM nhận thành công; lỗi tạm thời (5xx, lỗi xác thực, lỗi mạng) để lượt sau gửi lại. Tóm tắt chỉ gửi trong 30 phút sau `summary_time` theo giờ thiết bị (`SUMMARY_WINDOW_MINUTES`), nên thiết bị đăng ký muộn trong ngày không nhận tóm tắt của ngày đó. Token chỉ bị xoá khi FCM trả lỗi `UNREGISTERED` trong body; 404 trơn không xoá, và mỗi lượt xoá tối đa 100 token. Khoá cảnh báo đã gửi giữ tối đa 50 khoá mới nhất mỗi thiết bị. Múi giờ không hợp lệ thì bỏ qua thiết bị đó, không ảnh hưởng thiết bị khác.

Nguồn: `crates/api/src/notify/push_routes.rs`, `crates/api/src/notify/cron.rs`, `crates/api/migrations/0003_push.sql`. Test: `crates/api/tests/push_api.rs`, `crates/api/tests/notify_cron.rs` (validation và no-DB chạy luôn; case DB cần `TEST_DATABASE_URL`).

---

## 5. Endpoint chưa triển khai (Phase 4/5)

Hiện không còn endpoint nào chờ triển khai trong bảng này: `PUT/DELETE /v1/push` đã chuyển sang §4C (layer-12-task-01).

---

## 6. Bảng trace: chỉ số UI ↔ field payload

Mọi chỉ số trong design-spec S2 / S8 / S9 có field tương ứng. Đơn vị hiển thị convert ở app theo R-23.
`d0` = `daily[0]` (hôm nay), `h[i]` = `hourly[i]` (giờ được chọn), `d[i]` = `daily[i]` (ngày được chọn), `w0` = `weather[0]`.

### 6.1 S2 — Home (+ S2c, S2d, S4 LocationCard)

| Khối / chỉ số UI | Field |
|---|---|
| Nền theo thời tiết (R-28, design-spec §3.1) | `current.weather[0].id`, `current.weather[0].icon` |
| 1 Header: ngày giờ theo timezone vị trí | `current.dt` (hoặc giờ máy) + `timezone_offset` / `timezone` |
| 1 Header: tên vị trí | **không** từ payload weather — từ location store (`City.name` của geo, hoặc reverse-geocode GPS, layer-2-task-08) |
| 1 Header: "Cập nhật lúc HH:MM" (kể cả stale) | `fetched_at` (+ `timezone_offset`), `stale` |
| 2 AlertCard (S2c, chỉ khi có cảnh báo) | `alerts[].event`, `alerts[].sender_name`, `alerts[].start`, `alerts[].end`, `alerts[].description`; số cảnh báo khác = `alerts.length - 1` |
| 3 Dòng mưa 60' + MinutelyChart | `minutely[].dt`, `minutely[].precipitation` (vắng → ẩn dòng) |
| Dự báo mưa: xác suất / lượng mưa hôm nay (R-21) | `d0.pop`, `d0.rain` |
| 4 Hero: glyph + mô tả | `current.weather[0].id`, `.icon`, `.description` |
| 4 Hero: nhiệt độ | `current.temp` |
| 4 Hero: ↑ cao / ↓ thấp hôm nay | `d0.temp.max`, `d0.temp.min` |
| 4 Hero: cảm giác thực | `current.feels_like` |
| 5 HourlyStrip: giờ, glyph, nhiệt độ, xác suất mưa | `hourly[].dt`, `hourly[].weather[0]`, `hourly[].temp`, `hourly[].pop` |
| 6 DailyRow: thứ/ngày, glyph, mô tả | `daily[].dt` (+ `timezone_offset`), `daily[].weather[0]` (`id`, `icon`, `description`) |
| 6 DailyRow: "{pop}% · {lượng mưa}" | `daily[].pop`, `daily[].rain` |
| 6 DailyRow: cao / thấp | `daily[].temp.max`, `daily[].temp.min` |
| 7 AqiGauge (S2d: ẩn khi `air: null`) | `air.aqi`, `air.pm2_5`, `air.pm10`, `air.o3`, `air.no2` |
| 8 Chi tiết: Độ ẩm | `current.humidity` |
| 8 Chi tiết: Chỉ số UV (+ mức WHO) | `current.uvi` |
| 8 Chi tiết: Tầm nhìn | `current.visibility` |
| 8 Chi tiết: Điểm sương | `current.dew_point` |
| 8 Chi tiết: Mây che phủ | `current.clouds` |
| 9 SunMoonCard: bình minh / hoàng hôn | `d0.sunrise`, `d0.sunset` (hoặc `current.sunrise`/`sunset`) |
| 9 SunMoonCard: vị trí chấm mặt trời | `current.dt` so với `d0.sunrise`..`d0.sunset` |
| 9 SunMoonCard: trăng mọc / lặn | `d0.moonrise`, `d0.moonset` |
| 9 SunMoonCard: pha trăng (8 tên) | `d0.moon_phase` |
| 10 WindCompass: hướng (kim + tên hướng) | `current.wind_deg` |
| 10 WindCompass: tốc độ / Beaufort | `current.wind_speed` |
| 10 WindCompass: gió giật | `current.wind_gust` |
| 10 WindCompass: áp suất | `current.pressure` |
| S4 LocationCard: nhiệt độ, cao/thấp, giờ địa phương | `current.temp`, `d0.temp.max`, `d0.temp.min`, `timezone_offset` |

### 6.2 S8 — Chi tiết theo giờ (chỉ `hourly`)

| Chỉ số UI | Field |
|---|---|
| Tab giờ "HH:MM", "{ngày} · {giờ}" | `h[i].dt` (+ `timezone_offset`) |
| Thẻ giờ: glyph, nhiệt độ, mô tả | `h[i].weather[0]` (`id`, `icon`, `description`), `h[i].temp` |
| Cảm giác thực | `h[i].feels_like` |
| Độ ẩm | `h[i].humidity` |
| Điểm sương | `h[i].dew_point` |
| Tầm nhìn | `h[i].visibility` |
| Mây che phủ | `h[i].clouds` |
| Chỉ số UV | `h[i].uvi` |
| Tốc độ gió | `h[i].wind_speed` |
| Gió giật | `h[i].wind_gust` |
| Hướng gió "{deg}° · {tên hướng}" | `h[i].wind_deg` |
| Xác suất mưa | `h[i].pop` |
| Lượng mưa (nếu có) | `h[i].rain["1h"]` |
| Tuyết (nếu có) | `h[i].snow["1h"]` |
| Nền màn chi tiết (cùng biến thể Home) | `current.weather[0].id`, `current.weather[0].icon` |

### 6.3 S9 — Chi tiết theo ngày (chỉ `daily`)

| Chỉ số UI | Field |
|---|---|
| Tab ngày (thứ + ngày) | `d[i].dt` (+ `timezone_offset`) |
| Thẻ ngày: glyph, mô tả | `d[i].weather[0]` (`id`, `icon`, `description`) |
| Thẻ ngày: cao / thấp | `d[i].temp.max`, `d[i].temp.min` |
| Thẻ ngày: tóm tắt (chỉ khi app = `en`) | `d[i].summary` |
| Cảm giác thực (ngày) | `d[i].feels_like.day` |
| Sáng / Chiều / Tối | `d[i].temp.morn`, `d[i].temp.day`, `d[i].temp.eve` |
| Chỉ số UV | `d[i].uvi` |
| Xác suất mưa | `d[i].pop` |
| Lượng mưa | `d[i].rain` |
| Tuyết | `d[i].snow` |
| Độ ẩm | `d[i].humidity` |
| Điểm sương | `d[i].dew_point` |
| Gió "{tốc độ} · {tên hướng}" | `d[i].wind_speed`, `d[i].wind_deg` |
| Gió giật | `d[i].wind_gust` |
| Áp suất | `d[i].pressure` |
| Mây che phủ | `d[i].clouds` |

Field có trong payload nhưng chưa có UI dùng (giữ cho R-02 "giữ đủ" / dùng sau): `temp.night`, `feels_like.morn/eve/night`,
`current.rain`/`snow`, `alerts[].tags`, `air.dt`, `Condition.main`.

### 6.4 S5 — Thêm vị trí (geo)

| UI | Endpoint / field |
|---|---|
| Danh sách quốc gia (tên dịch ở app) | `GET /v1/geo/countries` → `countries[]` |
| Thành phố theo quốc gia, giảm theo dân số | `GET /v1/geo/cities` → `cities[].name`, `.lat`, `.lon`, `.population` |
| Kết quả tìm kiếm + phụ đề tên quốc gia | `GET /v1/geo/search` → `cities[].name`, `cities[].country` |
| Phụ đề "{tỉnh/vùng}" | **không có** — API không trả vùng; design-spec S5 (ĐX) cho phép chỉ hiện tên |

---

## 7. Điểm mở / gap (chưa chốt — không tự quyết)

| # | Điểm | Trạng thái |
|---|---|---|
| G1 | Lỗi nội bộ (HTTP 500) không có `code` trong R-10 | App xử lý như "Khác" (S10b). Thêm code mới cần Change Request |
| G2 | Giới hạn số kết quả `/v1/geo/search` (và có trả `geonameid`/vùng hành chính không) | **Đã chốt** 2026-11-29 (`.context/decisions.md` #14): tối đa **20** kết quả, đông dân nhất trước; **không** trả `geonameid`/vùng (§4.3). Đổi limit không đổi shape; thêm `geonameid`/vùng sau = field optional (R-10) |
| G3 | Mapping OWM HTTP 401 → `quota_exceeded` hay `upstream_unavailable` | **Đã chốt** 2026-12-01 (`.context/decisions.md` #42): 401 → 503 `upstream_unavailable`, message cố định, chi tiết chỉ vào log (§3.2) |
| G4 | `lang` thiếu/ngoài 9 → `en`; thiếu `X-Install-Id` → rate limit theo IP; geo không rate limit | **Đã chốt** 2026-11-29 — `.context/decisions.md` #6, #10 |
| G5 | Header `Retry-After` cho 429 | Spec không yêu cầu — không có trong contract |
| G6 | Casing field không thống nhất: weather/geo dùng snake_case (theo OWM), `/v1/me` dùng camelCase (`productId`, `expiresAt`, `willRenew`, `billingRef`) | **Đã chốt** 2026-12-01 (`.context/decisions.md` #52): giữ camelCase cho `/v1/me`, as-built ở §4A. Weather/geo giữ snake_case |
