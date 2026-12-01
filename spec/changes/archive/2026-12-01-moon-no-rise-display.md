---
id: moon-no-rise-display
type: feature
status: done
created: 2026-12-01
---

# Card trăng: hiển thị rõ khi trong ngày trăng không mọc/không lặn

## Yêu cầu
MODIFY khối 9 "Mặt trời & Mặt trăng" (`SunMoonCard`, design-spec §4.18): khi trong ngày không có sự kiện trăng mọc (hoặc trăng lặn), **không ẩn ô** nữa mà giữ ô và hiện trạng thái rõ ràng, để card luôn đủ bố cục "Trăng mọc · pha trăng · Trăng lặn" như design-spec và người dùng không tưởng là lỗi.

## Bối cảnh / tái hiện
- Màn: Home, khối Mặt trời & Mặt trăng, card trăng (backend `owm`).
- Ví dụ: Hà Nội ngày 2026-12-01 — pha 0,75 (hạ huyền), trăng mọc lần trước cuối ngày 30/11, lần kế 00:11 ngày 02/12 → trong ngày 01/12 trăng không mọc. OWM trả `moonrise = 0` → backend bỏ field (`crates/api/src/weather/normalize.rs:32`, `docs/API_SPEC.md` §3.5) → app ẩn ô (`apps/mobile/src/features/home/SunMoonCard.tsx:162`).
- Expected (user, nghiệm thu DEMO checkpoint L5): card vẫn có ô "Trăng mọc", hiện trạng thái "không có trong ngày".
- Actual: chỉ thấy "Trăng lặn" + pha trăng; user không biết là lỗi hay tính năng.
- Đây là hành vi đúng về dữ liệu (không phải bug) — đổi cách hiển thị.

## Acceptance (bắt buộc)
- [x] Ngày không có `moonrise` → ô "Trăng mọc" vẫn hiện, nội dung thể hiện "không mọc hôm nay" (dạng chốt với user: "—" hay chữ, vd vi "Không mọc hôm nay"); tương tự cho `moonset` vắng
- [x] Nếu dùng chữ: key i18n mới đủ 9 ngôn ngữ, parity test pass; nhãn a11y của ô đọc đúng trạng thái
- [x] Card trăng giữ bố cục 3 phần, không nhảy layout giữa ngày có/không có sự kiện
- [x] Mặt trời (vùng cực không mọc/lặn) xử lý nhất quán nếu cùng component — hoặc ghi rõ không đổi
- [x] Test render: thiếu `moonrise`, thiếu `moonset`, thiếu cả hai (còn pha) — card hiện đúng

## Ghi chú
- Ref: R-21 (khối Home), design-spec §4.18 / dòng 279 ("Card 2: Trăng mọc · glyph pha trăng 56 + tên pha · Trăng lặn"), `docs/API_SPEC.md` §3.5 (sự kiện vắng → field vắng — **không** đổi contract API).
- Câu hỏi mở cho change-request hỏi user: hiển thị "—" (không thêm key i18n) hay chữ "Không mọc hôm nay" (thêm 1–2 key × 9 ngôn ngữ).
- Nguồn: user nghiệm thu `docs/DEMO.md` §3 checkpoint Layer 5 (2026-12-01).
- **Quyết định user 2026-12-01 (resume):** dùng chữ rõ ràng (vd vi "Không mọc hôm nay" / "Không lặn hôm nay") — thêm key i18n × 9 ngôn ngữ. Làm SAU CR-003 (SunMoonCard dùng `formatTime`).
