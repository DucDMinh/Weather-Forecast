# Tiến độ — Weather App

> **File tự sinh — đừng sửa tay.** Nguồn: `.context/progress.json` (sự thật về trạng thái) + `tasks/weather-app/` + `docs/diagrams/layer-plan.md`.
> Sinh lại: `node scripts/gen-progress.mjs`. Quy ước cập nhật tiến độ: xem `README.md` § Tiến độ.

- **Task xong:** 34/73
- **Layer đang mở:** 4 / 15 (layer 0–15)
- Mỗi layer kết thúc bằng checkpoint duyệt; layer N+1 chỉ bắt đầu khi layer N xong + được duyệt.

## Tổng quan layer

| Layer | Nội dung | Trạng thái |
|---|---|---|
| 0 | Scaffold + contract · api skeleton · Expo app · API_SPEC.md (3) | ✅ xong |
| 1 | Foundations · normalizer+fixture provider · cache · rate limit · geo · theme · settings+units · i18n en/vi · api client · TS types · CI (10) | ✅ xong |
| 2 | /v1/weather + UI kit + data · route · primitives · feedback · controls · backdrop/glyph · weather store/offline · locations/GPS (8) | ✅ xong |
| 3 | Screens · Home khối A/B1/B2/B3 · Chi tiết giờ · Chi tiết ngày · Vị trí · Thêm vị trí · Cài đặt · App shell+drawer (10) | ✅ xong |
| 4 | Home ráp + Onboarding + hướng dẫn demo + chống lạm dụng API (4) | 🔄 2/5 ← đang mở |
| 5 | Không chặn OQ · OWM provider thật (smoke: OQ#3) · i18n 7 ngôn ngữ ×3 · policy thuần ads/paywall/external · Postgres + stub (9) | ⏳ chưa làm |
| 6 | Native monetization foundation (1) · OQ#1 | ⏳ chưa làm |
| 7 | ads-service+consent · analytics · Đánh giá/Chia sẻ (3) · OQ#1 | ⏳ chưa làm |
| 8 | BannerHost · interstitial+TapGate · revenue (3) · OQ#1 | ⏳ chưa làm |
| 9 | Startup step 1 + nối ads + test thiết bị (1) · OQ#1 | ⏳ chưa làm |
| 10 | Billing DB · billing SDK · Paywall · VIP store (4) · OQ#8 OQ#9 | ⏳ chưa làm |
| 11 | /v1/me · /v1/billing/verify · purchase/restore/reconcile (3) · OQ#8 OQ#9 | ⏳ chưa làm |
| 12 | Gói của bạn + Cài đặt KHÁC · startup 2-3 + paywall triggers (2) · OQ#8 OQ#9 | ⏳ chưa làm |
| 13 | /v1/push · select · FCM · push client · UI thông báo (5) · OQ#7 | ⏳ chưa làm |
| 14 | Cron · startup 4 + push sync (2) · OQ#7 | ⏳ chưa làm |
| 15 | Release: R-70 audit · AAB · store listing (3) · OQ#1 #2 #3 #6 | ⏳ chưa làm |

## Layer 0 — ✅ xong

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-0/task-01](../tasks/weather-app/layer-0-task-01.md) | Backend skeleton `crates/api` (Axum) + /healthz + error contract + module stubs | ✅ | STRICT PASS (round 1) | 2026-11-29 |
| [layer-0/task-02](../tasks/weather-app/layer-0-task-02.md) | Mobile scaffold `apps/mobile` (Expo + TS + dev client + expo-router) + settings schema | ✅ | STRICT PASS (round 1) | 2026-11-29 |
| [layer-0/task-03](../tasks/weather-app/layer-0-task-03.md) | Hợp đồng API `docs/API_SPEC.md` (payload chuẩn hoá /v1/weather, geo, lỗi) | ✅ | STRICT PASS (round 2) | 2026-11-29 |

