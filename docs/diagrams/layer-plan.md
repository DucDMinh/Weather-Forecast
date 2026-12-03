# Layer plan — Weather App (v2: 2 lane cho team 2 người)

> **Nguồn sự thật duy nhất** cho kế hoạch layer. Replan ngày 2026-11-30 do agent `graph` soạn, **user duyệt** (Decision 35 trong `.context/decisions.md`).
> Task files: `tasks/weather-app/layer-{N}-task-{NN}.md`, **15 layer (0–14)**. Layer 0–3 + layer-4-task-01/02 đã xong.
> Mỗi layer kết thúc bằng **⏸ HUMAN CHECKPOINT**. Layer N+1 chỉ mở khi Layer N PASS review + user duyệt (hoặc đóng một phần theo quy tắc gate, §6).
> Diagram HTML (archify) không sinh: archify chưa cài, nên dùng Mermaid ở §5.

## 0. Đã xong (Layer 0 – layer-4-task-02)

| Layer | Nội dung | Task |
|---|---|---|
| 0 | Scaffold + contract: crate `weather-api`, app Expo, `docs/API_SPEC.md` | 3 |
| 1 | Foundations: normalizer + fixture provider, cache, rate limit, geo, theme, settings + đơn vị, i18n en/vi, api client, TS types, CI | 10 |
| 2 | `/v1/weather` (fixture), UI kit, nền + glyph, weather store offline/auto-refresh, locations + GPS | 8 |
| 3 | Màn: Home khối A/B1/B2/B3, Chi tiết giờ/ngày, Vị trí, Thêm vị trí, Cài đặt, App shell + drawer (gồm L3-T11) | 11 |
| 4 (một phần) | layer-4-task-01 Home hoàn chỉnh (G1–G5), layer-4-task-02 Onboarding | 2 |

## 1. Tóm tắt replan 2026-11-30

| | Cũ (phần còn lại) | Mới (v2) |
|---|---|---|
| Layer còn lại | 12 (đuôi L4 + L5…L15) | **11** (đuôi L4 + L5…L14) |
| Task còn lại | 39 | **39** (gộp 1 cặp, tách 1 task, chuyển 3 phần AC; xem §3) |
| Cấu trúc layer | Chuỗi gần tuyến tính: L6 và L9 chỉ có 1 task, L13 có 5 task, lane không cân | **Mọi layer có đúng 2 lane (A/B)**, không phụ thuộc nhau trong layer, không chung file |
| Cách chia | Theo tầng kỹ thuật (policy thuần → service → UI → wiring) | **Theo lát dọc**: mỗi người giữ một mạch tính năng qua nhiều layer |
| Thứ tự | Demo → mở rộng → ads → billing → push → release | **Core hoàn chỉnh (L4–L5)** → nền móng không chặn OQ (L6) → ads ∥ billing (L7–L11) → push (L11–L13) → release (L14) |

**Phân vai lane** (cả hai đều fullstack, chỉ là thiên hướng):
- **Lane A**: chống lạm dụng + OWM thật, rồi mạch **Billing/VIP end-to-end** (Postgres → `/v1/me` → verify → SDK billing → purchase → Paywall → Cài đặt KHÁC → startup 2–3), rồi **push backend** (routes, select, cron), cuối cùng audit/Privacy/store listing.
- **Lane B**: dọn dẹp mobile sau L3 + dịch 5 ngôn ngữ, rồi mạch **Ads/analytics end-to-end** (policy → native SDK → ads-service → Banner/Interstitial/revenue → wiring startup step 1), rồi **kênh push** (FCM sender + push client + UI thông báo + sync), cuối cùng build AAB release.

