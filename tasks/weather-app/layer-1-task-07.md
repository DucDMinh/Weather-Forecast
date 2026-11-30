# Task 07: i18n: hạ tầng i18next + resolver "Tự động" + copy demo en/vi (namespace theo màn)

## Layer
1

## Type
build (initial)

## Requirements
R-32, R-23 (resolver ngôn ngữ), R-20 (tên ngôn ngữ bằng chính nó)

## OQ Gate
none

## Description
Cài i18next + react-i18next + expo-localization. Resolver `auto` → ngôn ngữ máy (lấy phần ngôn ngữ: pt-BR→pt, zh-TW/zh-CN/zh-Hans→zh, es-MX→es; ngoài 9 → en). Hàm `apiLang()` trả mã gửi backend. Tách **namespace theo màn** (mỗi namespace 1 file JSON/ngôn ngữ) để task màn ở layer sau sở hữu file riêng, không conflict. Viết **toàn bộ copy demo en + vi** lấy từ design-spec §6. 7 ngôn ngữ còn lại tạo folder stub `complete: false` (fallback en) — dịch ở Layer 5.

## Dependencies
- layer-0-task-02 (deps i18n, `SUPPORTED_LANGS`)

## Acceptance Criteria
- [ ] Jest resolver: `pt-BR`→pt, `zh-TW`/`zh-CN`/`zh-Hans`→zh, `es-MX`→es, `vi-VN`→vi, `fr-FR`→en, locale rỗng→en
- [ ] Jest parity: mọi locale `complete: true` có **đủ key** so với `en` ở mọi namespace (R-32 AC); demo: en, vi complete
- [ ] Namespaces: common, units, metrics, home, forecast, astro, hourly, daily, locations, addLocation, settings, drawer, onboarding, errors — đủ cho mọi màn demo (key lấy từ copy design-spec)
- [ ] `LANGUAGE_NAMES` 9 ngôn ngữ viết bằng chính nó; i18next fallbackLng `en`
- [ ] Đổi ngôn ngữ áp dụng ngay (không khởi động lại); `apiLang()` trả mã đang áp dụng (kể cả khi `auto`)
- [ ] Chuỗi R-30 "Ngoại tuyến — cập nhật lúc {{time}}" giữ nguyên dấu gạch dài (OQ-D8)

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test` (phần pnpm của test_command)
- Sau merge layer: dispatcher chạy đủ `test_command` = `cargo test -p weather-api && pnpm --dir apps/mobile test`

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed

## Files to Create/Modify
- `apps/mobile/src/i18n/index.ts`
- `apps/mobile/src/i18n/languages.ts`
- `apps/mobile/src/i18n/resolveLanguage.ts`
- `apps/mobile/src/i18n/resolveLanguage.test.ts`
- `apps/mobile/src/i18n/parity.test.ts`
- `apps/mobile/src/i18n/locales/en/index.ts`
- `apps/mobile/src/i18n/locales/vi/index.ts`
- `apps/mobile/src/i18n/locales/id/index.ts`
- `apps/mobile/src/i18n/locales/hi/index.ts`
- `apps/mobile/src/i18n/locales/zh/index.ts`
- `apps/mobile/src/i18n/locales/ru/index.ts`
- `apps/mobile/src/i18n/locales/ja/index.ts`
- `apps/mobile/src/i18n/locales/pt/index.ts`
- `apps/mobile/src/i18n/locales/es/index.ts`
- `apps/mobile/src/i18n/locales/en/common.json`
- `apps/mobile/src/i18n/locales/vi/common.json`
- `apps/mobile/src/i18n/locales/en/units.json`
- `apps/mobile/src/i18n/locales/vi/units.json`
- `apps/mobile/src/i18n/locales/en/metrics.json`
- `apps/mobile/src/i18n/locales/vi/metrics.json`
- `apps/mobile/src/i18n/locales/en/home.json`
- `apps/mobile/src/i18n/locales/vi/home.json`
- `apps/mobile/src/i18n/locales/en/forecast.json`
- `apps/mobile/src/i18n/locales/vi/forecast.json`
- `apps/mobile/src/i18n/locales/en/astro.json`
- `apps/mobile/src/i18n/locales/vi/astro.json`
- `apps/mobile/src/i18n/locales/en/hourly.json`
- `apps/mobile/src/i18n/locales/vi/hourly.json`
- `apps/mobile/src/i18n/locales/en/daily.json`
- `apps/mobile/src/i18n/locales/vi/daily.json`
- `apps/mobile/src/i18n/locales/en/locations.json`
- `apps/mobile/src/i18n/locales/vi/locations.json`
- `apps/mobile/src/i18n/locales/en/addLocation.json`
- `apps/mobile/src/i18n/locales/vi/addLocation.json`
- `apps/mobile/src/i18n/locales/en/settings.json`
- `apps/mobile/src/i18n/locales/vi/settings.json`
- `apps/mobile/src/i18n/locales/en/drawer.json`
- `apps/mobile/src/i18n/locales/vi/drawer.json`
- `apps/mobile/src/i18n/locales/en/onboarding.json`
- `apps/mobile/src/i18n/locales/vi/onboarding.json`
- `apps/mobile/src/i18n/locales/en/errors.json`
- `apps/mobile/src/i18n/locales/vi/errors.json`

## Notes
- **Cắt cho demo (cần user duyệt):** demo chỉ có copy en + vi; chọn ngôn ngữ khác trong demo → chữ UI fallback en nhưng `lang` gửi OWM vẫn đúng ngôn ngữ chọn. Đủ 9 ngôn ngữ ở Layer 5 (task 02–04).
- Quy ước sở hữu namespace ở layer sau: home → L3-T01/L4-T01, forecast → L3-T02, metrics → L3-T03, astro → L3-T04, hourly → L3-T05, daily → L3-T06, locations → L3-T07, addLocation → L3-T08, settings → L3-T09, drawer → L3-T10, onboarding → L4-T02. Namespace khác: chỉ đọc.
- Task nhiều file vì là dữ liệu dịch (JSON) — logic chỉ 3 file.

## Verification Summary (2026-11-29)
- Builder + dispatcher re-run: typecheck/lint/test PASS (3 suites, 60 tests). Reviewer STRICT PASS r1 (copy vi khớp design-spec §4/§6).

## Residual Risk
- Chưa có nơi import `@/i18n` → app shell (layer-3-task-10) phải import + settings store gọi `applyLanguageSetting(saved)` khi hydrate và khi app về foreground (R-23 Auto).
- Ngôn ngữ chưa complete (vd ja): `i18n.language`=ja nhưng chữ en → formatter ngày/số không được đọc `i18n.language`.
- Tên pha trăng tiếng Việt tự đặt ("Trăng khuyết đầu tháng"… mơ hồ) → cần user/native duyệt.
- Settings chỉ có "1 giờ", design-spec S6 hiển thị "Mỗi giờ" → layer-3-task-09 quyết.
- en copy do builder tự dịch → cần review ngôn ngữ.