## Layer 1 — ✅ xong

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-1/task-01](../tasks/weather-app/layer-1-task-01.md) | Weather domain: OWM model + normalizer + provider trait + FixtureProvider | ✅ | STRICT PASS (round 1) | 2026-11-29 |
| [layer-1/task-02](../tasks/weather-app/layer-1-task-02.md) | Weather cache in-memory: key toạ độ làm tròn + TTL + stale + single-flight | ✅ | NORMAL PASS (round 1) | 2026-11-29 |
| [layer-1/task-03](../tasks/weather-app/layer-1-task-03.md) | Rate limit theo `X-Install-Id` (layer Axum) | ✅ | STRICT PASS (round 1) | 2026-11-29 |
| [layer-1/task-04](../tasks/weather-app/layer-1-task-04.md) | Geo: nạp GeoNames `cities15000` + `/v1/geo/countries\|cities\|search` | ✅ | STRICT PASS (round 1) | 2026-11-29 |
| [layer-1/task-05](../tasks/weather-app/layer-1-task-05.md) | Theme: design tokens (tối/sáng) + ThemeProvider (system/light/dark) | ✅ | STRICT PASS (round 1) | 2026-11-29 |
| [layer-1/task-06](../tasks/weather-app/layer-1-task-06.md) | Settings store (persist) + chuyển đổi đơn vị & định dạng | ✅ | NORMAL PASS (round 1) | 2026-11-29 |
| [layer-1/task-07](../tasks/weather-app/layer-1-task-07.md) | i18n: hạ tầng i18next + resolver "Tự động" + copy demo en/vi (namespace theo màn) | ✅ | STRICT PASS (round 1) | 2026-11-29 |
| [layer-1/task-08](../tasks/weather-app/layer-1-task-08.md) | API client + install id (`X-Install-Id`) + parse lỗi R-10 | ✅ | STRICT PASS (round 1) | 2026-11-29 |
| [layer-1/task-09](../tasks/weather-app/layer-1-task-09.md) | Weather TS types + fixture chuẩn hoá + map mã OWM → biến thể nền | ✅ | STRICT PASS (round 1) | 2026-11-29 |
| [layer-1/task-10](../tasks/weather-app/layer-1-task-10.md) | CI GitHub Actions (api + mobile) | ✅ | STRICT PASS (round 3) | 2026-11-29 |

## Layer 2 — ✅ xong

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-2/task-01](../tasks/weather-app/layer-2-task-01.md) | `GET /v1/weather`: validation + cache + stale + rate limit + chọn provider | ✅ | STRICT PASS (round 1) | 2026-11-30 |
| [layer-2/task-02](../tasks/weather-app/layer-2-task-02.md) | UI primitives: Card, SectionHeader, ScreenHeader, PillButton, IconButton | ✅ | STRICT PASS (round 1) | 2026-11-30 |
| [layer-2/task-03](../tasks/weather-app/layer-2-task-03.md) | UI feedback: Skeleton, StateView (empty/error), StatusBanner, BannerSlot (placeholder) | ✅ | STRICT PASS (round 1) | 2026-11-30 |
| [layer-2/task-04](../tasks/weather-app/layer-2-task-04.md) | UI controls: SettingRow, SegmentedControl, OptionSheet | ✅ | STRICT PASS (round 2) | 2026-11-30 |
| [layer-2/task-05](../tasks/weather-app/layer-2-task-05.md) | UI controls 2: SearchField, Tabs, StatTile | ✅ | STRICT PASS (round 1) | 2026-11-30 |
| [layer-2/task-06](../tasks/weather-app/layer-2-task-06.md) | WeatherBackdrop (gradient theo thời tiết) + WeatherGlyph (icon SVG tự vẽ) | ✅ | NORMAL PASS (round 1) | 2026-11-30 |
| [layer-2/task-07](../tasks/weather-app/layer-2-task-07.md) | Weather store: tải theo vị trí + cache offline + chính sách tự làm mới | ✅ | STRICT PASS (round 2) | 2026-11-30 |
| [layer-2/task-08](../tasks/weather-app/layer-2-task-08.md) | Locations store + GPS foreground + geo API client | ✅ | STRICT PASS (round 2) | 2026-11-30 |

## Layer 3 — ✅ xong

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-3/task-01](../tasks/weather-app/layer-3-task-01.md) | Home khối A: HomeHeader, dòng mưa 60' + MinutelyChart, Hero hiện tại, AlertCard | ✅ | STRICT PASS (round 1) | 2026-11-30 |
| [layer-3/task-02](../tasks/weather-app/layer-3-task-02.md) | Home khối B1: HourlyStrip + DailyList (link "Thêm") | ✅ | NORMAL PASS (round 1) | 2026-11-30 |
| [layer-3/task-03](../tasks/weather-app/layer-3-task-03.md) | Home khối B2: AqiGauge + DetailList | ✅ | NORMAL PASS (round 1) | 2026-11-30 |
| [layer-3/task-04](../tasks/weather-app/layer-3-task-04.md) | Home khối B3: SunMoonCard + WindCompass | ✅ | NORMAL PASS (round 2) | 2026-11-30 |
| [layer-3/task-05](../tasks/weather-app/layer-3-task-05.md) | Màn Chi tiết theo giờ (S8) | ✅ | NORMAL PASS (round 1) | 2026-11-30 |
| [layer-3/task-06](../tasks/weather-app/layer-3-task-06.md) | Màn Chi tiết theo ngày (S9) | ✅ | STRICT PASS (round 1) | 2026-11-30 |
| [layer-3/task-07](../tasks/weather-app/layer-3-task-07.md) | Màn Vị trí (S4, S4a sửa/xoá/sắp xếp, S4b quyền GPS tắt, S11 chưa có vị trí) | ✅ | STRICT PASS (round 2) | 2026-11-30 |
| [layer-3/task-08](../tasks/weather-app/layer-3-task-08.md) | Màn Thêm vị trí (S5): tìm kiếm · Quốc gia → Thành phố | ✅ | NORMAL PASS (round 1) | 2026-11-30 |
| [layer-3/task-09](../tasks/weather-app/layer-3-task-09.md) | Màn Cài đặt (S6, S6a) — phần demo: tự làm mới, ngôn ngữ, giao diện, đơn vị | ✅ | NORMAL PASS (round 1) | 2026-11-30 |
| [layer-3/task-10](../tasks/weather-app/layer-3-task-10.md) | App shell: root providers + cổng onboarding + menu ngăn kéo (Vị trí, Cài đặt) + BannerSlot root | ✅ | STRICT PASS (round 2) | 2026-11-30 |
| [layer-3/task-11](../tasks/weather-app/layer-3-task-11.md) | Gom helper thuần trùng lặp vào `@/weather/format` (refactor, không đổi hành vi) | ✅ | STRICT PASS (round 1) | 2026-11-30 |

