---
spec_version: 1.6.0
updated_at: 2026-12-04
source: docs/specs/2026-11-28-weather-app-design.md (Approved 2026-11-28 · Amendment 2026-11-29 approved)
status: greenfield — chưa có code app
---

# SPECIFICATIONS — Android Weather App (Expo RN + Rust API)

> Spec khởi tạo từ design doc đã approve. Mỗi `R-xx` ghi **Nguồn** = mục trong design doc (`design §…`).
> Chỗ chưa chốt = `[cần xác nhận]` (Open Questions), **không** điền giá trị giả định.
> Tài liệu chỉ ghi **tên** env var / tham số playbook, không ghi giá trị key/ID.
> Playbook tham chiếu: `docs/MONETIZATION_PLAYBOOK.md` (private, git-ignored) — chỉ dẫn theo số §.

## 0. Phạm vi & quyết định nền

- Nền tảng: **chỉ Android**, không đăng nhập. App: Expo (SDK mới nhất, TypeScript, expo-dev-client, prebuild + config plugins) ở `apps/mobile/`. Backend: Rust Axum + Postgres ở `crates/api/` (crate `weather-api`). `crates/core`, `crates/tools` = tooling template, giữ nguyên. (design §Approach, §Architecture)
- Tên app: **"Live Weather, Rain & AQI"** (Play Store; nhãn launcher "Live Weather"), Android package **`app.liveweather.android`** — user chốt 2026-12-01 (OQ#1, decision #53). Nơi deploy backend `[cần xác nhận]` (OQ#2).
- **Out of scope:** đăng nhập/tài khoản, iOS, desktop, bản đồ thời tiết, currency/GEM, check-in, wheel, rewarded/native/MREC, app-open ad, intro slides, câu hỏi profile, widget màn hình chính, thông báo thường trực, vị trí nền. (design §Out of Scope)

### 0.1 Quyết định thay thế brainstorm-log (design doc thắng)
| Brainstorm | Spec (theo design doc) |
|---|---|
| Q4: dùng OWM geocoding + tile bản đồ | Danh sách quốc gia/thành phố từ **GeoNames `cities15000`**; **không** bản đồ (Q5) |
| Q14: auto-refresh chạy nền theo chu kỳ (tối thiểu 15') | Auto-refresh **chỉ khi app đang mở / quay lại app**; không background task trên máy |
| Q17: cron backend 15–30' | Cron cảnh báo **15'**; cron theo phút cho tóm tắt hàng ngày |

---

## 1. Backend API (`crates/api`, prefix `/v1`)

### R-00 Project skeleton (Phase 1)
- `crates/api` (crate `weather-api`, member Cargo workspace): Axum + tokio skeleton, config từ env, Dockerfile.
- `apps/mobile`: Expo (SDK mới nhất, TypeScript, expo-dev-client) + navigation (Onboarding · Home · Chi tiết theo giờ · Chi tiết theo ngày · Locations · Settings · Paywall; menu ngăn kéo — R-25), pnpm (`node-linker=hoisted`).
- Nguồn: design §Architecture, Phase 1.
- AC: `cargo build -p weather-api` + Docker build pass; app chạy được bằng dev build; CI (R-71) xanh.

### R-01 Health check
`GET /healthz` → 200 khi service chạy. Nguồn: design §Backend endpoints.
- AC: trả 200; dùng cho deploy health check.

### R-02 Weather proxy
`GET /v1/weather?lat&lon&lang` → gộp OWM One Call 3.0 (current, minutely, hourly 48h, daily 8d, alerts) + Air Pollution, chuẩn hoá JSON, **đơn vị metric**. Gọi 2 nguồn song song. Nguồn: design §Backend endpoints, §Data Flow.
- AC: payload chuẩn hoá đúng với fixture JSON OWM; thiếu/sai `lat`/`lon` → 400 `invalid_params`.
- Payload chuẩn hoá **giữ đủ** các field `hourly`/`daily` mà R-21, R-26, R-27 dùng (kể cả `daily.summary`, `temp`/`feels_like` theo buổi, `rain`/`snow`, `wind_gust`, `moonrise`/`moonset`/`moon_phase`); AC: test fixture kiểm từng field có mặt.
- `lang` app → mã OWM: `zh` → `zh_cn`; các mã còn lại giữ nguyên.
- Air Pollution lỗi nhưng One Call OK → trả weather với `air: null`.

### R-03 Weather cache & quota
Cache in-memory key = (lat, lon làm tròn 2 số lẻ ≈ 1,1 km, lang); TTL = `WEATHER_CACHE_TTL_SECS` (mặc định 600 s). Nguồn: design §Data Flow, §Error Handling.
- AC: 2 request cùng toạ độ làm tròn + lang trong TTL → chỉ 1 lần gọi OWM.
- OWM lỗi / hết quota → trả cache cũ kể cả quá TTL, kèm `stale: true`; không có cache → 503 `upstream_unavailable` hoặc `quota_exceeded`.
- Timeout upstream 8 s.
- Trần số key cache = `WEATHER_CACHE_MAX_ENTRIES` (mặc định 5000). Cache đầy mà cần thêm key mới → bỏ các key không được request trong 1 TTL trước, còn đầy thì bỏ key ít dùng gần nhất (LRU); key đang có fetch dở dang không bị bỏ. Nguồn: decision #20, #37.

### R-04 Rate limit
Rate limit theo `X-Install-Id` trên `/v1/weather` (~60 req/phút). Nguồn: design §Error Handling.
- **Trần theo IP nguồn:** ngoài bucket theo `X-Install-Id`, mỗi IP nguồn bị giới hạn `RATE_LIMIT_IP_PER_MIN` (mặc định 300 req/phút) trên `/v1/weather`, tính chung mọi install id của IP đó. Vượt → cùng 429 `rate_limited`. Request bị từ chối không được tính. `/healthz` và `/v1/geo/*` không bị rate limit. Nguồn: decision #20, #37.
- AC: vượt ngưỡng → 429 `rate_limited` (R-10); request khác install không bị ảnh hưởng.
- AC: 1 IP xoay nhiều install id vượt trần IP → 429 `rate_limited`; IP khác không bị ảnh hưởng.
- **Rate limit cho billing (decision #58):** `POST /v1/billing/verify` (mặc định 10 req/phút/install) và `GET /v1/me` (mặc định 60 req/phút/install) có limiter RIÊNG, mỗi nhóm một bucket độc lập với `/v1/weather`, cùng trần IP `RATE_LIMIT_IP_PER_MIN`. Vượt → 429 `rate_limited` và **không** gọi Play API. AC: vượt limit trên verify/me → 429 và Play 0 lần gọi; traffic billing không làm giảm budget `/v1/weather` và ngược lại.
- Ghi chú triển khai: IP lấy từ TCP peer. Chạy sau reverse proxy / load balancer cần trusted proxy + `X-Forwarded-For` (layer-14-task-04, decision #39) — chưa làm tới khi chốt nơi deploy (OQ#2).

### R-05 Geo — quốc gia / thành phố / tìm kiếm
Dữ liệu GeoNames `cities15000` nạp lúc khởi động (file data đi kèm image). Nguồn: design §Backend endpoints, §Approach.
- `GET /v1/geo/countries` → danh sách mã ISO quốc gia có thành phố.
- `GET /v1/geo/cities?country=XX` → thành phố (tên, lat, lon, dân số) sắp giảm dần theo dân số; mã không tồn tại → 404 `not_found`.
- `GET /v1/geo/search?q=` → tìm theo prefix tên, **không phân biệt dấu/hoa thường**.
- AC: test search không dấu + prefix pass.
- Tên thành phố = tên GeoNames; bản địa hoá tên thành phố `[cần xác nhận]` (OQ#4). Tên quốc gia dịch ở app (R-22).

### R-06 Install identity & VIP status
`X-Install-Id` = UUID ẩn danh sinh trên máy lần đầu. `GET /v1/me` → `{ vip: {active, productId, expiresAt, willRenew}, billingRef }`; `billingRef = HMAC(install_id, BILLING_REF_SECRET)`. Nguồn: design §Backend endpoints, §Data Flow.
- AC: install mới → `vip.active=false`; billingRef ổn định cho cùng install_id.
- Thứ tự triển khai: **sinh `install_id` + gửi header `X-Install-Id`** làm ở Phase 2 (cần cho R-04, R-30); `/v1/me` + bảng `installs` ở Phase 4.

### R-07 Billing verify
`POST /v1/billing/verify` → verify purchase qua Google Play Developer API (subscriptionsv2) **trước** khi acknowledge, gắn vào install, trả VIP + `firstPurchase`. Idempotent qua `billing_events`. **`firstPurchase` theo INSTALL (decision #60):** `true` chỉ khi install chưa từng có sự kiện `verify` của một token khác; resubscribe/đổi gói trên cùng install (token mới) → `false`; replay cùng token → `false`; restore token cũ trên install mới (OQ#8) → `false`. Giới hạn: install mới (cài lại app) mua token MỚI vẫn `true` vì không có tài khoản. Nguồn: design §Approach (playbook §6.5), §Backend endpoints.
- AC (test với Play API mock): valid → VIP active; expired → không VIP; pending → không acknowledge; gửi lặp cùng token → không tạo bản ghi trùng.
- Token đã gắn install khác / đã sở hữu (cài lại, đổi máy): **chuyển sang install mới** — install verify/restore sau cùng sở hữu token, install cũ mất VIP ở lần `/v1/me` kế tiếp (OQ#8, decision #52). `superseded_by` dùng cho chuỗi token Play (`linkedPurchaseToken`: token mới thay token cũ).
- Cập nhật `expiresAt`/`willRenew` sau huỷ/gia hạn: **re-query Play API** khi `/v1/me` gặp bản ghi đã hết hạn **mà chưa được xác nhận sau lúc hết hạn** hoặc `last_verified_at` quá `PLAY_REQUERY_TTL_SECS`, và khi app reconcile; **không** dùng RTDN (OQ#9, decision #52, tinh chỉnh decision #58). Phần gọi Play nối ở layer-8-task-01.
- **Giới hạn gọi Play (decision #58):** subscription đã được Play xác nhận hết hạn chỉ bị hỏi lại theo TTL, không phải mọi request. Play lỗi/timeout khi re-query → ghi nhận lần thử, **không thử lại** token đó trong cửa sổ backoff; chỉ 1 lời gọi Play đồng thời cho mỗi token; re-query trong `/v1/me` có deadline ngắn và quá hạn thì trả dữ liệu DB hiện có. `/v1/billing/verify` giữ timeout đủ cho người đang chờ xác nhận mua (worst case 8 s lấy OAuth + 8 s request). Các giá trị 10/60 req/phút, backoff 300 s, deadline `/v1/me` 3 s và bảng backoff tối đa 4096 token (đầy thì ngừng ghi lần lỗi mới) là hằng trong code; chỉ `PLAY_REQUERY_TTL_SECS` và `RATE_LIMIT_IP_PER_MIN` cấu hình qua env. Backoff/single-flight theo từng process (nhiều instance không chia sẻ). **Client (R-60/R-61):** 429/503/timeout từ verify là lỗi tạm — giữ giao dịch chưa finish và retry có backoff, không coi là `purchase_invalid`; `/v1/me` trả 429 → giữ VIP hiện có.
- Token không hợp lệ → `purchase_invalid`.

### R-08 Push registration
`PUT /v1/push` đăng ký/cập nhật: FCM token, toạ độ làm tròn, timezone, lang, loại thông báo bật, giờ tóm tắt. `DELETE /v1/push` huỷ đăng ký. Nguồn: design §Backend endpoints, §Data Flow.
- AC: PUT lặp → upsert theo install_id; DELETE → không còn được chọn gửi.

### R-09 Notification cron
Cron 15': cảnh báo mưa (mưa trong 1–2h tới) + cảnh báo nguy hiểm (OWM `alerts`); cron theo phút cho tóm tắt hàng ngày theo giờ + timezone của thiết bị. Gom theo toạ độ làm tròn, dùng chung cache weather (R-03); gửi qua FCM HTTP v1. Nguồn: design §Data Flow.
- Chống trùng: mỗi alert id gửi 1 lần / thiết bị; cảnh báo mưa tối đa 1 lần / 3h / thiết bị; tóm tắt 1 lần/ngày theo timezone thiết bị.
- FCM token invalid → xoá đăng ký.
- Toạ độ đăng ký làm tròn 2 số lẻ (cùng key cache R-03).
- Điều kiện "mưa trong 1–2h tới" (nguồn minutely/hourly, ngưỡng mm hoặc xác suất, cửa sổ thời gian) + nội dung tóm tắt hàng ngày `[GIẢ ĐỊNH — Decision 62]` (OQ#7): mưa ≥ 0,5 mm trong 60 phút tới (minutely) hoặc pop ≥ 60% trong 2 giờ tới (hourly) và hiện không mưa; tóm tắt = nhiệt độ cao/thấp + xác suất mưa + tình trạng chính. Hằng số, đổi sau được.
- AC: unit test logic chọn thiết bị (giờ tóm tắt theo timezone, chống trùng mưa/alert) pass; thiết bị thật nhận đủ 3 loại.

### R-10 Contract chung
- Mọi field response mới phải **optional** (tương thích app/server cũ — playbook §2.2).
- Lỗi: `{ error: { code, message } }`, code ∈ `upstream_unavailable` (503), `quota_exceeded` (503), `invalid_params` (400), `purchase_invalid` (400), `not_found` (404), `rate_limited` (429). Nguồn: design §Backend endpoints; `rate_limited` + HTTP status là bổ sung của spec để R-04 nhất quán.

### R-11 Persistence (Postgres, migration versioned sqlx)
Bảng: `installs(install_id, billing_ref, created_at)`, `play_subscriptions(token, product_id, install_id, expires_at, will_renew, acknowledged, superseded_by, last_verified_at)`, `billing_events` (idempotency verify; không RTDN — decision #52), `push_subscriptions(install_id, fcm_token, lat, lon, tz, lang, kinds, summary_time, last_rain_alert_at, last_summary_date, sent_alert_ids)`. Nguồn: design §Data Flow.
- AC: `sqlx migrate run` sạch trên DB rỗng; migration gate theo `.context/project-config.md`.

---

## 2. App — màn hình

### R-20 Onboarding
Lần đầu mở: chọn Ngôn ngữ — mục đầu "Tự động (<tên ngôn ngữ đang áp dụng>)" được chọn sẵn và lưu giá trị `auto`; chọn 1 trong 9 ngôn ngữ (tên viết bằng chính nó) lưu mã cố định (R-23) → xin quyền vị trí (từ chối → chọn thành phố tay) → °C/°F (chọn sẵn °F khi vùng máy là US, còn lại °C) → Home. Có banner; **không** interstitial/paywall trong onboarding. Nguồn: design §Màn hình app.
- AC: hoàn tất onboarding 1 lần, lần mở sau vào thẳng Home; lựa chọn được lưu.

### R-21 Home
Theo vị trí đang chọn; vuốt ngang đổi vị trí; kéo xuống làm mới. Nguồn: design §Màn hình app, §Amendment 2026-11-29.
- Thứ tự khối (theo mẫu đã duyệt): header → [cảnh báo nguy hiểm — chỉ khi có `alerts`] → dòng dự báo mưa 60' → hiện tại (nhiệt độ, cao/thấp hôm nay, cảm giác thực, mô tả + icon) → theo giờ → theo ngày → chất lượng không khí → chi tiết → mặt trời & mặt trăng → gió & áp suất. Banner cố định đáy (R-41). Nền đổi theo thời tiết (R-28).
- AC: render test kiểm thứ tự khối, khối cảnh báo chỉ hiện khi có `alerts`, và chỉ 2 link "Thêm" (theo giờ, theo ngày).
- Header: nút menu (R-25), ngày giờ (định dạng theo cài đặt, timezone của vị trí), tên vị trí, "Cập nhật lúc HH:MM", nút "+" thêm vị trí (R-22).
- Link "Thêm" ở khối theo giờ → R-26; ở khối theo ngày → R-27. Các khối khác không có link "Thêm".
- Hiện tại: nhiệt độ, cao/thấp hôm nay, cảm giác thực tế, mô tả thời tiết (OWM `lang`) + icon.
- Theo giờ 48h: nhiệt độ, icon, xác suất mưa. Theo ngày 8 ngày: cao/thấp, icon, xác suất + lượng mưa.
- Dự báo mưa: lượng mưa 60 phút tới (minutely), xác suất/lượng mưa hôm nay.
- Chi tiết: AQI (1–5 + PM2.5/PM10/O₃/NO₂; ẩn thẻ khi `air: null`), độ ẩm, UV, tầm nhìn, điểm sương, mây che phủ %.
- Mặt trời/mặt trăng: mọc/lặn, pha trăng (`moon_phase`). Card trăng **luôn đủ 3 phần** "Trăng mọc · pha trăng · Trăng lặn": ngày không có sự kiện trăng mọc (hoặc lặn) — API vắng `moonrise`/`moonset` — vẫn giữ ô đó và hiện chữ trạng thái theo ngôn ngữ app (vi "Không mọc hôm nay" / "Không lặn hôm nay"), không ẩn ô; nhãn a11y đọc đúng trạng thái. AC: test render thiếu `moonrise`, thiếu `moonset`, thiếu cả hai (còn pha) → card đủ 3 phần, đúng chữ. Không đổi contract API (CR-001, 2026-12-01).
- Gió & áp suất (widget, **không bản đồ**): la bàn hướng gió, tốc độ, gió giật, áp suất.
- Cảnh báo nguy hiểm khi có `alerts` — khối nằm ngay dưới header.
- AC: mọi chỉ số hiển thị đúng đơn vị đang chọn.

### R-22 Locations
Mục "Vị trí hiện tại (GPS)" + danh sách đã lưu (thêm/xoá/sắp xếp); thêm bằng Quốc gia → Thành phố hoặc ô tìm kiếm (R-05). Tên quốc gia dịch đủ 9 ngôn ngữ. GPS **chỉ foreground** (không xin `ACCESS_BACKGROUND_LOCATION`); toạ độ GPS cuối cùng được lưu cho push. Nguồn: design §Màn hình app, §Data Flow.
- Từ chối quyền / GPS tắt → dùng vị trí lưu; chưa có vị trí nào → mở chọn thành phố.

### R-23 Settings
Nguồn: design §Màn hình app.
- Thông báo: bật/tắt chung + 3 loại: tóm tắt hàng ngày + giờ (mặc định 07:00), cảnh báo mưa 1–2h tới, cảnh báo nguy hiểm.
- Tự động làm mới: Tắt · 30' · 1h · 3h · 6h · 12h · 1 ngày (mặc định 1h) — xem R-31.
- Ngôn ngữ: **Tự động** (giá trị lưu `auto`, mặc định — theo ngôn ngữ máy nếu thuộc 9 ngôn ngữ, không thì `en`) · `en, vi, id, hi, zh, ru, ja, pt, es`. Nguồn: §Amendment 2026-11-29.
  - Resolver: lấy phần ngôn ngữ của locale máy (`pt-BR` → `pt`, `zh-TW`/`zh-CN`/`zh-Hans` → `zh`, `es-MX` → `es`…); không thuộc 9 → `en`.
  - Đang ở `auto` mà ngôn ngữ máy đổi → app áp dụng ngôn ngữ mới khi quay lại app, tải lại thời tiết với `lang` mới và `PUT /v1/push` lại (R-30, R-61).
  - AC: Jest test resolver (các locale trên + locale ngoài 9 → `en`).
- Giao diện: Theo hệ thống (mặc định) · Sáng · Tối — R-28.
- Đơn vị/định dạng: nhiệt độ °C/°F; giờ 12h/24h; ngày DD/MM/YYYY · MM/DD/YYYY · YYYY-MM-DD · YYYY/MM/DD; lượng mưa mm/in; gió km/h · m/s · mph · knots · Beaufort; áp suất hPa · mbar · inHg · mmHg; tầm nhìn km/mi.
- "Gỡ quảng cáo" (mở paywall) — với VIP đổi thành **"Gói của bạn"**: trạng thái gói (gói nào, hết hạn/gia hạn ngày — từ `/v1/me`) + link quản lý gói trên Google Play; áp dụng cả mục tương ứng trong menu ngăn kéo (R-25). Restore, Ad privacy choices (chỉ vùng GDPR), Terms, Privacy, phiên bản. URL Terms/Privacy `[cần xác nhận]` (OQ#6).
- AC: cài đặt persist trên máy; Jest test chuyển đổi đơn vị/định dạng cho **mọi** lựa chọn.

### R-24 Paywall
Full-screen modal (playbook §6.2): weekly (trial nếu Play có offer) + yearly (pre-select); monthly ẩn khi `EXPO_PUBLIC_SUB_MONTHLY_ID` trống. Lợi ích: "Không banner và quảng cáo xen kẽ" + "Hỗ trợ nhà phát triển". **Cấm** chữ "unlimited", "no ads". Trial/giá theo Play Console `[cần xác nhận]` (OQ#5). Nguồn: design §Màn hình app.
- AC: Jest test chuỗi paywall ở cả 9 locale không chứa "unlimited"/"no ads" (và bản dịch tương đương).

### R-25 Điều hướng — menu ngăn kéo
Nút ☰ ở header Home mở menu ngăn kéo: Vị trí (R-22) · Gỡ quảng cáo (R-24) · Cài đặt (R-23) · Đánh giá · Chia sẻ. Nguồn: §Amendment 2026-11-29.
- Đánh giá: Google Play In-App Review; không hiện được → mở trang app trên Play.
- Chia sẻ: share sheet Android với link Play của app.
- Đánh giá + Chia sẻ = **external-activity** (R-42 + R-44 never-when) và `noInterstitial` (R-43). In-App Review không trả kết quả hiển thị → coi là external-activity trong suốt lúc gọi API; fallback mở trang Play chỉ khi API báo lỗi.
- Không có mục quảng cáo chéo, widget, hay mục ngoài danh sách trên.
- Triển khai theo phase: khung menu + Vị trí + Cài đặt ở Phase 1; Đánh giá/Chia sẻ ở Phase 3 (cần package thật — OQ#1); mục Gỡ quảng cáo nối paywall ở Phase 4.
- AC (Phase 1): mở/đóng menu, điều hướng tới Vị trí/Cài đặt. AC (Phase 3/4): mở/đóng menu không là trigger interstitial; quay lại app từ Đánh giá/Chia sẻ không bật paywall hay interstitial (Jest test policy).

### R-26 Chi tiết theo giờ
Mở từ link "Thêm" khối theo giờ. Tab giờ (48h, chọn sẵn giờ hiện tại) + thẻ giờ đang chọn (nhiệt độ, icon, mô tả) + lưới chỉ số: cảm giác thực, độ ẩm, điểm sương, tầm nhìn, mây che phủ, UV, tốc độ gió, gió giật, hướng gió, xác suất mưa (+ lượng mưa/tuyết nếu có). Nguồn: §Amendment 2026-11-29.
- Chỉ dùng field OWM One Call 3.0 `hourly` — **không** nhiệt độ bóng đèn ướt, cloud ceiling, mưa đá.
- AC: mọi chỉ số đúng đơn vị đang chọn (R-23); field thiếu trong payload → ẩn ô đó.

### R-27 Chi tiết theo ngày
Mở từ link "Thêm" khối theo ngày. Tab ngày (8 ngày) + thẻ ngày đang chọn (icon, cao/thấp, mô tả, tóm tắt ngày `summary` nếu có — `summary` có thể không dịch theo `lang`: chỉ hiện khi ngôn ngữ app là `en`, ngôn ngữ khác ẩn) + danh sách: cảm giác thực (`feels_like.day`), nhiệt độ sáng/chiều/tối (`temp.morn`/`temp.day`/`temp.eve`), UV, xác suất mưa, lượng mưa, tuyết, độ ẩm, điểm sương, gió + hướng, gió giật, áp suất, mây che phủ. Nguồn: §Amendment 2026-11-29.
- Chỉ dùng field OWM One Call 3.0 `daily`; field thiếu → ẩn dòng.
- AC: như R-26.

### R-28 Giao diện & nền theo thời tiết
Nguồn: §Amendment 2026-11-29; cập nhật CR-014 2026-12-04 (ảnh nền + hiệu ứng kính).
- 2 giao diện: **Tối** (Aether: Midnight `#071426`, Surface `#10243A`, Raised `#17324D`, Sky `#73D9F7`, Violet `#A99BFF`, Success `#77D9B2`, nút chính `#6650A6`) và **Sáng** (bảng màu sáng suy ra từ Aether). Giá trị chi tiết = design tokens (`.context/design-spec.md`).
- Cài đặt Giao diện: Theo hệ thống (mặc định) · Sáng · Tối; đổi áp dụng ngay, persist.
- Nền Home (và màn chi tiết) đổi theo tình trạng thời tiết của vị trí: 4 biến thể — nắng/ít mây ban ngày · âm u/sương mù ban ngày · mưa (mưa, mưa phùn, dông, tuyết) · đêm — cho cả 2 giao diện. Nền là **ảnh bundled do chủ dự án cung cấp** (first-party: 4 ảnh, mỗi biến thể 1 ảnh dùng chung light/dark; đặt tại `apps/mobile/assets/backdrops/`), phủ cover toàn màn + lớp scrim/tint theo theme. Gradient hiện tại giữ làm **fallback** khi ảnh thiếu/không tải được. Không dùng ảnh minh hoạ bên thứ ba. Bảng map mã điều kiện OWM → biến thể nền ghi ở design-spec.
- Card/khối thông tin và header trên Home + màn chi tiết dùng **hiệu ứng kính** (blur + tint theo theme + viền sáng; `expo-blur`, fallback nền bán trong suốt khi blur không hỗ trợ). Đổi biến thể nền → crossfade 400 ms; reduce motion đổi tức thì.
- Chữ trên nền ảnh phải đạt tương phản ≥ 4.5:1 (chữ thường) / ≥ 3:1 (chữ lớn, đồ hoạ) tại điểm xấu nhất của ảnh dưới chữ sau scrim/tint; chữ trong card kính đạt ≥ 4.5:1 trên nền tint. Giá trị đo ghi trong design-spec.
- Task R-28 chỉ bắt đầu sau khi `.context/design-spec.md` đã có (bước Design).
- AC: Jest test map mã OWM → biến thể nền; test ảnh thiếu/lỗi → fallback gradient; test glass fallback khi blur không hỗ trợ; đổi Giao diện cập nhật toàn app không cần khởi động lại; đo tương phản trên 4 ảnh × 2 theme đạt ngưỡng.

---

## 3. App — dữ liệu & đa ngôn ngữ

### R-30 Weather client & offline
App gọi `/v1/weather` với lat/lon vị trí + `lang` theo ngôn ngữ app, header `X-Install-Id`; lưu bản mới nhất mỗi vị trí vào storage; convert đơn vị khi render. Nguồn: design §Data Flow, §Error Handling.
- Mất mạng → hiện cache + banner "Ngoại tuyến — cập nhật lúc HH:MM"; lỗi server (429/5xx) + có cache → hiện cache + banner "Không thể cập nhật — dữ liệu lúc HH:MM" (decision #16); không có cache → màn lỗi + "Thử lại".

### R-31 Auto-refresh
Khi app đang mở / quay lại app: dữ liệu cũ hơn chu kỳ cài đặt (tính theo `fetched_at` của server, kể cả bản `stale` — decision #17) → tự tải lại. "Tắt" → chỉ làm mới tay. Không chạy nền. Nguồn: design §Màn hình app (Settings), §0.1.

### R-32 i18n
9 ngôn ngữ `en, vi, id, hi, zh, ru, ja, pt, es`. Nguồn: design §Architecture, §Testing Strategy.
- AC: Jest test mọi locale có đủ key so với `en`.

---

## 4. Monetization (playbook đã lược currency)

### R-40 Ads consent & init
UMP qua MAX terms-and-privacy flow lúc khởi động; GDPR/unknown → tắt chia sẻ bên thứ ba, `eea=1`. Adjust khởi động **sau** consent. Không gửi user id cho ad SDK. `ads-service` là file **duy nhất** import SDK MAX. Nguồn: design §Monetization, §Architecture.

### R-41 Banner
1 banner ở root; collapse (height 0, `autoRefresh=false`), không unmount ở: paywall, consent, bàn phím mở, dưới full-screen ad. Chỉ chiếm chỗ sau `onAdLoaded` đầu tiên (playbook §5.3). Unmount chỉ khi VIP/ads off. Nguồn: design §Monetization.
- AC: banner không làm nhảy layout; Jest test banner policy.

### R-42 Interstitial
`maybeShowThen(trigger, next)` quyết định đồng bộ (playbook §5.4). Trigger: chuyển màn (tab/push/pop), đổi vị trí, đóng paywall không mua, quay lại từ nền ≥10 s khi paywall không mở được. Gap `INTERSTITIAL_GAP` = 90 s; không cap ngày. **Không bao giờ** trong onboarding/consent/paywall/trước khi bước paywall khởi động xong, và **không** khi quay lại app từ external-activity (Đánh giá, Chia sẻ, In-App Review, màn hệ thống xin quyền — R-25). Nguồn: design §Monetization.
- AC: Jest test gap, route loại trừ.

### R-43 Ads user & tap-gate
Sau 3 lần đóng paywall không mua (lưu trên máy, xoá khi VIP) → mọi nút là trigger, gap 30 s; nút `noInterstitial` (mua/restore/"Gỡ quảng cáo", xin quyền vị trí, ad privacy, bật thông báo, Đánh giá, Chia sẻ) không trigger. **Miễn trừ thêm (decision #61):** các hàng Cài đặt (`SettingRow`) và hàng chọn tuỳ chọn trong `OptionSheet` (đơn vị, giao diện, ngôn ngữ) coi như thuộc nhóm `noInterstitial` — không bọc TapGate. Nguồn: design §Monetization.
- AC: Jest test ads user + `noInterstitial`.

### R-44 Paywall triggers
Tự mở ở startup step 3 + mỗi lần quay lại từ nền ≥10 s, không cooldown. Lần cài đầu: paywall mở lần đầu sau khi xong onboarding và vào Home (brainstorm Q8). Never-when (playbook §6.3): external-activity, full-screen ad đang mở, sheet mở, VIP/unknown, billing off, onboarding. Nguồn: design §Monetization.
- AC: Jest test never-when.

### R-45 VIP gating
VIP → không banner/interstitial. VIP unknown → không hiện ads (trừ banner onboarding). Verify thành công ghi VIP vào cache local ngay (ads dừng lập tức) rồi refetch `/v1/me`. Nguồn: design §Monetization, §Data Flow.

### R-46 Revenue & analytics
Mọi impression revenue > 0 → Firebase `ad_impression` + Adjust `trackAdRevenue('applovin_max_sdk')`. `Aj_Purchase` chỉ lần mua đầu của install (`firstPurchase` theo install, R-07, decision #60). Crashlytics. Không link AdMob↔Firebase. Nguồn: design §Monetization, Phase 3.
- AC: event thấy trong Firebase DebugView; test thiết bị thật với MAX test device (sandbox) + test ads qua mobile data.

### R-47 Ads pitfalls
Áp dụng đủ 13 pitfall playbook §11 (listener toàn cục 1 lần; coi ad đã đóng 1 s sau khi app active lại; tính lại cờ full-screen từ tất cả ad đang mở; không unmount banner; …). Nguồn: design §Error Handling.

---

## 5. Billing (app)

### R-50 Billing lifecycle
`billing/` là file **duy nhất** import SDK billing: connect / products / purchase / verify (R-07) / restore / reconcile. Nguồn: design §Architecture, §Error Handling.
- Verify lỗi mạng/5xx → không finish transaction, retry lần mở sau; giá chưa biết → chưa verify (playbook §11.10); trước khi mua kiểm tra purchase Play đang giữ (tránh bán gói thứ hai).
- Reconcile mỗi lần mở + khi foreground nếu lần trước > 24h. "Mỗi lần mở" trừ khi đang trong cửa sổ backoff sau lỗi tạm (sàn 60 s, nhân đôi tới 15 phút; decision #58 + #61).
- AC: mua / restore / cài lại / huỷ / pending pass với Play license test account.

---

## 6. Startup & Push (app)

### R-60 Startup sequence (playbook §3, đã lược)
1. Ads consent + init (≤ 30 s) → start Adjust theo kết quả consent → preload interstitial.
2. Billing connect + products (≤ 15 s) → reconcile purchases.
3. Launch paywall (non-VIP, billing on, không ở onboarding).
4. Xin quyền thông báo (sau khi paywall đóng; chỉ khi user đã bật thông báo / lần đầu).
Nguồn: design §Startup sequence.
- Thứ tự triển khai: step 1 ở Phase 3 (Ads), step 2–3 ở Phase 4 (Billing), step 4 ở Phase 5 (Notifications).

### R-61 Push client
Bật thông báo → xin quyền → lấy FCM token → `PUT /v1/push` (toạ độ vị trí đang chọn làm tròn, timezone, lang, loại bật, giờ tóm tắt). Đổi vị trí/ngôn ngữ/cài đặt thông báo → PUT lại. Tắt → `DELETE /v1/push`. Nguồn: design §Data Flow.

---

## 7. Non-functional

### R-70 Bảo mật key & dữ liệu
- Key OWM chỉ ở backend (`OWM_API_KEY`), **không** nằm trong APK. `OWM_API_KEY` **bắt buộc** khi chạy backend (không còn chế độ demo/fixture khi chạy thật); thiếu → server không khởi động, lỗi nêu tên biến. Bộ fixture OWM chỉ là test double cho test/CI.
- Secret chỉ qua env / secret nơi deploy; `apps/mobile/.env.local`, `google-services.json`, `docs/MONETIZATION_PLAYBOOK.md` git-ignored.
- Privacy Policy phải nêu FCM token + toạ độ làm tròn lưu server.
- Env app: `APPLOVIN_SDK_KEY`, `EXPO_PUBLIC_MAX_ANDROID_BANNER_ID`, `EXPO_PUBLIC_MAX_ANDROID_INTERSTITIAL_ID`, `EXPO_PUBLIC_MAX_TEST_DEVICE_IDS`, `EXPO_PUBLIC_ADJUST_APP_TOKEN`, `EXPO_PUBLIC_ADJUST_PURCHASE_EVENT_TOKEN`, `EXPO_PUBLIC_ADJUST_ENVIRONMENT`, `EXPO_PUBLIC_SUB_WEEKLY_ID`, `EXPO_PUBLIC_SUB_YEARLY_ID`, `EXPO_PUBLIC_SUB_MONTHLY_ID`, `EXPO_PUBLIC_API_URL` (AdMob App ID qua config plugin).
- Env backend: `DATABASE_URL`, `OWM_API_KEY`, `BILLING_REF_SECRET`, `GOOGLE_PLAY_PACKAGE`, `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, `FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_JSON`, `PLAY_REQUERY_TTL_SECS` (mặc định `21600`, > 0 — số giây trước khi hỏi lại Play, decision #52/#58), `WEATHER_CACHE_TTL_SECS`, `GEONAMES_PATH` (bắt buộc — đường dẫn file GeoNames `cities15000`), `WEATHER_PROVIDER` (tuỳ chọn; chỉ chấp nhận `owm` — mặc định `owm`; giá trị khác, kể cả `fixture`, → lỗi khởi động; backend luôn lấy thời tiết thật, decision #57), `BIND_ADDR` (mặc định `0.0.0.0`), `PORT` (mặc định `8080`), `RATE_LIMIT_IP_PER_MIN` (mặc định `300`, > 0 — R-04), `WEATHER_CACHE_MAX_ENTRIES` (mặc định `5000`, > 0 — R-03).
Nguồn: design §Approach, §Env vars.

### R-71 Chất lượng & CI
`cargo fmt --check`, `cargo clippy -D warnings`, `cargo test`; `tsc --noEmit` + ESLint + Jest; CI GitHub Actions. Nguồn: design §Testing Strategy, Phase 1.

### R-72 Release
Checklist playbook §11.11; AAB ký upload key; bundle đúng package ID; không còn test device; Adjust `production`; store listing 9 ngôn ngữ. OWM One Call 3.0 đã đăng ký + quota Air Pollution kiểm tra `[cần xác nhận]` (OQ#3). Nguồn: design Phase 6.

---

## 8. Map phase → requirement
| Phase (design) | Requirements |
|---|---|
| 1. Foundation | R-00, R-01, R-10, R-23 (store + đơn vị + ngôn ngữ Tự động + Giao diện), R-25 (khung menu + Vị trí/Cài đặt), R-28 (theme tối/sáng — sau design-spec), R-32, R-71 |
| 2. Weather core | R-02, R-03, R-04, R-05, R-06 (chỉ install_id + header), R-20, R-21, R-22, R-26, R-27, R-28 (nền theo thời tiết), R-30, R-31 — **chặn bởi OQ#3** (key OWM One Call 3.0) |
| 3. Ads | R-25 (Đánh giá/Chia sẻ + external-activity), R-40, R-41, R-42, R-43, R-46, R-47, R-60 (step 1) |
| 4. Billing + Paywall | R-06 (`/v1/me`), R-07, R-11, R-24, R-25 (mục Gỡ quảng cáo → paywall), R-44, R-45, R-50, R-60 (step 2–3) — chốt OQ#8, OQ#9 trước |
| 5. Notifications | R-08, R-09, R-61, R-23 (UI thông báo), R-60 (step 4) — chốt OQ#7 trước |
| 6. Release | R-70, R-72 |

## 9. Open questions `[cần xác nhận]`
1. ~~Tên app + Android package~~ — **đã chốt 2026-12-01: "Live Weather, Rain & AQI", `app.liveweather.android`** (decision #53); còn chờ app Firebase cho package này (`google-services.json`). 2. Nơi deploy backend — bước DevOps. 3. Đăng ký OWM One Call 3.0 + quota Air Pollution — **chặn Phase 2**. 4. Bản địa hoá tên thành phố. 5. ~~Cách lấy product ID, giá và trial~~ — **đã chốt 2026-12-02** (decision #57). Product ID lấy từ env; giá và trial do Play Console cấu hình. 6. Copy GDPR, URL Privacy Policy / Terms. 7. Điều kiện cảnh báo mưa 1–2h + nội dung tóm tắt hàng ngày (R-09) — trước Phase 5. 8. ~~Xử lý token Play đã gắn install khác~~ — **đã chốt 2026-12-01: chuyển sang install mới** (decision #52). 9. ~~RTDN hay re-query~~ — **đã chốt 2026-12-01: re-query Play API** (decision #52).
