# Layer plan — Weather App (demo-first)

> Sinh bởi agent `graph` ngày 2026-11-29 từ `SPECIFICATIONS.md` v1.1.1 + design doc (Amendment 2026-11-29) + `.context/design-spec.md`.
> Task files: `tasks/weather-app/layer-{N}-task-{NN}.md` (71 task, 16 layer).
> **layer-plan diagram HTML skipped** (archify chưa cài: chỉ có `.claude/skills/archify/SKILL.md`, không có `bin/archify.mjs`) → diagram Mermaid dưới đây.
> Mỗi layer kết thúc bằng **⏸ HUMAN CHECKPOINT**; Layer N+1 chỉ mở khi Layer N PASS review + user duyệt.

## Sơ đồ

```mermaid
flowchart TD
  subgraph DEMO["MILESTONE DEMO (Layer 0-4) · không chặn OQ · backend WEATHER_PROVIDER=fixture"]
    L0["L0 Scaffold + contract<br/>api skeleton · Expo app · API_SPEC.md (3)"]
    L1["L1 Foundations<br/>normalizer+fixture provider · cache · rate limit · geo<br/>theme · settings+units · i18n en/vi · api client · TS types · CI (10)"]
    L2["L2 /v1/weather + UI kit + data<br/>route · primitives · feedback · controls · backdrop/glyph<br/>weather store/offline · locations/GPS (8)"]
    L3["L3 Screens<br/>Home khối A/B1/B2/B3 · Chi tiết giờ · Chi tiết ngày<br/>Vị trí · Thêm vị trí · Cài đặt · App shell+drawer (10)"]
    L4["L4 Home ráp + Onboarding + hướng dẫn demo + chống lạm dụng API (4)"]
    L0 --> C0{{"⏸ checkpoint"}} --> L1 --> C1{{"⏸"}} --> L2 --> C2{{"⏸"}} --> L3 --> C3{{"⏸"}} --> L4 --> C4{{"⏸ DEMO: chạy checklist docs/DEMO.md"}}
  end

  subgraph POST["SAU DEMO"]
    L5["L5 Không chặn OQ<br/>OWM provider thật (smoke: OQ#3) · i18n 7 ngôn ngữ ×3<br/>policy thuần ads/paywall/external · Postgres + stub (9)"]
    L6["L6 Native monetization foundation (1) · OQ#1"]
    L7["L7 ads-service+consent · analytics · Đánh giá/Chia sẻ (3) · OQ#1"]
    L8["L8 BannerHost · interstitial+TapGate · revenue (3) · OQ#1"]
    L9["L9 Startup step 1 + nối ads + test thiết bị (1) · OQ#1"]
    L10["L10 Billing DB · billing SDK · Paywall · VIP store (4) · OQ#8 OQ#9"]
    L11["L11 /v1/me · /v1/billing/verify · purchase/restore/reconcile (3) · OQ#8 OQ#9"]
    L12["L12 Gói của bạn + Cài đặt KHÁC · startup 2-3 + paywall triggers (2) · OQ#8 OQ#9"]
    L13["L13 /v1/push · select · FCM · push client · UI thông báo (5) · OQ#7"]
    L14["L14 Cron · startup 4 + push sync (2) · OQ#7"]
    L15["L15 Release: R-70 audit · AAB · store listing (3) · OQ#1 #2 #3 #6"]
    L5 --> L6 --> L7 --> L8 --> L9 --> L10 --> L11 --> L12 --> L13 --> L14 --> L15
  end

  C4 --> L5
```

## Bảng layer