## Layer 4 — 🔄 2/5

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-4/task-01](../tasks/weather-app/layer-4-task-01.md) | Màn Home hoàn chỉnh: pager vị trí, kéo làm mới, tự làm mới, offline/lỗi/skeleton | ✅ | STRICT PASS (round 1) | 2026-11-30 |
| [layer-4/task-02](../tasks/weather-app/layer-4-task-02.md) | Onboarding 3 bước: Ngôn ngữ → Quyền vị trí → °C/°F | ✅ | NORMAL PASS (round 1) | 2026-11-30 |
| [layer-4/task-03](../tasks/weather-app/layer-4-task-03.md) | Hướng dẫn chạy demo + checklist nghiệm thu demo | ⏳ |  |  |
| [layer-4/task-04](../tasks/weather-app/layer-4-task-04.md) | Chống lạm dụng `/v1/weather`: trần theo IP + giới hạn cache server | ⏳ |  |  |
| [layer-4/task-05](../tasks/weather-app/layer-4-task-05.md) | Dọn dẹp sau Layer 3 — IconButton màu, autofocus S5, a11y chất ô nhiễm, giới hạn cache, test chập chờn | ⏳ |  |  |

## Layer 5 — ⏳ chưa làm

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-5/task-01](../tasks/weather-app/layer-5-task-01.md) | OWM provider thật (One Call 3.0 + Air Pollution song song, timeout 8 s) | ⏳ |  |  |
| [layer-5/task-02](../tasks/weather-app/layer-5-task-02.md) | i18n: dịch đủ id, hi, zh (mọi namespace demo) | ⏳ |  |  |
| [layer-5/task-03](../tasks/weather-app/layer-5-task-03.md) | i18n: dịch đủ ru, ja (mọi namespace demo) | ⏳ |  |  |
| [layer-5/task-04](../tasks/weather-app/layer-5-task-04.md) | i18n: dịch đủ pt, es (mọi namespace demo) | ⏳ |  |  |
| [layer-5/task-05](../tasks/weather-app/layer-5-task-05.md) | Interstitial policy + ads-user tap-gate policy (logic thuần) | ⏳ |  |  |
| [layer-5/task-06](../tasks/weather-app/layer-5-task-06.md) | Banner policy (logic thuần) | ⏳ |  |  |
| [layer-5/task-07](../tasks/weather-app/layer-5-task-07.md) | Paywall triggers never-when (logic thuần) | ⏳ |  |  |
| [layer-5/task-08](../tasks/weather-app/layer-5-task-08.md) | External-activity tracker | ⏳ |  |  |
| [layer-5/task-09](../tasks/weather-app/layer-5-task-09.md) | Postgres foundation (sqlx) + migration `installs` + stub module Phase 4/5 | ⏳ |  |  |

## Layer 6 — ⏳ chưa làm

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-6/task-01](../tasks/weather-app/layer-6-task-01.md) | Nền tảng native monetization: package ID thật, MAX, Adjust, Firebase (Analytics, Crashlytics), In-App Review | ⏳ |  |  |

## Layer 7 — ⏳ chưa làm

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-7/task-01](../tasks/weather-app/layer-7-task-01.md) | ads-service (file DUY NHẤT import MAX) + consent UMP + Adjust sau consent | ⏳ |  |  |
| [layer-7/task-02](../tasks/weather-app/layer-7-task-02.md) | Analytics wrapper: Firebase events + Adjust events/revenue + Crashlytics | ⏳ |  |  |
| [layer-7/task-03](../tasks/weather-app/layer-7-task-03.md) | Menu ngăn kéo: Đánh giá (In-App Review) + Chia sẻ (share sheet) | ⏳ |  |  |

