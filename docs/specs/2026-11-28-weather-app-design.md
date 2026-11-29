# Design: Android Weather App (Expo RN + Rust API) có quảng cáo + gói bỏ quảng cáo
Date: 2026-11-28
Status: Approved (2026-11-28) · Amended & approved 2026-11-29 (xem §Amendment 2026-11-29)

> Nguồn: `.context/brainstorm-log.md` (Q1–Q17) + `docs/MONETIZATION_PLAYBOOK.md` (private, git-ignored).
> Tài liệu này chỉ ghi **tên biến môi trường**, không ghi giá trị key.

## Overview
App xem thời tiết **chỉ Android**, không đăng nhập. Frontend **Expo (React Native, TypeScript, dev build)**,
backend **Rust (Axum) + Postgres**. Doanh thu từ **banner + interstitial** (AppLovin MAX) và **gói subscription
"bỏ quảng cáo"** (Google Play Billing), triển khai theo playbook nhưng **lược bỏ toàn bộ phần currency**.

## Problem Statement
User cần xem nhanh thời tiết hiện tại + dự báo + chỉ số chi tiết cho vị trí GPS hoặc các thành phố đã lưu, bằng
ngôn ngữ và đơn vị của mình, và được báo trước mưa / thời tiết nguy hiểm. Owner cần app kiếm tiền bằng quảng cáo
mà không lộ API key và không vượt quota/chi phí dữ liệu thời tiết.

## Approach
- **Expo + dev build** (không phải Dioxus mặc định của template): playbook viết cho Expo/RN → dùng thẳng SDK RN
  chính thức của AppLovin MAX, Play Billing, Firebase, Adjust, UMP. Loại bỏ rủi ro FFI Rust↔Kotlin.
- **Backend Rust bắt buộc**, vì 2 ràng buộc độc lập:
  1. Playbook §6.5: server verify giao dịch Play **trước** khi acknowledge.
  2. Key OpenWeatherMap không được nằm trong APK; quota OWM (1.000 call/ngày free, vượt trả theo call) chỉ kiểm
     soát được bằng cache phía server theo toạ độ làm tròn.
- **Nguồn dữ liệu:** OpenWeatherMap One Call 3.0 + Air Pollution API. Danh sách quốc gia/thành phố: GeoNames
  `cities15000` (OWM geocoding chỉ tìm theo tên, không liệt kê thành phố theo quốc gia).
- **Thông báo:** server push qua **FCM** (cron backend), không dùng background task trên máy (Doze làm trễ/mất).

Phương án bị loại: (B) app gọi thẳng OWM với key trong APK — lộ key, quota không kiểm soát;
(C) Dioxus + Kotlin bridge — rủi ro tích hợp SDK native dưới WebView cao, playbook không dùng được trực tiếp.

## Architecture

```
apps/mobile  (Expo SDK mới nhất, TypeScript, expo-dev-client, expo prebuild + config plugins)
  ├─ app/ (navigation)   Onboarding · Home · Locations · Settings · Paywall
  ├─ weather/            API client + cache offline + chuyển đổi đơn vị/định dạng
  ├─ locations/          GPS (foreground) + danh sách vị trí lưu
  ├─ settings/           store cài đặt (persist trên máy)
  ├─ i18n/               9 ngôn ngữ
  ├─ ads/                ads-config · ads-service (file DUY NHẤT import SDK MAX) · ad-events · ads-store
  │                      banner-host + banner-policy · interstitial + policy + triggers · revenue
  ├─ ui/tap-gate         interstitial cho "ads user"
  ├─ lib/external-activity
  ├─ billing/            file DUY NHẤT import SDK billing; connect/products/purchase/verify/restore/reconcile
  ├─ premium/            paywall + paywall-triggers
  ├─ push/               FCM token + đăng ký thông báo với backend
  └─ startup/            startup-sequence
          │ HTTPS, header X-Install-Id (UUID ẩn danh sinh trên máy)
          ▼
crates/api  (Rust, Axum, tokio, reqwest rustls, sqlx, Dockerfile)
  ├─ weather   → OWM One Call 3.0 + Air Pollution, cache in-memory theo (lat,lon làm tròn 2 số lẻ, lang), TTL 10'
  ├─ geo       → GeoNames cities15000 nạp lúc khởi động (file data đi kèm image)
  ├─ me/billing→ Google Play Developer API (subscriptionsv2), billingRef = HMAC(install_id)
  └─ notify    → cron 15': cảnh báo mưa + alerts; cron theo phút cho tóm tắt hàng ngày; gửi qua FCM HTTP v1
          │
       Postgres: installs, play_subscriptions, billing_events, push_subscriptions
```

