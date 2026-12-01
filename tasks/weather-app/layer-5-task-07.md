# Task 07: i18n: chuẩn hoá bản dịch es về es-ES (decision #44)

## Layer
5

## Lane
A

## Mapped from
- Follow-up reviewer layer-5-task-03 MINOR 3 (es trộn es-ES / es-419) — user chọn sửa trong Layer 5, trước checkpoint (2026-12-01, decision #44).

## Type
build (initial) — follow-up

## Requirements
R-32, R-20 (9 ngôn ngữ)

## OQ Gate
none

## Description
Bản dịch `es` (layer-5-task-03) lẫn từ/ngữ pháp kiểu Mỹ Latinh (vd "compraste"). Rà toàn bộ 14 namespace `es` và chuẩn hoá về tiếng Tây Ban Nha chuẩn Tây Ban Nha (es-ES), xưng "tú": từ vựng (vd ordenador/móvil thay computadora/celular, coger/ver tuỳ ngữ cảnh), thì quá khứ gần (pretérito perfecto "has comprado" thay "compraste" khi nói việc vừa xảy ra), ngày giờ/đơn vị theo thói quen Tây Ban Nha. Không đổi key, không đổi các chuỗi đã đúng es-ES.

## Dependencies
- layer-5-task-03 (bản dịch es đã có, commit 80e60d9)

## Acceptance Criteria
- [x] Mọi chuỗi trong `apps/mobile/src/i18n/locales/es/*.json` dùng chuẩn es-ES (từ vựng, thì quá khứ gần, xưng "tú"); liệt kê trong report từng chuỗi đã đổi (key: cũ → mới, lý do)
- [x] Key, placeholder `{{…}}`, dấu gạch dài R-30, đơn vị/tên riêng giữ nguyên; parity test pass
- [x] Tiện thể sửa NIT reviewer L5-T03 thuộc es: `common:on`/`common:off` đang để "ON"/"OFF" tiếng Anh → dịch es-ES ngắn gọn; câu gượng `rainLine.startsAt`, `rateLimited.title`; "tú mismo"/"yo mismo" trung tính giới nếu tự nhiên được

## Verify
- `pnpm --dir apps/mobile typecheck` (web_typecheck)
- `pnpm --dir apps/mobile lint` (web_lint)
- `pnpm --dir apps/mobile test` (phần pnpm của test_command)

## DoD (Definition of Done)
- [x] Code written (chỉ trong scope)
- [x] Tests added + pass
- [x] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [x] Reviewer độc lập PASS
- [x] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `apps/mobile/src/i18n/locales/es/*.json` (14 namespace)

## Notes
- KHÔNG sửa `es/index.ts` (trừ khi cần), `languages.ts`, `parity.test.ts`, locale khác (lane B đang/ sẽ làm id/hi/zh/ru/ja).
- Vẫn là bản dịch máy — người bản ngữ es-ES duyệt ở Layer 14.

## Verification summary (builder, round 2 sau reviewer FAIL round 1)
Đổi trong `apps/mobile/src/i18n/locales/es/*.json` (key: cũ → mới, lý do):

Vòng 1 (đã làm trước):
- `common.on` ON → SÍ, `common.off` OFF → NO (sau đổi thành ACTIVADO/DESACTIVADO ở vòng 2)
- `errors.rateLimited.title` "Actualizas un poco demasiado rápido" → "Estás actualizando demasiado rápido" (câu gượng)
- `forecast.rainLine.startsAt` → "Empezará a llover hacia las {{time}}" (câu gượng)
- `home.noLocation.pickTitle` "O elige una ciudad tú mismo" → "O elige una ciudad manualmente" (giới tính)
- `onboarding.location.chooseManually` "Elegiré una ciudad yo mismo" → "Elegir una ciudad manualmente" (giới tính)
- `settings.other.restoreSubtitle` "Recupera un plan que ya compraste" → "…que ya has comprado" (es-419 → pretérito perfecto)
- `units.windSpeed.knots` knots → nudos

Vòng 2 (reviewer FAIL round 1):
- MAJOR, pretérito indefinido → pretérito perfecto cho việc vừa xảy ra:
  - `errors.upstreamUnavailable.title` "No se pudo cargar la previsión" → "No se ha podido cargar la previsión"
  - `errors.generic.title` "No se pudo cargar la previsión" → "No se ha podido cargar la previsión"
  - `errors.generic.body` "Algo salió mal. Inténtalo de nuevo." → "Algo ha salido mal. Inténtalo de nuevo."
  - `home.updateFailed.banner` "No se pudo actualizar — datos de {{time}}" → "No se ha podido actualizar — datos de {{time}}" (giữ dấu gạch dài R-30)
  - `addLocation.loadFailed` "No se pudo cargar la lista." → "No se ha podido cargar la lista."
  - `settings.other.restoreNotFound` "No se encontró ningún plan comprado" → "No se ha encontrado ningún plan comprado"
- MINOR 1: `common.on` / `common.off` → "ACTIVADO" / "DESACTIVADO" (state của switch, khớp `settings.autoRefresh.option.off` "Desactivada")
- NIT:
  - `forecast.rainLine.stopsAt` "Lloviendo, parará hacia las {{time}}" → "Está lloviendo; parará hacia las {{time}}"
  - `forecast.period.am` "AM" → "a. m."; `forecast.period.pm` "PM" → "p. m." (RAE). Đã kiểm: `weather/format.ts:79` chỉ nối chuỗi `t()` hiển thị, test es không assert AM/PM.
  - `metrics.cloudCover` "Cobertura de nubes" → "Nubosidad"
  - `settings.notifications.severeAlert` "Alerta de tiempo severo" → "Alerta por mal tiempo"
- NIT không làm: `common.done` / `locations.done` "Listo" (reviewer ghi "cả hai đều chấp nhận được").

Rà 14 namespace (vòng 2): đọc lại toàn bộ, gồm astro, daily, drawer, hourly mà reviewer chưa audit; không còn pretérito indefinido cho việc vừa xảy ra (grep salió/pudo/encontró/falló/compraste = 0); không còn es-419 đã biết (computadora/celular/coger). Chỉ còn dấu gạch dài R-30 ở 2 banner `home.offline.banner` và `home.updateFailed.banner`. Key, placeholder `{{…}}`, đơn vị/tên riêng giữ nguyên.

Verify (round 2):
- `pnpm --dir apps/mobile typecheck`: PASS (tsc --noEmit, exit 0).
- `pnpm --dir apps/mobile lint`: PASS (eslint ., exit 0).
- `pnpm --dir apps/mobile test`: PASS, 31/31 suites, 641/641 tests (gồm parity.test.ts).

Residual risk:
- Bản dịch máy, cần người bản ngữ es-ES soát ở Layer 14.
- Độ dài "Estás actualizando demasiado rápido", "Empezará a llover…", "ACTIVADO/DESACTIVADO" chưa kiểm trên màn 360dp thật.
- `common.on/off` chưa có màn nào dùng (reviewer xác nhận), nên tác động UI hiện tại bằng 0.