## Layer 8 — ⏳ chưa làm

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-8/task-01](../tasks/weather-app/layer-8-task-01.md) | BannerHost thật thay ruột BannerSlot | ⏳ |  |  |
| [layer-8/task-02](../tasks/weather-app/layer-8-task-02.md) | Interstitial runner `maybeShowThen` + trigger hooks + TapGate | ⏳ |  |  |
| [layer-8/task-03](../tasks/weather-app/layer-8-task-03.md) | Revenue: impression revenue → Firebase + Adjust | ⏳ |  |  |

## Layer 9 — ⏳ chưa làm

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-9/task-01](../tasks/weather-app/layer-9-task-01.md) | Startup sequence step 1 + nối ads vào root/navigation + kiểm thiết bị thật | ⏳ |  |  |

## Layer 10 — ⏳ chưa làm

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-10/task-01](../tasks/weather-app/layer-10-task-01.md) | Migration billing (`play_subscriptions`, `billing_events`) + repo installs | ⏳ |  |  |
| [layer-10/task-02](../tasks/weather-app/layer-10-task-02.md) | App billing: SDK wrapper (file DUY NHẤT import SDK billing) — connect + products | ⏳ |  |  |
| [layer-10/task-03](../tasks/weather-app/layer-10-task-03.md) | Màn Paywall (S7) + copy 9 ngôn ngữ không chứa "unlimited"/"no ads" | ⏳ |  |  |
| [layer-10/task-04](../tasks/weather-app/layer-10-task-04.md) | VIP store (cache local `/v1/me`, trạng thái unknown) + client `/v1/me` | ⏳ |  |  |

## Layer 11 — ⏳ chưa làm

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-11/task-01](../tasks/weather-app/layer-11-task-01.md) | `GET /v1/me` | ⏳ |  |  |
| [layer-11/task-02](../tasks/weather-app/layer-11-task-02.md) | Play Developer API client + `POST /v1/billing/verify` (idempotent) | ⏳ |  |  |
| [layer-11/task-03](../tasks/weather-app/layer-11-task-03.md) | App billing lifecycle: purchase → verify → finish, restore, reconcile | ⏳ |  |  |

## Layer 12 — ⏳ chưa làm

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-12/task-01](../tasks/weather-app/layer-12-task-01.md) | Cài đặt KHÁC + "Gói của bạn" (S12) + mục drawer Gỡ quảng cáo | ⏳ |  |  |
| [layer-12/task-02](../tasks/weather-app/layer-12-task-02.md) | Startup step 2–3 + paywall auto triggers + VIP tắt ads + test license tester | ⏳ |  |  |

## Layer 13 — ⏳ chưa làm

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-13/task-01](../tasks/weather-app/layer-13-task-01.md) | Migration `push_subscriptions` + `PUT/DELETE /v1/push` | ⏳ |  |  |
| [layer-13/task-02](../tasks/weather-app/layer-13-task-02.md) | Logic chọn thiết bị gửi (thuần): tóm tắt theo timezone, chống trùng mưa/alert | ⏳ |  |  |
| [layer-13/task-03](../tasks/weather-app/layer-13-task-03.md) | FCM HTTP v1 sender (service account) | ⏳ |  |  |
| [layer-13/task-04](../tasks/weather-app/layer-13-task-04.md) | App push client: quyền thông báo + FCM token + API push | ⏳ |  |  |
| [layer-13/task-05](../tasks/weather-app/layer-13-task-05.md) | Cài đặt: nhóm Thông báo (S6) + field settings thông báo | ⏳ |  |  |

## Layer 14 — ⏳ chưa làm

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-14/task-01](../tasks/weather-app/layer-14-task-01.md) | Cron backend: 15' cảnh báo mưa + alerts, theo phút cho tóm tắt (dùng chung cache weather) | ⏳ |  |  |
| [layer-14/task-02](../tasks/weather-app/layer-14-task-02.md) | App: startup step 4 + đồng bộ đăng ký push khi đổi vị trí/ngôn ngữ/cài đặt | ⏳ |  |  |

## Layer 15 — ⏳ chưa làm

| Task | Nội dung | Trạng thái | Review | Ngày |
|---|---|---|---|---|
| [layer-15/task-01](../tasks/weather-app/layer-15-task-01.md) | Bảo mật & quyền riêng tư: audit key/secret + nội dung Privacy Policy | ⏳ |  |  |
| [layer-15/task-02](../tasks/weather-app/layer-15-task-02.md) | Cấu hình release: AAB ký upload key, Adjust production, gỡ test device | ⏳ |  |  |
| [layer-15/task-03](../tasks/weather-app/layer-15-task-03.md) | Store listing 9 ngôn ngữ | ⏳ |  |  |