- `crates/core`, `crates/tools` = tooling của template, giữ nguyên trong workspace, tách biệt khỏi app.
- Repo layout: `apps/mobile/` (Node, package manager chốt ở config), `crates/api/` (Cargo workspace member).

## Components

### Backend endpoints (`/v1`)
| Method | Path | Mục đích |
|---|---|---|
| GET | `/v1/weather?lat&lon&lang` | Gộp One Call (current, minutely, hourly 48h, daily 8d, alerts) + Air Pollution → JSON chuẩn hoá, **đơn vị metric** |
| GET | `/v1/geo/countries` | Danh sách mã ISO quốc gia có thành phố |
| GET | `/v1/geo/cities?country=XX` | Thành phố của quốc gia (tên, lat, lon, dân số) sắp theo dân số |
| GET | `/v1/geo/search?q=` | Tìm thành phố theo tên (prefix, không dấu) |
| GET | `/v1/me` | `{ vip: {active, productId, expiresAt, willRenew}, billingRef }` |
| POST | `/v1/billing/verify` | Verify purchase Play, gắn vào install, trả VIP + `firstPurchase` |
| PUT | `/v1/push` | Đăng ký/cập nhật: FCM token, toạ độ làm tròn, timezone, ngôn ngữ, loại thông báo bật, giờ tóm tắt |
| DELETE | `/v1/push` | Huỷ đăng ký (tắt thông báo) |
| GET | `/healthz` | Health check |

- Mọi field response mới phải **optional** (playbook §2.2 — tương thích app cũ/server cũ).
- Lỗi trả `{ error: { code, message } }`; code: `upstream_unavailable`, `quota_exceeded`, `invalid_params`,
  `purchase_invalid`, `not_found`.

### Màn hình app
- **Onboarding** (lần đầu, có banner, không interstitial/paywall): Ngôn ngữ (9, tên mỗi ngôn ngữ bằng chính nó)
  → Quyền vị trí (từ chối → chọn thành phố tay) → °C/°F → Home.
- **Home** (theo vị trí đang chọn, vuốt ngang đổi vị trí, kéo xuống làm mới):
  - Header: ngày giờ (theo định dạng cài đặt, timezone của vị trí), tên vị trí, "Cập nhật lúc HH:MM".
  - Hiện tại: nhiệt độ, cảm giác thực tế, mô tả tình trạng mây/thời tiết (OWM `lang`) + icon.
  - Dự báo theo giờ (48h): nhiệt độ, icon, xác suất mưa.
  - Dự báo theo ngày (8 ngày): cao/thấp, icon, xác suất + lượng mưa.
  - Dự báo mưa: lượng mưa 60 phút tới (minutely), xác suất/lượng mưa hôm nay.
  - Chi tiết: AQI (1–5 + PM2.5/PM10/O₃/NO₂), độ ẩm, UV, tầm nhìn, điểm sương, mây che phủ (%).
  - Mặt trời/mặt trăng: mọc/lặn, pha trăng (`moon_phase` của OWM daily).
  - Gió & áp suất (widget, **không bản đồ**): la bàn hướng gió, tốc độ, gió giật, áp suất.
  - Cảnh báo nguy hiểm (nếu có `alerts`).