| Layer | Tên | Mục tiêu | Task | R-xx chính | OQ gate |
|---|---|---|---|---|---|
| 0 | Scaffold + contract | Crate `weather-api` (stub module, deps), app Expo (route placeholder, deps demo), hợp đồng API | 3 | R-00, R-01, R-10, R-71 | none |
| 1 | Foundations | Domain weather + FixtureProvider, cache, rate limit, geo · theme, settings+đơn vị, i18n en/vi, API client, TS types + map nền, CI | 10 | R-02..R-05, R-06 (install id), R-23, R-28, R-32, R-71 | none |
| 2 | Route + UI kit + data | `/v1/weather` hoàn chỉnh (fixture) · component dùng chung · nền + glyph · weather store offline/auto-refresh · locations + GPS | 8 | R-02..R-04, R-22, R-28, R-30, R-31, R-41 (slot) | none |
| 3 | Screens | 4 nhóm khối Home, Chi tiết giờ/ngày, Vị trí, Thêm vị trí, Cài đặt (demo), App shell + drawer (Vị trí, Cài đặt) | 10 | R-21, R-22, R-23, R-25 (P1), R-26, R-27, R-28 | none |
| 4 | **DEMO** | Home ráp đủ (pager, refresh, offline, auto-refresh), Onboarding, hướng dẫn + checklist demo | 3 | R-20, R-21, R-30, R-31 | none |
| 5 | Mở rộng không chặn | OWM thật (code), 7 ngôn ngữ còn lại, policy thuần interstitial/banner/paywall/external, Postgres + stub module Phase 4/5 | 9 | R-02, R-11 (installs), R-32, R-41..R-44 | none (smoke live OWM: OQ#3) |
| 6 | Native monetization | Package ID thật, MAX, Adjust, Firebase, Crashlytics, In-App Review | 1 | R-40, R-46, R-70 | OQ#1 |
| 7 | Ads services | ads-service + consent + Adjust, analytics, drawer Đánh giá/Chia sẻ | 3 | R-25 (P3), R-40, R-46, R-47 | OQ#1 |
| 8 | Ads UI | BannerHost, interstitial + TapGate, revenue | 3 | R-41, R-42, R-43, R-46 | OQ#1 |
| 9 | Ads wiring | Startup step 1, nối root/navigation, test thiết bị thật | 1 | R-60 (1), R-40..R-42, R-46 | OQ#1 |
| 10 | Billing foundation | Migration billing, SDK billing, Paywall, VIP store | 4 | R-06, R-11, R-24, R-45, R-50 | OQ#8, OQ#9 (+OQ#5, OQ#6 cho paywall) |
| 11 | Billing flow | `/v1/me`, `/v1/billing/verify`, purchase/restore/reconcile | 3 | R-06, R-07, R-50 | OQ#8, OQ#9 |
| 12 | Billing UI wiring | Gói của bạn + Cài đặt KHÁC + drawer, startup 2–3, paywall triggers | 2 | R-23, R-24, R-25 (P4), R-44, R-45, R-60 (2–3) | OQ#8, OQ#9 (+OQ#6) |
| 13 | Notifications blocks | `/v1/push`, logic chọn thiết bị, FCM sender, push client, UI thông báo | 5 | R-08, R-09, R-11, R-23, R-61 | OQ#7 |
| 14 | Notifications wiring | Cron, startup step 4 + đồng bộ đăng ký | 2 | R-09, R-60 (4), R-61 | OQ#7 |
| 15 | Release | Audit R-70 + Privacy Policy, AAB release, store listing 9 ngôn ngữ | 3 | R-70, R-72 | OQ#1, #2, #3, #6 (+#5) |

**Demo xong ở Layer 4** (sau checkpoint Layer 4).

## Cái gì hoãn khỏi demo

| Hoãn | Tới layer | Ghi chú |
|---|---|---|
| OWM One Call 3.0 thật | 5 (code), smoke live khi OQ#3 xong | Demo dùng `WEATHER_PROVIDER=fixture` (4 biến thể theo toạ độ, timestamp dời về "bây giờ") |
| Copy UI 7 ngôn ngữ id, hi, zh, ru, ja, pt, es | 5 | Demo: en + vi; chọn ngôn ngữ khác → UI fallback en, `lang` gửi OWM vẫn đúng. Tên quốc gia đủ 9 ngôn ngữ ngay ở demo |
| Banner quảng cáo thật | 8 | Demo: `BannerSlot` cao 0 dp (R-41: chỉ chiếm chỗ sau `onAdLoaded`) |
| Drawer: Đánh giá, Chia sẻ, Gỡ quảng cáo | 7, 12 | Ẩn (không disabled) theo design-spec §8 |
| Cài đặt: Thông báo, Gỡ quảng cáo/Khôi phục/Ad privacy, Điều khoản | 13, 12 | Ẩn ở demo |
| Postgres/sqlx | 5 | Demo backend không cần DB |
| Paywall, billing, `/v1/me` | 10–12 | |
| Thông báo (push, cron) | 13–14 | |

## Quy ước chống conflict khi chạy song song

- `apps/mobile/package.json` + lockfile: chỉ sửa ở L0-T02, L6-T01, L10-T02, L13-T04 (mỗi layer tối đa 1 task).
- `crates/api/Cargo.toml` + `Cargo.lock`: chỉ L0-T01 và L5-T09.
- Module backend: L0-T01 tạo stub + mount router demo; L5-T09 tạo stub + mount router Phase 4/5 → task sau chỉ sửa file module của mình.
- i18n: mỗi namespace 1 file JSON/ngôn ngữ; quyền sửa namespace theo bảng trong `layer-1-task-07.md`.
- Route: expo-router file-based, mỗi màn 1 file route do 1 task sở hữu.
- `opencode-tools dispatch plan --layer N` (đã chạy thử 0..15): mọi layer = 1 wave, không trùng file.
