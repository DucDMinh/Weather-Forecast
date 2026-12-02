---
id: backend-real-weather-only
type: feature
status: done
created: 2026-12-02
---

# Backend luôn lấy dữ liệu thời tiết thật (OWM), bỏ chế độ demo `fixture` khi chạy

## Yêu cầu
User báo "khu vực Cầu Giấy hiển thị sai nhiệt độ (0 °C)" qua `/fix-bug`. Root cause: server chạy `WEATHER_PROVIDER=fixture`
(mặc định), `FixtureProvider` chọn 1 trong 4 kịch bản mẫu theo hash toạ độ (`crates/api/src/weather/provider.rs:146`).
Toạ độ Cầu Giấy (vd 21.0286,105.7836) rơi vào `onecall_overcast.json` (`temp -0.5`, daily `-3/2`) → app làm tròn `-0.5` → `0°`.
App/quy đổi đơn vị KHÔNG lỗi (đã kiểm `units.ts`).

User chốt hướng xử lý: **"đổi để backend luôn luôn lấy dữ liệu thật, không dùng demo"**.

Quyết định đã chốt với user (2026-12-02):
- Gỡ lựa chọn `fixture` khỏi **runtime** (env `WEATHER_PROVIDER`, `Dockerfile`, `scripts/dev.mjs`). Server chỉ chạy OWM thật.
  Thiếu `OWM_API_KEY` → server KHÔNG khởi động, báo lỗi rõ.
- **Giữ `FixtureProvider` làm test double** (chỉ test/CI dùng; CI không có secret) — không ai chọn được khi chạy thật.
- `pnpm dev` (root `scripts/dev.mjs`) **tự đọc `OWM_API_KEY` từ `.env.local`** ở root (git-ignored), không in key ra log;
  biến đã set trong shell vẫn thắng; thiếu key → báo lỗi rõ rồi dừng.

## Bối cảnh / tái hiện (bug)
- Màn/route/role: Home (nhiệt độ hiện tại, dải giờ, dải ngày) + Danh sách địa điểm; vị trí GPS quanh Cầu Giấy, Hà Nội.
- Bước tái hiện: backend chạy mặc định (fixture) → GPS tại ~21.03,105.78 → `GET /v1/weather` trả kịch bản `overcast`.
- Expected: nhiệt độ thật của Hà Nội.
- Actual: current `-0.5` → hiển thị `0°`; hourly `-0.5, 0.1, 0.8…`; daily `-3/2`.

## Acceptance (bắt buộc)
- [x] Chạy backend không set `WEATHER_PROVIDER` → dùng OWM; thiếu `OWM_API_KEY` → thoát với lỗi nêu đúng tên biến (không panic).
- [x] `WEATHER_PROVIDER=fixture` khi chạy server thật bị từ chối (hoặc biến bị gỡ) — không còn đường chạy demo ngoài test.
- [x] `pnpm dev` ở root nạp `OWM_API_KEY` từ `.env.local`; key không xuất hiện trong log; thiếu key → báo cách khắc phục.
- [x] `Dockerfile` không còn `WEATHER_PROVIDER=fixture`.
- [x] CI xanh không cần secret: test/CI dùng `FixtureProvider` trực tiếp (không qua env runtime).
- [x] `cargo fmt/clippy/test` + test config mới (default owm, thiếu key, fixture bị từ chối) PASS.
- [x] Cập nhật `SPECIFICATIONS.md` (env table + Decision 1 → superseded), `decisions.md` (decision mới), `README.md`,
      `docs/DEMO.md`, `crates/api/README.md`, `apps/mobile/README.md`; ghi `no doc impact` cho phần không đổi.
- [x] Không đổi API contract `/v1/weather`, không đụng code app mobile.

## Ghi chú
- Classification: MODIFY (đổi behavior/spec backend). Spec delta + bump `spec_version` + `spec/test-scope/current.json` (trigger `feature-update`).
- Risk dự kiến: MEDIUM (đổi cấu hình khởi động, dev/CI/Docker). Reviewer STRICT vì đụng config/secret handling.
- Hệ quả vận hành: máy dev/staging phải có `OWM_API_KEY`; hết quota OWM → app thấy lỗi thật (đã có banner "Không thể cập nhật").
- File ảnh hưởng dự kiến: `crates/api/src/config.rs`, `src/weather/{mod,provider}.rs`, `tests/{db_migrate,me_api,weather_normalize}.rs`,
  `.github/workflows/ci.yml`, `crates/api/Dockerfile`, `scripts/dev.mjs`, các README/DEMO, `SPECIFICATIONS.md`.