**Ràng buộc thực thi (từ `.agent/loop.md` và `.agent/graph.md` Rule #3):** dispatcher chạy **mọi task trong 1 layer song song**. Nó chỉ tách wave khi 2 task khai **trùng file**, còn dependency trong cùng layer thì không biểu diễn được. Vì vậy:
- Trong một lane, các task của cùng layer **độc lập với nhau**. Bước nào phụ thuộc bước trước thì hoặc **gộp vào cùng 1 task**, hoặc **đẩy sang layer sau**.
- Lane = **quyền sở hữu của 1 người** (người đó chạy và duyệt builder cho các task trong lane), không phải 1 hàng đợi tuần tự.

## 2. Bảng layer (Layer 4–14)

ID lane-task: `L{layer}-{lane}{k}`, ví dụ `L7-A1`; file tương ứng ở bảng §2b. "Bổ sung" = file thực tế sẽ đụng mà task file cũ chưa khai; đã ghi vào `Files to Create/Modify` của file mới (đánh dấu "bổ sung replan 2026-11-30").

### Giai đoạn 1: Core hoàn chỉnh (không chặn OQ, trừ smoke OWM live)

| Layer | Lane A | Lane B | Dependency (layer trước) | Tiêu chí layer done | OQ gate |
|---|---|---|---|---|---|
| **L4 (đóng demo)** | **L4-A1** Chống lạm dụng `/v1/weather` (cũ L4-T04). File: `ratelimit.rs`, `weather/cache.rs`, `weather/mod.rs`, `tests/ratelimit.rs`, `tests/weather_api.rs`, `docs/API_SPEC.md`. *Bổ sung:* `config.rs` (tên env chốt sẵn: `RATE_LIMIT_IP_PER_MIN`, `WEATHER_CACHE_MAX_ENTRIES`). A1 **không** sửa README.<br>**L4-A2** Hướng dẫn demo + checklist (cũ L4-T03, có G13). File: `docs/DEMO.md`, `crates/api/README.md`, `apps/mobile/README.md`. README backend ghi luôn 2 env trên theo tên đã chốt, để A1 và A2 **không trùng file**. | **L4-B1** Dọn dẹp sau L3 (cũ L4-T05: G9, G10, G11, G12, G14, G16). File: `ui/IconButton.tsx`, `ui/SearchField.tsx`, `features/locations/{LocationsScreen,useUndoableDelete,AddLocationScreen}`, `app/add-location.tsx`, `features/home/AqiGauge.tsx`, `locales/{en,vi}/metrics.json`, `weather/store.ts` (+test), `ui/controls*.test.tsx`, `.context/error-memory.md` | L0–L3, L4-T01/T02 (đã xong) | Merge 2 lane; `cargo fmt/clippy/test` + `pnpm typecheck/lint/test` xanh; full jest chạy song song 3 lần không flaky (G14); user chạy hết `docs/DEMO.md` và **duyệt các lệch design G13** | none |
| **L5 (core hoàn chỉnh)** | **L5-A1** OWM provider thật (cũ L5-T01, giữ đủ AC spec-validator: làm tròn lat/lon 0.01, field int/float, message 503 cố định). File: `weather/owm.rs`, `provider.rs`, `weather/mod.rs`, `routes.rs`, `tests/owm_provider.rs`. *Bổ sung:* `config.rs` (báo lỗi khi thiếu `OWM_API_KEY`, nếu kiểm tra đặt ở config).<br>**L5-A2 (MỚI, tách từ L5-T02)** G8: số thập phân theo locale. *File thực tế (cũ chưa khai):* `src/weather/format.ts` (hoặc `units`), `DetailList`, `RainNowcast`, màn S8/S9 (`features/hourly`, `features/daily`), `WindCompass` + test en/vi. **Không thêm key i18n** (dùng `Intl`).<br>**L5-A3** Dịch pt, es (cũ L5-T04). File: `locales/{pt,es}/*`<br>**L5-A4 (follow-up, thêm 2026-12-01)** Chuẩn hoá es về es-ES (decision #44, reviewer L5-A3 MINOR 3). File: `locales/es/*.json` | **L5-B1** Dịch id, hi, zh (cũ L5-T02 **trừ G8**). File: `locales/{id,hi,zh}/*`.<br>**L5-B2** Dịch ru, ja (cũ L5-T03). File: `locales/{ru,ja}/*`.<br>B sở hữu `src/i18n/languages.ts` và `parity.test.ts` nếu cần sửa (A3 chỉ sửa `pt/index.ts`, `es/index.ts`).<br>**L5-B3** Không ghi đè dữ liệu đã lưu khi đọc storage lỗi (residual m6, decision #28/#40) + tách `AddLocationScreen` ≤ 300 dòng (thêm ở checkpoint L4, 2026-12-01). File: `storage/safeJsonStorage.ts` (+test), `locations/store.ts`, `settings/store.ts`, `features/locations/AddLocationScreen.tsx` (+ file con). | L4-A1 (decision #20: chống lạm dụng trước OWM thật), L4-B1 (key a11y en/vi đã chốt trước khi dịch) | Parity test đủ 9 ngôn ngữ; G8 test en/vi; wiremock OWM xanh; chạy lại `docs/DEMO.md` với 2–3 ngôn ngữ mới. Nếu OQ#3 đã xong: smoke live OWM có bằng chứng. **⏸ MILESTONE "CORE HOÀN CHỈNH"** | Smoke live trong L5-A1 chờ **OQ#3** (phần code không chặn) |

### Giai đoạn 2: Nền móng không chặn OQ

| Layer | Lane A | Lane B | Dependency | Tiêu chí layer done | OQ gate |
|---|---|---|---|---|---|
| **L6** | **L6-A1** Postgres (sqlx) + migration `0001_installs` + stub module Phase 4/5 + CI Postgres (cũ L5-T09). File: `Cargo.toml`, `Cargo.lock`, `lib.rs`, `config.rs`, `db.rs`, `migrations/0001_installs.sql`, `tests/db_migrate.rs`, `me.rs`, `installs.rs`, `billing/{mod,play,verify}.rs`, `notify/{mod,push_routes,select,fcm,cron}.rs`, `.github/workflows/ci.yml`. *Bổ sung:* khai báo trước crate cho Play OAuth/FCM JWT (vd `jsonwebtoken`) để **sau L6 không ai sửa `Cargo.toml` nữa**.<br>**L6-A2** Paywall triggers never-when, logic thuần (cũ L5-T07). File: `premium/paywallTriggers.ts` (+test). Giao cho A vì A làm Paywall/startup 2–3 sau này.<br>**L6-A3 (follow-up checkpoint L5, 2026-12-01)** Hardening storage trước release: dọn key `:corrupt:`, merge/migrate throw không treo cổng khởi động, giới hạn đọc lại khi I/O lỗi kéo dài (cần decision user), dọn mồ côi khi weather hồi phục giữa phiên, tách hàm. File: `storage/safeJsonStorage.ts` (+test), `locations/store.ts`, `settings/store.ts`, `weather/store.ts` (+test). | **L6-B1** Interstitial + ads-user tap-gate policy (cũ L5-T05). File: `ads/interstitialPolicy.ts` (+test).<br>**L6-B2** Banner policy (cũ L5-T06). File: `ads/bannerPolicy.ts` (+test).<br>**L6-B3** External-activity tracker (cũ L5-T08). File: `lib/externalActivity.ts` (+test).<br>**L6-B4 (follow-up checkpoint L5)** Parity test khoá đủ 9 ngôn ngữ complete. File: `i18n/parity.test.ts`. | L5 | `sqlx migrate run` sạch; server vẫn chạy khi không có `DATABASE_URL`; CI job api có Postgres xanh; jest policy xanh | none |

### Giai đoạn 3: Monetization (ads ∥ billing)

| Layer | Lane A (Billing/VIP) | Lane B (Ads/analytics) | Dependency | Tiêu chí layer done | OQ gate |
|---|---|---|---|---|---|
| **L7** | **L7-A1 (GỘP cũ L10-T01 + L11-T01)** Migration billing + repo installs + `GET /v1/me`. File: `migrations/0002_billing.sql`, `installs.rs`, `me.rs`, `tests/installs_repo.rs`, `tests/me_api.rs`, `docs/API_SPEC.md`. Lý do gộp: `/v1/me` phụ thuộc repo installs, không thể chạy song song trong cùng layer.<br>**L7-A2** VIP store + client `/v1/me` (cũ L10-T04), code theo contract `API_SPEC`, mock HTTP. File: `premium/vipStore.ts` (+test), `api/me.ts` | **L7-B1 (GỘP: cũ L6-T01 + phần cài deps của L10-T02 + phần cài deps của L13-T04)** Nền native: package ID thật, MAX, Adjust, Firebase (Analytics, Crashlytics, **Messaging/FCM**), In-App Review, **Play Billing lib**, **notifications lib**. File: `package.json`, `pnpm-lock.yaml`, `app.config.ts`, `.env.example`, `src/config/env.ts` (+test). Khai trước mọi biến `EXPO_PUBLIC_*` (gồm `SUB_*_ID`). **Sau L7 không ai sửa `package.json`/lockfile nữa.** | L6-A1 (Postgres, stub), L6-B* (policy) | `sqlx migrate run` sạch trên DB rỗng và DB có 0001; migration không destructive (nếu có thì gắn `HIGH_RISK_MIGRATION`); dev build Android chạy với package mới + Crashlytics test crash (bằng chứng, AC của L7-B1); `install --frozen-lockfile` + typecheck/lint/test xanh | A: **OQ#8, OQ#9** (A2: gate không chặn, user 2026-11-30). B: **OQ#1** (cứng) |
| **L8** | **L8-A1** Play Developer API client + `POST /v1/billing/verify` idempotent (cũ L11-T02). File: `billing/play.rs`, `billing/verify.rs`, `tests/billing_verify.rs`. *Bổ sung:* `config.rs` (env service account Play), `docs/API_SPEC.md` nếu có reconcile as-built. OQ#9 **đã chốt = re-query** (decision #52): task này nối Play client vào `me.rs`.<br>**L8-A2** Wrapper SDK billing: connect + products (cũ L10-T02 **trừ** phần sửa `package.json`/lockfile, đã chuyển sang L7-B1). File: `billing/billingSdk.ts` (+test) | **L8-B1** ads-service (file duy nhất import MAX) + consent UMP + Adjust sau consent (cũ L7-T01). File: `ads/{adsConfig,adsService,adEvents,adsStore}.ts` (+test).<br>**L8-B2** Analytics wrapper (cũ L7-T02). File: `analytics/analytics.ts` (+test).<br>**L8-B3** Drawer: Đánh giá + Chia sẻ (cũ L7-T03). File: `navigation/DrawerContent.tsx`, `lib/rateShare.ts` (+test), `locales/*/drawer.json` ×9 | L7-A1, L7-B1 | Test verify (Play mock) xanh; grep: chỉ 1 file import SDK billing, chỉ `adsService.ts` import MAX; jest ads/analytics/rateShare xanh | A: **OQ#8, OQ#9** (+OQ#1 cho SDK, OQ#5 cho product ID). B: **OQ#1** |
| **L9** | **L9-A1** Purchase → verify → finish, restore, reconcile (cũ L11-T03). File: `billing/purchase.ts`, `billing/reconcile.ts`, `billing/billing.test.ts`.<br>**L9-A2** Màn Paywall S7 + copy 9 ngôn ngữ không chứa "unlimited"/"no ads" (cũ L10-T03). File: `app/paywall.tsx`, `premium/{PaywallScreen,PlanCard}.tsx`, `premium/paywallCopy.test.ts`, `locales/*/paywall.json` ×9, `locales/*/index.ts` ×9. *Bổ sung:* `app/_layout.tsx` (nếu cần `Stack.Screen` dạng full-screen modal). AC "không interstitial khi paywall mở": test ở mức policy (route `paywall` nằm trong danh sách loại trừ của L6-B1). Kiểm runtime với runner thật chạy ở **bước tích hợp L9, A sở hữu**. | **L9-B1** BannerHost thật thay ruột BannerSlot + **G15** (inset đáy) (cũ L8-T01). File: `ads/BannerHost.tsx` (+test), `ui/BannerSlot.tsx`.<br>**L9-B2** Interstitial runner `maybeShowThen` + trigger hooks + TapGate (cũ L8-T02). File: `ads/interstitial.ts` (+test), `ads/useInterstitialTriggers.ts`, `ui/TapGate.tsx`, `ui/PillButton.tsx`, `ui/IconButton.tsx`. *Bổ sung:* **tạo `src/ui/uiStore.ts`** (cờ `sheetOpen` + setter). Hiện chưa có store này, và B2 là nơi đầu tiên đọc cờ (never-when). Quy tắc: task đọc cờ đầu tiên tạo store, G6 chỉ nối OptionSheet vào.<br>**L9-B3** Revenue → Firebase + Adjust (cũ L8-T03). File: `ads/revenue.ts` (+test) | L8-A2, L7-A2 (cho A1); L5 (9 ngôn ngữ, cho A2); L8-B1, L8-B2, L6-B* (cho B) | Jest purchase/restore/reconcile, paywall copy 9 locale, banner (không nhảy layout, collapse khi có bàn phím, safe area), interstitial (`next` gọi đúng 1 lần), revenue đều xanh | A: **OQ#8, OQ#9**, A2 thêm **OQ#5** (giá/trial) + **OQ#6** (link pháp lý). B: **OQ#1** |
| **L10** | **L10-A1** Cài đặt KHÁC + "Gói của bạn" (S12) + mục drawer Gỡ quảng cáo (cũ L12-T01) **+ G6 (chuyển từ cũ L12-T02)**: nối `onOpenChange` của mọi OptionSheet vào cờ `sheetOpen` của UI store. File: `features/settings/{SettingsScreen,PlanStatus}.tsx`, `billingRows.test.tsx`, `navigation/DrawerContent.tsx`, `locales/*/settings.json` ×9. *Bổ sung (G6):* `ui/OptionSheet.tsx`, `features/settings/settingsOptions.ts`, `SettingsScreen.test.tsx`, `src/ui/uiStore.ts` (đã được L9-B2 tạo; G6 chỉ nối `onOpenChange` vào setter, `OptionSheet.tsx` đã có `onOpenChange`). Lý do chuyển G6: G6 sửa `SettingsScreen.tsx`/`OptionSheet`, trùng đúng file với task này. | **L10-B1** Startup sequence step 1 + nối ads vào root/navigation + kiểm trên thiết bị thật (cũ L9-T01). File: `startup/startupSequence.ts` (tạo mới, +test), `app/_layout.tsx`, `features/home/HomeScreen.tsx`. *Bổ sung:* `app/(drawer)/_layout.tsx` (nếu BannerHost gắn ở layout). | L9-A1, L9-A2, L7-A2 (cho A); L9-B*, L8-B3 (cho B) | Render test VIP → "Gói của bạn" ở cả Cài đặt và drawer; restore có spinner + snackbar; Ad privacy chỉ hiện khi GDPR; G6 idempotent với StrictMode; **thiết bị thật: banner + interstitial test hiển thị, `ad_impression` thấy trong DebugView** (AC thủ công của L10-B1) | A: **OQ#8, OQ#9, OQ#6**. B: **OQ#1** |

### Giai đoạn 4: VIP tích hợp + Push

| Layer | Lane A | Lane B | Dependency | Tiêu chí layer done | OQ gate |
|---|---|---|---|---|---|
| **L11** | **L11-A1** Startup step 2–3 + paywall auto triggers + VIP tắt ads + test license tester (cũ L12-T02 **trừ G6**). File: `startup/startupSequence.ts` (+test), `premium/usePaywallTriggers.ts`. *Bổ sung:* selector chặn ads khi VIP (`ads/adsStore.ts` hoặc file selector mới; B không đụng ads trong L11); `app/_layout.tsx` nếu hook trigger phải mount ở root (trong L11 chỉ A được sửa file này). | **L11-B1** Push client: quyền thông báo + FCM token + API push (cũ L13-T04 **trừ** phần sửa `package.json`/lockfile, đã cài ở L7-B1, và **trừ G7**, chuyển sang L13-B1). File: `push/push.ts` (+test). B **không** đụng layout trong L11.<br>**L11-B2** FCM HTTP v1 sender (cũ L13-T03). File: `notify/fcm.rs`, `tests/fcm_sender.rs`. *Bổ sung:* `config.rs` (env service account FCM). | L10-B1 (startup step 1), L9-A1/A2 (cho A); L7-B1, L6-A1 stub (cho B) | Jest never-when tích hợp (R-44); VIP không có banner/interstitial ngay sau verify; jest push (bật → quyền → token → PUT, tắt → DELETE, từ chối quyền → không PUT); wiremock FCM; **thủ công với Play license tester: mua / restore / cài lại / huỷ / pending (R-50, AC của L11-A1)** | A: **OQ#8, OQ#9**. B: **OQ#1**; B1/B2: OQ#7 **không chặn** (user 2026-11-30) |
| **L12** | **L12-A1** Migration `0003_push` + `PUT/DELETE /v1/push` (cũ L13-T01). File: `migrations/0003_push.sql`, `notify/push_routes.rs`, `tests/push_api.rs`, `docs/API_SPEC.md`.<br>**L12-A2** Logic chọn thiết bị gửi, thuần (cũ L13-T02). File: `notify/select.rs` (+ unit test) | **L12-B1** Cài đặt: nhóm Thông báo (S6) + field settings thông báo (cũ L13-T05). File: `settings/schema.ts`, `settings/store.ts`, `features/settings/{NotificationSettings,SettingsScreen}.tsx`, `NotificationSettings.test.tsx`, `locales/*/notifications.json` ×9, `locales/*/index.ts` ×9 | L6-A1, L7-A1 (installs) (cho A); L10-A1 (nhóm KHÁC + G6 `sheetOpen`) (cho B) | `sqlx migrate run` sạch (0001→0003); PUT lặp → upsert, DELETE → không còn được chọn; unit test select theo timezone + chống trùng; render test Thông báo (tóm tắt TẮT → nút giờ disabled, time picker 12/24h tính là sheet mở) | **OQ#7** cứng cho A2 (ngưỡng mưa); A1 và B1: **không chặn** (user 2026-11-30) |
| **L13** | **L13-A1** Cron backend: 15 phút cho cảnh báo mưa + alerts, theo phút cho tóm tắt (cũ L14-T01). File: `notify/cron.rs`, `main.rs`, `tests/notify_cron.rs`. **AC thủ công "thiết bị thật nhận đủ 3 loại" vẫn thuộc A**, chạy ở bước tích hợp sau khi merge B1. | **L13-B1** Startup step 4 + đồng bộ đăng ký push khi đổi vị trí/ngôn ngữ/cài đặt (cũ L14-T02) **+ G7 (chuyển từ cũ L13-T04)**: deep link mở từ push phải đi qua cổng onboarding/hydrate (decision #27/#33). File: `push/usePushSync.ts` (+test), `startup/startupSequence.ts`. *Bổ sung (G7):* `app/(drawer)/_layout.tsx`, `app/_layout.tsx` (linking; route `/hourly`, `/daily` nằm ngoài `(drawer)` nên cổng ở `(drawer)` là chưa đủ), `navigation/shell.test.tsx`. G7 chỉ có ý nghĩa khi push thật đã tới, nên đặt ở L13. | L12-A1, L12-A2, L11-B2 (cho A); L11-B1, L12-B1, L11-A1 (cho B) | Test tích hợp cron (fixture + FCM mock) đủ 3 loại, không trùng; cron tắt khi không có `DATABASE_URL`; jest step 4 chỉ chạy sau khi paywall đóng, debounce 1 PUT, tắt chung → DELETE; G7: mở deep link khi chưa onboarding → vào onboarding trước; **E2E thiết bị nhận đủ 3 loại** (bằng chứng, A) | **OQ#7** |

### Giai đoạn 5: Release

| Layer | Lane A | Lane B | Dependency | Tiêu chí layer done | OQ gate |
|---|---|---|---|---|---|
| **L14** | **L14-A1** Audit key/secret R-70 + Privacy Policy (cũ L15-T01). File: `docs/legal/PRIVACY_POLICY.md`, `docs/RELEASE_CHECKLIST.md` (A sở hữu cả file, gồm mục §11.11). AC "grep AAB/APK không có key" chạy ở bước tích hợp trên AAB của B1 (A sở hữu AC).<br>**L14-A2** Store listing 9 ngôn ngữ (cũ L15-T03). File: `docs/store-listing/*.md` ×9 | **L14-B1** Cấu hình release: AAB ký upload key, Adjust production, gỡ test device (cũ L15-T02). File: `app.config.ts`, `eas.json`. AC "tick đủ §11.11 trong RELEASE_CHECKLIST" do **B tick ở bước tích hợp** sau khi merge A1 (trong layer chỉ A sửa file này).<br>**L14-B2** IP client thật sau reverse proxy (trusted proxy / `X-Forwarded-For`) + gom IPv6 /64 cho trần IP (follow-up reviewer L4-T04, decision #39, thêm 2026-12-01). File: `ratelimit.rs`, `config.rs`, `tests/ratelimit.rs`, `docs/API_SPEC.md`, `crates/api/README.md`. Gate **OQ#2**. | L13 (đủ tính năng); L5 (bản dịch, cho A2) | AAB build đúng bundle ID, không còn test device, Adjust production; grep AAB sạch key; Privacy có mục FCM token + toạ độ làm tròn; checklist R-70 và §11.11 tick đủ; store listing có người bản ngữ/user duyệt. Rồi sang DevOps (`.agent/devops.md`) và ⏸ duyệt deploy production | **OQ#1, #2, #3, #6** (+OQ#5) |

### 2b. Lane-task → file

| Layer | Lane A | Lane B |
|---|---|---|
| 4 | A1 `layer-4-task-04` · A2 `layer-4-task-03` (giữ số file cũ) | B1 `layer-4-task-05` |
| 5 | A1 `layer-5-task-01` · A2 `layer-5-task-02` · A3 `layer-5-task-03` · A4 `layer-5-task-07` | B1 `layer-5-task-04` · B2 `layer-5-task-05` · B3 `layer-5-task-06` |
| 6 | A1 `layer-6-task-01` · A2 `layer-6-task-02` · A3 `layer-6-task-06` | B1 `layer-6-task-03` · B2 `layer-6-task-04` · B3 `layer-6-task-05` · B4 `layer-6-task-08` |
| 7 | A1 `layer-7-task-01` · A2 `layer-7-task-02` | B1 `layer-7-task-03` |
| 8 | A1 `layer-8-task-01` · A2 `layer-8-task-02` | B1 `layer-8-task-03` · B2 `layer-8-task-04` · B3 `layer-8-task-05` |
| 9 | A1 `layer-9-task-01` · A2 `layer-9-task-02` | B1 `layer-9-task-03` · B2 `layer-9-task-04` · B3 `layer-9-task-05` |
| 10 | A1 `layer-10-task-01` | B1 `layer-10-task-02` |
| 11 | A1 `layer-11-task-01` | B1 `layer-11-task-02` · B2 `layer-11-task-03` |
| 12 | A1 `layer-12-task-01` · A2 `layer-12-task-02` | B1 `layer-12-task-03` |
| 13 | A1 `layer-13-task-01` | B1 `layer-13-task-02` |
| 14 | A1 `layer-14-task-01` · A2 `layer-14-task-02` | B1 `layer-14-task-03` · B2 `layer-14-task-04` |

Mỗi task file có mục `## Lane` và `## Mapped from` (task cũ).

## 3. Ánh xạ cũ → mới (39/39 task còn lại)

| Task cũ | Task mới | Ghi chú |
|---|---|---|
| L4-T03 Hướng dẫn demo + checklist (G13) | L4-A2 | Giữ nguyên AC |
| L4-T04 Chống lạm dụng | L4-A1 | Giữ AC; bổ sung file `config.rs`, README |
| L4-T05 Dọn dẹp (G9–G12, G14, G16) | L4-B1 | Giữ nguyên AC |
| L5-T01 OWM provider | L5-A1 | Giữ đủ 7 AC (gồm 3 AC spec-validator) |
| L5-T02 i18n id/hi/zh (+G8) | **Tách**: L5-B1 (3 AC dịch) + L5-A2 (AC G8) | G8 sửa code hiển thị, không phải locale nên tách ra |
| L5-T03 i18n ru/ja | L5-B2 | |
| L5-T04 i18n pt/es | L5-A3 | Chuyển lane để cân tải |
| L5-T05 Interstitial policy | L6-B1 | |
| L5-T06 Banner policy | L6-B2 | |
| L5-T07 Paywall triggers | L6-A2 | Về lane billing (A) |
| L5-T08 External-activity | L6-B3 | |
| L5-T09 Postgres + stub | L6-A1 | Bổ sung: khai báo trước crate Play/FCM |
| L6-T01 Native foundation | L7-B1 | **Gộp** thêm phần cài deps của L10-T02 và L13-T04 |
| L7-T01 ads-service + consent | L8-B1 | |
| L7-T02 Analytics | L8-B2 | |
| L7-T03 Drawer Đánh giá/Chia sẻ | L8-B3 | |
| L8-T01 BannerHost (G15) | L9-B1 | |
| L8-T02 Interstitial + TapGate | L9-B2 | |
| L8-T03 Revenue | L9-B3 | |
| L9-T01 Startup step 1 + wiring + thiết bị | L10-B1 | AC thủ công vẫn thuộc B |
| L10-T01 Migration billing + installs | L7-A1 | **Gộp** với L11-T01 |
| L10-T02 Billing SDK wrapper | **Tách**: L8-A2 (wrapper, AC "monthly trống → không query", "grep 1 file import") + L7-B1 (sửa `package.json`/lockfile, AC "install frozen + typecheck/lint/test pass") | |
| L10-T03 Paywall S7 | L9-A2 | Bổ sung `app/_layout.tsx` nếu cần |
| L10-T04 VIP store | L7-A2 | Gate OQ#8/#9 không chặn (user 2026-11-30) |
| L11-T01 `GET /v1/me` | L7-A1 | **Gộp** với L10-T01 |
| L11-T02 Play API + verify | L8-A1 | |
| L11-T03 Purchase/restore/reconcile | L9-A1 | |
| L12-T01 Cài đặt KHÁC + Gói của bạn | L10-A1 | Nhận thêm G6 |
| L12-T02 Startup 2–3 + triggers + VIP + license test (+G6) | **Tách**: L11-A1 (3 AC: never-when tích hợp, VIP tắt ads, license tester thủ công) + L10-A1 (AC G6) | |
| L13-T01 `/v1/push` + migration 0003 | L12-A1 | |
| L13-T02 Logic chọn thiết bị | L12-A2 | Gate cứng OQ#7 |
| L13-T03 FCM sender | L11-B2 | Đưa lên sớm 1 layer, gate OQ#7 không chặn (user 2026-11-30) |
| L13-T04 Push client (+G7) | **Tách**: L11-B1 (AC bật/tắt/từ chối quyền) + L13-B1 (AC G7) + L7-B1 (cài lib FCM/notifications) | |
| L13-T05 UI Thông báo | L12-B1 | |
| L14-T01 Cron | L13-A1 | AC thiết bị thật chạy ở bước tích hợp, A sở hữu |
| L14-T02 Startup step 4 + push sync | L13-B1 | Nhận thêm G7 |
| L15-T01 Audit + Privacy | L14-A1 | AC grep AAB chạy ở bước tích hợp, A sở hữu |
| L15-T02 AAB release | L14-B1 | AC tick §11.11 chạy ở bước tích hợp, B sở hữu |
| L15-T03 Store listing | L14-A2 | |

**AC G (spec-validator L3):** G1–G5 đã xong ở L4-T01. G6 → L10-A1 · G7 → L13-B1 · G8 → L5-A2 · G9, G10, G11, G12, G14, G16 → L4-B1 · G13 → L4-A2 · G15 → L9-B1. **Không AC nào bị bỏ.** AC thủ công được dời sang "bước tích hợp" vẫn ghi rõ lane sở hữu.

## 4. File dùng chung: lane sở hữu theo layer

Quy tắc: trong 1 layer, mỗi file dưới đây chỉ **một lane** được sửa. Layer không có trong bảng thì không ai được sửa file đó.

| File / nhóm file | Layer (lane) được sửa |
|---|---|
| `crates/api/Cargo.toml`, `Cargo.lock` | **L6 (A) duy nhất**, khai báo trước mọi crate Phase 4/5 |
| `crates/api/src/config.rs` | L4 (A), L5 (A), L6 (A), L8 (A), L11 (B: env FCM), L14 (B: env proxy tin cậy) |
| `crates/api/src/lib.rs` (mount router) | L6 (A) |
| `crates/api/src/main.rs` | L13 (A) |
| `crates/api/src/weather/mod.rs`, `cache.rs`, `routes.rs` | L4 (A), L5 (A) |
| `crates/api/src/me.rs` | L6 (A: stub), L7 (A), L8 (A, chỉ khi OQ#9 = re-query) |
| Migration | `0001` L6 (A) · `0002` L7 (A) · `0003` L12 (A), **luôn chỉ lane A, đánh số tuần tự** |
| `docs/API_SPEC.md` | L4 (A), L7 (A), L8 (A), L12 (A), L14 (B) |
| `crates/api/README.md` | L4 (A, chỉ L4-A2), L14 (B) |
| `.github/workflows/ci.yml` | L6 (A) |
| `apps/mobile/package.json`, `pnpm-lock.yaml` | **L7 (B) duy nhất** |
| `apps/mobile/app.config.ts` | L7 (B), L8 (B: đăng ký plugin cục bộ MAX/Adjust, decision #55), L9 (A: plugin billing nếu cần), L14 (B) |
| `apps/mobile/.env.example`, `src/config/env.ts` | L7 (B), khai báo trước mọi biến |
| `app/_layout.tsx` | L9 (A, nếu cần cho paywall), L10 (B), L11 (A, nếu mount trigger ở root), L13 (B, G7) |
| `app/(drawer)/_layout.tsx` | L10 (B, nếu gắn banner), L13 (B, G7) |
| `src/startup/startupSequence.ts` | L10 (B: tạo), L11 (A), L13 (B) |
| `src/weather/store.ts` | L4 (B) |
| `src/weather/format.ts` + component hiển thị số | L5 (A) |
| `src/features/home/HomeScreen.tsx`, `HomeHeader.tsx` | L9 (B: chỉ `noInterstitial` nút Menu, task 04), L10 (B) |
| `src/features/locations/LocationsScreen.tsx`, `src/features/hourly/HourlyDetailScreen.tsx` | L10 (B: chỉ nếu kiểm đệm đáy đôi cần sửa) |
| `src/ads/adsService.ts` | L8 (B: tạo), L10 (B: chỉ gọi `startAdRevenueTracking`, không đổi logic SDK) |
| `src/navigation/DrawerContent.tsx` | L8 (B), L10 (A) |
| `src/features/settings/SettingsScreen.tsx`, `settingsOptions.ts`, `ui/OptionSheet.tsx` | L10 (A), L12 (B, chỉ `SettingsScreen.tsx`) |
| `src/settings/schema.ts`, `store.ts` | L12 (B) |
| `src/ui/IconButton.tsx` | L4 (B), L9 (B) |
| `src/ui/PillButton.tsx`, `TapGate.tsx`, `BannerSlot.tsx` | L9 (B) |
| `src/ui/uiStore.ts` (cờ `sheetOpen`) | L9 (B: tạo), L10 (A: chỉ khi cần thêm setter) |
| `src/ads/adsStore.ts` | L8 (B: tạo), L11 (A: selector VIP) |
| `src/billing/billingSdk.ts`, `purchasePort.ts`, `billingRuntime.ts`, `reconcile.ts`, `app/paywall.tsx`, `premium/PaywallScreen.tsx` | L9 (A: task 06), L10 (A: chỉ `SettingsScreen` gọi restore), L11 (A: gọi `reconcileOn*` từ startup + follow-up review: `billingSdk.ts`, `purchasePort.ts`, `reconcile.ts`, `app/paywall.tsx`) |
| `src/ads/dismissals.ts`, `ads/BannerHost.tsx`, `useInterstitialTriggers.ts`, `interstitial.ts`, `revenue.ts` | L9 (B: task 03/04/05/07), L10 (B: mount + gọi `startAdRevenueTracking`, chỉ import, không sửa logic) |
| `locales/{en,vi}/metrics.json` | L4 (B) |
| `locales/{id,hi,zh,ru,ja}/*` | L5 (B) |
| `locales/{pt,es}/*` | L5 (A) |
| `src/i18n/languages.ts`, `parity.test.ts` | L5 (B), L9 (A: chỉ thêm `paywall` vào `NAMESPACES`) |
| `locales/*/drawer.json` | L8 (B) |
| `locales/*/paywall.json` | L9 (A) |
| `locales/*/settings.json` | L10 (A) |
| `locales/*/notifications.json` | L12 (B) |
| `locales/*/index.ts` ×9 | L5 (A: pt, es · B: id, hi, zh, ru, ja; tách theo ngôn ngữ, không trùng) · L9 (A) · L12 (B) |
| `docs/RELEASE_CHECKLIST.md` | L14 (A), B chỉ tick §11.11 ở bước tích hợp |
| `docs/DEMO.md`, `apps/mobile/README.md` | L4 (A) |
| `.context/error-memory.md` | L4 (B) |

> Mọi file "bổ sung" ở §2 đã ghi vào `Files to Create/Modify`; kiểm bằng script lúc replan: L4…L14 không có cặp task nào trùng file. Khi chạy, `opencode-tools dispatch plan --layer N` cũng phải ra **đúng 1 wave** (không có cặp task nào trùng file, kể cả trong cùng lane). Lý do: worktree của mỗi task tách từ cùng một base và chỉ merge khi hết wave, nên 2 task trùng file vẫn có thể conflict lúc merge.

## 5. Sơ đồ dependency

```mermaid
flowchart TD
  subgraph P1["Giai đoạn 1: Core hoàn chỉnh (không chặn OQ)"]
    L4A["L4·A<br/>A1 chống lạm dụng API<br/>A2 hướng dẫn demo (G13)"]
    L4B["L4·B<br/>B1 dọn dẹp sau L3 (G9–12, G14, G16)"]
    C4{{"⏸ L4: demo + duyệt G13"}}
    L5A["L5·A<br/>A1 OWM thật · A2 G8 số thập phân · A3 pt/es"]
    L5B["L5·B<br/>B1 id/hi/zh · B2 ru/ja"]
    C5{{"⏸ CORE HOÀN CHỈNH"}}
    L4A --> C4
    L4B --> C4
    C4 --> L5A
    C4 --> L5B
    L5A --> C5
    L5B --> C5
  end
  subgraph P2["Giai đoạn 2: Nền móng (không chặn OQ)"]
    L6A["L6·A<br/>A1 Postgres + stub + CI · A2 paywall triggers"]
    L6B["L6·B<br/>B1 interstitial policy · B2 banner policy · B3 external-activity"]
  end
  subgraph P3["Giai đoạn 3: Monetization"]
    L7A["L7·A (OQ#8/#9)<br/>A1 billing DB + GET /v1/me · A2 VIP store"]
    L7B["L7·B (OQ#1)<br/>B1 native foundation (mọi SDK + deps)"]
    L8A["L8·A<br/>A1 Play API + verify · A2 billing SDK wrapper"]
    L8B["L8·B<br/>B1 ads-service · B2 analytics · B3 Đánh giá/Chia sẻ"]
    L9A["L9·A<br/>A1 purchase/restore/reconcile · A2 Paywall S7"]
    L9B["L9·B<br/>B1 BannerHost (G15) · B2 interstitial + TapGate · B3 revenue"]
    L10A["L10·A<br/>A1 Cài đặt KHÁC + Gói của bạn + G6"]
    L10B["L10·B<br/>B1 startup step 1 + nối ads + thiết bị"]
  end
  subgraph P4["Giai đoạn 4: VIP tích hợp + Push"]
    L11A["L11·A<br/>A1 startup 2–3 + paywall triggers + VIP tắt ads"]
    L11B["L11·B<br/>B1 push client · B2 FCM sender"]
    L12A["L12·A (OQ#7)<br/>A1 /v1/push + 0003 · A2 select"]
    L12B["L12·B<br/>B1 UI Thông báo"]
    L13A["L13·A<br/>A1 cron + E2E thiết bị"]
    L13B["L13·B<br/>B1 startup step 4 + push sync + G7"]
  end
  subgraph P5["Giai đoạn 5: Release (OQ#1 #2 #3 #6 #5)"]
    L14A["L14·A<br/>A1 audit + Privacy · A2 store listing"]
    L14B["L14·B<br/>B1 AAB release"]
  end
  C5 --> L6A
  C5 --> L6B
  L6A --> L7A
  L6B --> L7B
  L7A --> L8A
  L7B --> L8A
  L7B --> L8B
  L6B --> L8B
  L8A --> L9A
  L7A --> L9A
  L8B --> L9B
  L9A --> L10A
  L9B --> L10B
  L8B --> L10B
  L10A --> L11A
  L10B --> L11A
  L7B --> L11B
  L6A --> L11B
  L6A --> L12A
  L7A --> L12A
  L10A --> L12B
  L12A --> L13A
  L11B --> L13A
  L11B --> L13B
  L12B --> L13B
  L11A --> L13B
  L13A --> L14A
  L13B --> L14A
  L13A --> L14B
  L13B --> L14B
```

Mỗi layer kết thúc bằng **⏸ checkpoint**: merge 2 lane về integration branch, chạy verify tổng (lệnh lấy từ `.context/project-config.md`), làm các AC thủ công thuộc bước tích hợp, spec-validator, rồi user duyệt. Layer N+1 chỉ mở khi Layer N PASS.

## 6. Rủi ro

1. **File thật lệch với `Files to Create/Modify` cũ** (G6, G7, G8, `config.rs`, crate Play/FCM, `app/_layout.tsx` cho paywall và trigger, `uiStore.ts`). Nếu không ghi bổ sung vào task file mới, dispatcher sẽ xếp 2 lane cùng wave và merge bị conflict. Giảm thiểu: §4 + chạy `dispatch plan` sau khi sinh file.
2. **OQ gate chặn nguyên một lane.** L7 cần cùng lúc OQ#1 (B) và OQ#8/#9 (A). Nếu một gate chưa xong, lane đó đứng, còn layer không đóng được. Quy tắc đã chốt: **đóng layer một phần**: lane còn lại đi tiếp, task bị chặn dời sang layer sau (kiểm lại bảng §4 trước khi dời).
3. **Task lớn sau khi gộp**: L7-B1 (native foundation, có bước thủ công prebuild/Crashlytics), L7-A1 (migration + `/v1/me`), L10-A1 (Cài đặt + G6 + 9 locale), L4-B1. Builder chạm giới hạn lượt thì resume, không tách giữa chừng.
4. **Lệch bản dịch**: L5-A2 (G8) **không được thêm key i18n** vì lane B dịch song song từ en. Mọi key mới sau L5 (drawer, paywall, settings, notifications) phải kèm đủ 9 ngôn ngữ trong cùng task (task cũ đã có AC parity).
5. **AC thủ công cần thiết bị và tài khoản thật** (Crashlytics, ads test, Play license tester, nhận push, AAB). Cần chuẩn bị sẵn thiết bị Android + tài khoản tester trước L7.
6. **Mất Expo Go** sau L7-B1 (có SDK native): người còn lại phải dùng dev build. `docs/DEMO.md` (L4-A2) đã ghi điều này.
7. **OQ#9** có thể khiến `me.rs` phải sửa thêm ở L8-A1 (re-query Play), đã ghi quyền sở hữu ở §4.

## 7. Lịch sử: replan 2026-11-30

**Lý do:** kế hoạch cũ (16 layer, 71 task) thiên về 1 người làm: nhiều layer chỉ 1 task (L6, L9) và chuỗi phụ thuộc tầng kỹ thuật. Team = **2 người, cả hai fullstack**. Yêu cầu: chia để làm song song, vẫn ưu tiên tính năng hoàn chỉnh trước rồi mới thêm mới.

**Quyết định của user (Q1–Q7):**
- **Q1:** đồng ý mọi thay đổi cấu trúc: gộp cũ L10-T01 + L11-T01 thành layer-7-task-01; gom mọi native deps vào layer-7-task-03; tách G8 thành layer-5-task-02; G6 sang layer-10-task-01; G7 sang layer-13-task-02.
- **Q2:** task chỉ mang gate theo layer được chạy trước khi OQ chốt, ghi "gate: không chặn (user 2026-11-30)": layer-7-task-02, layer-11-task-02/03, layer-12-task-01, layer-12-task-03. Gate cứng giữ nguyên (OQ#1 native/ads, OQ#8/#9 billing, OQ#7 ở layer-12-task-02 + layer-13-task-01/02, release OQ#1/#2/#3/#6/#5).
- **Q3:** lane bị gate chặn thì **đóng layer một phần**, lane còn lại đi tiếp.
- **Q4: CÒN MỞ.** OQ#9 (RTDN hay re-query Play API) phải chốt trước khi bắt đầu layer-8-task-01.
- **Q5:** sinh lại task file theo số mới. Layer 4 giữ số file cũ (03/04/05). File cũ Layer 5–15 đã xoá, nội dung chuyển hết sang file mới. `progress.json` totalLayers 16 → 15.
- **Q6:** người cố định theo lane (A: billing/VIP + push server + audit/store listing; B: ads/analytics + push client + AAB).
- **Q7:** không gộp L6 vào L5.

**Kiểm lúc replan:** 39/39 task cũ còn lại có đích. Số AC `- [ ]` của 36 task cũ Layer 5–15 là 112, sau replan cũng 112 (AC chép nguyên văn; task tách/gộp chia AC đúng bảng §3). Layer 4 giữ nguyên AC. Không cặp task nào trong cùng layer trùng file. Không còn task trỏ tới layer > 14.

## 8. Replan nhỏ 2026-12-02: gap closure Layer 9

Nguồn: spec-validator L9 (`.context/review-reports/build-weather-app-layer-9-spec-validation.md`, PASS có điều kiện, G-01…G-11). User yêu cầu "tự giải quyết hết các GAP" (2026-12-02).

| Gap | Xử lý | Chủ |
|---|---|---|
| G-01 luồng mua/restore, G-06 đóng paywall/Back, G-09 backoff client, G-11 (trackPurchase, awaiting-price) | Task mới **layer-9-task-06** (lane A) | L9-A |
| G-02 bộ đếm dismissal R-43, G-03b revenue banner, G-07 banner dưới paywall, canOpenPaywall (G-04), trigger đóng paywall, G-11 (BannerHost/test Menu) | Task mới **layer-9-task-07** (lane B), không sửa `adsStore`/`_layout` | L9-B |
| G-03a gọi `startAdRevenueTracking` (banner + interstitial), G-04 mount `useInterstitialTriggers` + set `startupPaywallComplete`/`consentOpen`, G-05 mount `BannerHost` thay `BannerSlot` + kiểm đệm đáy đôi (LocationsScreen, HourlyDetailScreen) | Thêm Files + AC vào **layer-10-task-02** | L10-B |
| Gọi `reconcileOnAppOpen`/`reconcileOnForeground`, mount hook paywall, `connectBilling`, set `startupPaywallComplete` đúng lúc | Thêm Files + AC vào **layer-11-task-01** | L11-A |
| Restore dùng `restoreHeldPurchases` + port prod | AC bổ sung ở **layer-10-task-01** | L10-A |
| G-08 copy | Giữ subtitle "…không phải cho quảng cáo": kho quảng cáo của app chỉ banner + interstitial (rewarded/native/app-open ngoài phạm vi, SPECIFICATIONS:19) và VIP gỡ cả hai. Đồng bộ overline design-spec S7 → "PREMIUM". Copy owner vẫn nên xác nhận trước khi phát hành | đã làm |
| G-10 link Terms/Privacy trong S7 | **CHỜ USER**: OQ#6 chưa có URL; spec không yêu cầu link ở paywall (link ở Cài đặt, layer-10-task-01). Muốn thêm → change request, không bịa URL/env | user |
| SettingRow không qua TapGate | Giữ nguyên, không đổi spec: các hàng ở nhóm KHÁC nằm trong danh sách `noInterstitial` của R-43 hoặc là OptionSheet chọn tuỳ chọn | đã chốt |