- **Locations:** mục "Vị trí hiện tại (GPS)" + danh sách đã lưu (thêm/xoá/sắp xếp); thêm bằng Quốc gia → Thành phố
  hoặc ô tìm kiếm.
- **Settings:**
  - Thông báo: bật/tắt chung + 3 loại (tóm tắt hàng ngày + giờ, mặc định 07:00; cảnh báo mưa 1–2h tới; cảnh báo nguy hiểm).
  - Tự động làm mới: Tắt · 30' · 1h · 3h · 6h · 12h · 1 ngày (mặc định 1h) — áp dụng khi app đang mở / quay lại app
    (dữ liệu cũ hơn chu kỳ → tự tải lại).
  - Ngôn ngữ: `en, vi, id, hi, zh, ru, ja, pt, es`.
  - Đơn vị/định dạng: nhiệt độ (°C/°F), giờ (12h/24h), ngày (DD/MM/YYYY · MM/DD/YYYY · YYYY-MM-DD), lượng mưa
    (mm/in), tốc độ gió (km/h · m/s · mph · knots · Beaufort), áp suất (hPa · mbar · inHg · mmHg), tầm nhìn (km/mi).
  - "Gỡ quảng cáo" (paywall), Restore, Ad privacy choices (chỉ vùng GDPR), Terms, Privacy, phiên bản.
- **Paywall** (full-screen modal, playbook §6.2): weekly (trial nếu Play có offer) + yearly (pre-select); monthly ẩn
  khi ID trống. Lợi ích: "Không banner và quảng cáo xen kẽ" + "Hỗ trợ nhà phát triển". **Cấm** chữ "unlimited", "no ads".

### Monetization (playbook đã lược)
| Thành phần | Quy tắc |
|---|---|
| Banner | 1 banner ở root, collapse (height 0, `autoRefresh=false`) chứ không unmount ở: paywall, consent, bàn phím mở, dưới full-screen ad. Chỉ chiếm chỗ sau `onAdLoaded` đầu tiên (§5.3). Unmount chỉ khi VIP/ads off. |
| Interstitial | `maybeShowThen(trigger, next)` quyết định đồng bộ (§5.4). Trigger: chuyển màn (tab/push/pop), đổi vị trí, đóng paywall không mua, quay lại từ nền ≥10 s khi paywall không mở được. Gap `INTERSTITIAL_GAP` 90 s; không cap ngày. Không bao giờ trong onboarding/consent/paywall/trước khi bước paywall khởi động xong. |
| Ads user | Sau 3 lần đóng paywall không mua (lưu trên máy, xoá khi VIP) → mọi nút là trigger, gap 30 s; nút `noInterstitial` (mua/restore/"Gỡ quảng cáo", xin quyền vị trí, ad privacy, bật thông báo) không trigger. |
| Paywall tự mở | Khởi động (startup step 3) + mỗi lần quay lại từ nền ≥10 s, không cooldown. Never-when theo §6.3 (external-activity, full-screen ad, sheet mở, VIP/unknown, billing off, onboarding). |
| VIP | Không banner/interstitial. Trạng thái VIP unknown → không hiện ads (trừ onboarding hiện banner). |
| Revenue | Mọi impression revenue > 0 → Firebase `ad_impression` + Adjust `trackAdRevenue('applovin_max_sdk')`. `Aj_Purchase` chỉ lần mua đầu. Adjust khởi động sau consent. Không link AdMob↔Firebase. Không gửi user id cho ad SDK. |
| Consent | UMP qua MAX terms-and-privacy flow lúc khởi động; GDPR/unknown → tắt chia sẻ bên thứ ba, `eea=1`. |
| Không có | Currency/GEM, check-in, wheel, rewarded, native/MREC, intro slides, câu hỏi profile, app-open ad. |

