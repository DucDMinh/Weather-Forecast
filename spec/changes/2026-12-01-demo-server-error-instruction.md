---
id: demo-server-error-instruction
type: bug
status: pending
created: 2026-12-01
---

# docs/DEMO.md: hướng dẫn thử banner "Không thể cập nhật" sai cách tái hiện

## Yêu cầu
Sửa mục checklist "Lỗi server có cache (decision #16)" trong `docs/DEMO.md` §3 cho đúng hành vi app: banner lỗi server chỉ hiện khi backend **trả về** lỗi 429/5xx; tắt hẳn backend (không phản hồi) thì app hiện banner Ngoại tuyến — đây là hành vi đúng theo decision #16 và `apps/mobile/src/api/client.ts` (không có HTTP response = `offline`).

## Bối cảnh / tái hiện (bug — tài liệu)
- Bước tái hiện theo DEMO hiện tại: app đang mở, máy có mạng, tắt process backend → kéo làm mới.
- Expected theo DEMO: "Không thể cập nhật — dữ liệu lúc …".
- Actual (đúng code + #16): "Ngoại tuyến — cập nhật lúc …" + "Thử lại".
- Cách tái hiện đúng đã kiểm 2026-12-01: chạy backend `WEATHER_PROVIDER=owm` với `OWM_API_KEY` sai → `/v1/weather` trả 503 `upstream_unavailable` → app hiện banner cam "Không thể cập nhật — dữ liệu lúc …"; chạy lại backend key thật → làm mới, banner mất.
- Ghi chú: `.context/review-reports/device-test-2026-12-01.md` (B5).

## Acceptance (bắt buộc)
- [ ] `docs/DEMO.md` §3 mục lỗi server: hướng dẫn tái hiện bằng backend trả 5xx (vd key OWM sai, lệnh cụ thể, KHÔNG in key thật) thay cho "tắt backend"
- [ ] Ghi rõ: tắt hẳn backend → banner Ngoại tuyến là đúng (không phản hồi = offline); khi deploy sau proxy, backend chết thường trả 502 → banner lỗi server
- [ ] Ghi chú > ở đầu mục Ngoại tuyến (dòng "Tắt backend không phải là offline…") sửa cho khớp

## Ghi chú
- Không đổi code, không đổi contract. Không đổi decision #16.
