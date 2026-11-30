# Task 03: Hướng dẫn chạy demo + checklist nghiệm thu demo

## Layer
4

## Lane
A

## Type
build (initial)

## Requirements
R-00 (app chạy dev build), R-70 (không key trong APK)

## OQ Gate
none

## Description
Tài liệu chạy demo end-to-end trên máy dev: backend chế độ fixture (`WEATHER_PROVIDER=fixture`, tải GeoNames), app dev build Android với `EXPO_PUBLIC_API_URL` = `http://10.0.2.2:<port>` (emulator) hoặc IP LAN (máy thật), checklist nghiệm thu demo cho human checkpoint Layer 4.

## Dependencies
- layer-2-task-01 (backend chạy được)
- layer-0-task-02 (app chạy được)

## Acceptance Criteria
- [ ] README backend: env cần (tên, không giá trị), lệnh `cargo run -p weather-api`, tải GeoNames, Docker
- [ ] README app: cài, `.env.local` từ `.env.example`, `expo run:android`, lưu ý cleartext HTTP cho dev (nếu cần) chỉ ở dev build
- [ ] `docs/DEMO.md`: checklist demo (onboarding, Home đủ khối + nền 4 biến thể qua các vị trí khác nhau, giờ/ngày, Vị trí thêm/xoá/sắp xếp, Cài đặt đơn vị/ngôn ngữ/giao diện, offline có cache, tự làm mới) + danh sách **cái gì hoãn** (OWM thật, 7 ngôn ngữ, ads, billing, thông báo)

- [ ] Checklist demo có mục để user DUYỆT các lệch design (G13 (spec-validator L3)): tab đầu S9 "Hôm nay" (decision #24), nhãn tự làm mới "1 giờ" (decision #26), màu AQI mức 4–5 (ĐX, decision #22), nút xoá S4a chưa đỏ (decision #25). Duyệt xong → cập nhật design-spec cho khớp (như decision #18).
- [ ] Hướng dẫn ghi 2 cách chạy app: **Expo Go** (`expo start --go`, nhanh, chỉ tới trước Layer 8 khi chưa có SDK native ads/Firebase/Adjust/Billing; app Expo Go phải hỗ trợ SDK 58; `EXPO_PUBLIC_API_URL` = IP LAN) và **dev build** (`pnpm --dir apps/mobile android`; emulator dùng `http://10.0.2.2:8080`). Sửa câu "không dùng Expo Go" trong README cho đúng (user hỏi 2026-11-30).
## Verify
- skip, docs-only (không có code để verify); reviewer đối chiếu nội dung với spec/design-spec

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS
- [ ] committed

## Files to Create/Modify
- `docs/DEMO.md`
- `crates/api/README.md`
- `apps/mobile/README.md`

## Notes
- Docs-only; human chạy checklist ở checkpoint Layer 4 = **mốc DEMO**.
- Replan 2026-11-30 (lane A): README backend ghi thêm env `RATE_LIMIT_IP_PER_MIN`, `WEATHER_CACHE_MAX_ENTRIES` (tên đã chốt cho layer-4-task-04). SDK native giờ vào ở **Layer 7** (layer-7-task-03) chứ không phải Layer 8 → khi viết hướng dẫn, Expo Go dùng được tới **trước Layer 7** (AC giữ nguyên văn, nội dung theo mốc mới).