### Startup sequence (playbook §3, đã lược)
1. Ads consent + init (≤ 30 s) → start Adjust với kết quả consent → preload interstitial.
2. Billing connect + products (≤ 15 s) → reconcile purchases.
3. Launch paywall (non-VIP, billing on, không ở onboarding).
4. Xin quyền thông báo (sau khi paywall đóng, chỉ khi user đã bật thông báo / lần đầu).

## Data Flow
- **Thời tiết:** app → `/v1/weather` (lat/lon của vị trí, `lang` theo ngôn ngữ app) → backend kiểm cache
  (key: lat/lon làm tròn 2 số lẻ ≈ 1,1 km + lang; TTL 10') → miss: gọi One Call + Air Pollution song song → chuẩn hoá
  → cache → trả. App lưu bản mới nhất mỗi vị trí vào storage (offline), convert đơn vị khi render.
- **Vị trí:** GPS chỉ ở foreground (không xin `ACCESS_BACKGROUND_LOCATION`). Toạ độ GPS cuối cùng lưu lại cho push.
- **VIP:** `install_id` sinh lần đầu, lưu storage. `/v1/me` → cache local; verify thành công ghi VIP vào cache ngay
  (ads dừng lập tức) rồi refetch. Reconcile mỗi lần mở + khi foreground nếu lần trước > 24h.
- **Push:** bật thông báo → xin quyền → lấy FCM token → `PUT /v1/push` (toạ độ vị trí đang chọn làm tròn,
  timezone, lang, loại bật, giờ tóm tắt). Đổi vị trí/ngôn ngữ/cài đặt → PUT lại. Backend cron gom theo toạ độ làm
  tròn (dùng chung cache weather), gửi FCM; chống gửi trùng: mỗi alert id 1 lần, cảnh báo mưa tối đa 1 lần / 3h /
  thiết bị, tóm tắt 1 lần/ngày theo timezone của thiết bị. Token FCM invalid → xoá đăng ký.
- **Postgres tables:** `installs(install_id, billing_ref, created_at)`, `play_subscriptions(token, product_id,
  install_id, expires_at, acknowledged, superseded_by)`, `billing_events` (idempotency RTDN/verify),
  `push_subscriptions(install_id, fcm_token, lat, lon, tz, lang, kinds, summary_time, last_rain_alert_at,
  last_summary_date, sent_alert_ids)`.

## Error Handling
- Mất mạng → hiện cache + banner trạng thái "Ngoại tuyến — cập nhật lúc HH:MM"; không có cache → màn lỗi + Thử lại.
- OWM lỗi/hết quota → backend trả cache cũ (kể cả quá TTL, đánh dấu `stale: true`); không có → 503
  `upstream_unavailable`/`quota_exceeded`.
- Air Pollution lỗi nhưng One Call OK → trả weather, `air: null` (app ẩn thẻ AQI).
- Từ chối quyền GPS / GPS tắt → dùng vị trí lưu; chưa có vị trí nào → mở chọn thành phố.
- Billing: verify lỗi mạng/5xx → không finish, retry lần mở sau; giá chưa biết → chưa verify (§11.10); trước khi
  mua kiểm tra purchase Play đang giữ (tránh bán gói thứ hai).
- Ads: áp dụng đủ 13 pitfall §11 (listener toàn cục 1 lần, coi ad đã đóng 1 s sau khi app active lại, tính lại cờ
  full-screen từ tất cả ad đang mở, không unmount banner, …).
- Backend: timeout upstream 8 s; rate limit theo install_id trên `/v1/weather` (vd 60 req/phút).

## Testing Strategy
- **Backend (`cargo test`):** chuẩn hoá payload OWM (fixture JSON), cache key làm tròn + TTL + stale fallback,
  geo search (không dấu, prefix), billing verify với Play API mock (valid/expired/pending/đã sở hữu), idempotency
  `billing_events`, logic chọn thiết bị cần push (giờ tóm tắt theo timezone, chống trùng mưa/alert).
- **App (Jest):** chuyển đổi đơn vị/định dạng (mọi lựa chọn), i18n đủ key ở 9 ngôn ngữ (test so key với `en`),
  interstitial policy (gap, route loại trừ, ads user, noInterstitial), paywall triggers (never-when), banner policy.
- **Lint/typecheck:** `cargo fmt/clippy`; `tsc --noEmit` + ESLint.
- **Thiết bị thật:** dev build, MAX test device (sandbox), Play license test account (mua/restore/cài lại/huỷ/pending),
  test ads qua mobile data.

## Implementation Phases
| Phase | Scope | Done when |
|---|---|---|
| 1. Foundation | Monorepo, `crates/api` skeleton + `/healthz` + Dockerfile, Expo app skeleton + navigation, i18n 9 ngôn ngữ, settings store, CI lint/test | CI xanh; app chạy dev build; đổi ngôn ngữ/đơn vị lưu được |
| 2. Weather core | Proxy OWM + cache, geo GeoNames, Home đầy đủ, Locations, Onboarding, offline cache, auto-refresh | Mọi chỉ số hiển thị đúng đơn vị; offline hiện cache; quota: 2 user cùng toạ độ chỉ 1 lần gọi OWM |
| 3. Ads | Consent, banner host, interstitial + triggers, ads user + tap-gate, revenue Firebase/Adjust, Crashlytics | Banner không nhảy layout; interstitial đúng gap/loại trừ; event thấy trong DebugView |
| 4. Billing + Paywall | Postgres + migrations, `/v1/me`, `/v1/billing/verify`, billing lifecycle, paywall + triggers | Mua/restore/cài lại/huỷ/pending pass với tài khoản test; VIP tắt ads ngay |
| 5. Notifications | `/v1/push`, cron, FCM, UI cài đặt thông báo | Nhận đủ 3 loại trên thiết bị thật; không gửi trùng |
| 6. Release | Checklist §11.11, AAB ký upload key, store listing 9 ngôn ngữ, Privacy Policy (FCM + toạ độ làm tròn) | Bundle đúng ID, không test device, Adjust `production` |

## Env vars (chỉ tên — giá trị trong `.env.local` / secret của nơi deploy)
- **App (`apps/mobile/.env.local`):** `APPLOVIN_SDK_KEY`, `EXPO_PUBLIC_MAX_ANDROID_BANNER_ID`,
  `EXPO_PUBLIC_MAX_ANDROID_INTERSTITIAL_ID`, `EXPO_PUBLIC_MAX_TEST_DEVICE_IDS`, `EXPO_PUBLIC_ADJUST_APP_TOKEN`,
  `EXPO_PUBLIC_ADJUST_PURCHASE_EVENT_TOKEN`, `EXPO_PUBLIC_ADJUST_ENVIRONMENT`, `EXPO_PUBLIC_SUB_WEEKLY_ID`,
  `EXPO_PUBLIC_SUB_YEARLY_ID`, `EXPO_PUBLIC_SUB_MONTHLY_ID`, `EXPO_PUBLIC_API_URL`. AdMob App ID qua config plugin.
  `google-services.json` git-ignored.
- **Backend:** `DATABASE_URL`, `OWM_API_KEY`, `BILLING_REF_SECRET`, `GOOGLE_PLAY_PACKAGE`,
  `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, `FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_JSON`, `WEATHER_CACHE_TTL_SECS`.

## Out of Scope
Đăng nhập/tài khoản, iOS, desktop, bản đồ thời tiết (gió/áp suất/mưa dạng map), currency/GEM, check-in, wheel,
rewarded/native/MREC ads, intro slides, widget màn hình chính Android, thông báo thường trực, vị trí nền.

## Amendment 2026-11-29 — mẫu design đã duyệt
Nguồn: mẫu design (canvas, user duyệt 2026-11-29). Design foundations theo PDF "Weather App — Premium Android UI"
(hệ Aether, tối); bố cục/nút theo ảnh chụp app tham chiếu (chỉ lấy bố cục, **không** dùng tên/icon/hình minh hoạ
của app đó). Mục này **bổ sung/ghi đè** các mục tương ứng ở trên.

- **Điều hướng:** menu ngăn kéo (nút ☰ trái header) + nút "+" phải header (thêm vị trí). Mục menu: Vị trí ·
  Gỡ quảng cáo · Cài đặt · Đánh giá · Chia sẻ. Đánh giá = Google Play In-App Review (fallback mở trang Play);
  Chia sẻ = share sheet Android với link Play. Cả hai là external-activity + `noInterstitial`.
- **Home:** thứ tự khối theo mẫu: header → dòng dự báo mưa 60' → hero (icon + nhiệt độ cỡ 80 + cao/thấp +
  cảm giác thực + mô tả) → theo giờ (link "Thêm") → theo ngày (link "Thêm") → chất lượng không khí → chi tiết →
  mặt trời & mặt trăng → gió & áp suất. Banner cố định đáy.
- **Màn mới:** Chi tiết theo giờ (tab giờ, chỉ số giờ OWM) và Chi tiết theo ngày (tab ngày, tóm tắt ngày + chỉ số
  ngày OWM). Chỉ hiển thị chỉ số OWM One Call 3.0 cung cấp — **không** nhiệt độ bóng đèn ướt, cloud ceiling, mưa đá.
- **Nền đổi theo thời tiết:** gradient tự vẽ theo tình trạng — 4 kiểu: nắng/ít mây ban ngày · âm u/sương mù ban ngày ·
  mưa · đêm — không dùng hình minh hoạ bên thứ ba.
- **VIP:** mục "Gỡ quảng cáo" (menu + Cài đặt) đổi thành "Gói của bạn" (trạng thái gói + link quản lý trên Google Play).
- **°F mặc định** khi vùng máy là US (onboarding chọn sẵn, vẫn đổi được).
- **Giao diện:** tối (Aether, mặc định của PDF) + **sáng** (bảng màu sáng suy ra từ Aether). Cài đặt "Giao diện":
  Theo hệ thống (mặc định) · Sáng · Tối.
- **Ngôn ngữ:** thêm lựa chọn **"Tự động"** (mặc định) = theo ngôn ngữ máy nếu thuộc 9 ngôn ngữ, không thì `en`.
  Onboarding: "Tự động (<ngôn ngữ đang áp dụng>)" là mục đầu, chọn sẵn.
- **Quay lại từ Đánh giá/Chia sẻ** (external-activity): không bật paywall, không bật interstitial.
- **Định dạng ngày:** thêm `YYYY/MM/DD`.
- **Quảng cáo:** giữ nguyên — chỉ banner đáy + interstitial; **không** native ad chèn nội dung, **không** quảng cáo
  chéo trong menu. **Không** bản đồ (giữ Out of Scope).

## Open Questions
1. Tên app + Android package name (tạm `com.example.weather`) — phải chốt trước khi tạo Firebase app + Play Console.
2. Nơi deploy backend (Railway / Docker VPS / khác) — chốt ở bước DevOps.
3. Đăng ký OWM One Call 3.0 ("One Call by Call", cần thẻ) + kiểm tra quota Air Pollution trên gói đang dùng.
4. Tên thành phố: dùng tên GeoNames (tên gốc/tiếng Anh); tên quốc gia dịch đủ 9 ngôn ngữ. Cần bản địa hoá tên thành phố không?
5. Thời lượng trial weekly + giá (Play Console; playbook: weekly 6.99 USD, yearly 99 USD).
6. Copy pháp lý GDPR, Privacy Policy URL, Terms URL.
