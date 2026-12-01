# Demo Layer 4 — hướng dẫn chạy + checklist nghiệm thu

Mốc DEMO = human checkpoint Layer 4. Demo chạy **local** (decision #9): backend chế độ `fixture` (dữ liệu mẫu, không gọi OWM) + app Android qua Expo Go hoặc dev build. Chi tiết từng phần: `crates/api/README.md`, `apps/mobile/README.md`.

## 1. Chạy demo

Mọi lệnh chạy từ root repo, trong Git Bash / shell POSIX.

**Backend** (terminal 1):

```sh
sh crates/api/scripts/fetch-geonames.sh        # lần đầu: tải GeoNames → crates/api/data/
GEONAMES_PATH=crates/api/data/cities15000.txt WEATHER_PROVIDER=fixture PORT=8080 \
  cargo run -p weather-api
curl http://localhost:8080/healthz              # kiểm tra backend đã lên
```

**App** (terminal 2) — tạo `apps/mobile/.env.local` từ `.env.example`, điền `EXPO_PUBLIC_API_URL`:

| Cách chạy | Lệnh | `EXPO_PUBLIC_API_URL` |
|---|---|---|
| Expo Go trên máy thật (dùng được tới trước Layer 7) | `pnpm --dir apps/mobile exec expo start --go --lan` | `http://<IP-LAN>:8080` |
| Dev build trên emulator | `pnpm --dir apps/mobile android` | `http://10.0.2.2:8080` |
| Dev build trên máy thật | `pnpm --dir apps/mobile android` | `http://<IP-LAN>:8080` |

Đổi `.env.local` → dừng và chạy lại Metro.

## 2. Dữ liệu fixture — lưu ý trước khi nghiệm thu

Provider `fixture` chọn **1 trong 4 kịch bản** theo toạ độ (làm tròn 2 số lẻ, `crates/api/src/weather/provider.rs`). Cùng vị trí → luôn cùng kịch bản; giờ được dời theo giờ hiện tại cho trông như dữ liệu thật.

| Kịch bản | Nền | Thử bằng thành phố (thêm qua tìm kiếm S5) |
|---|---|---|
| Nắng + có cảnh báo | `sun` | London (GB), Sydney (AU), Tokyo (JP) |
| Mưa | `rain` | Ho Chi Minh City (VN), Seoul (KR), Berlin (DE) |
| Đêm quang | `night` | Hanoi (VN), Paris (FR), Huế (VN) |
| Âm u, **không có AQI** | `overcast` | Đà Nẵng (VN), Bangkok (TH), Cần Thơ (VN) |

Chọn đúng quốc gia trong kết quả tìm (vd London **GB**, không phải London ở Canada). Nên thêm vị trí bằng **tìm kiếm**, không dựa vào GPS (GPS cho kịch bản tuỳ toạ độ máy). Kiểm nhanh 1 toạ độ: `curl "http://localhost:8080/v1/weather?lat=<lat>&lon=<lon>&lang=vi" -H "X-Install-Id: dev"` rồi xem `current.weather[0].icon`.

Hành vi **đúng, không phải lỗi** khi chạy fixture:
- Chữ mô tả thời tiết luôn tiếng Anh (fixture bỏ qua `lang`) → đổi ngôn ngữ ở Cài đặt chỉ đổi chữ giao diện, **không** đổi mô tả thời tiết. Việc app gửi lại `lang` mới (R-23) đã có test tự động; thấy mô tả đổi theo ngôn ngữ khi dùng provider OWM thật (Layer 5).
- Dòng mưa 60 phút: kịch bản **mưa** có mưa từng phút; nắng và âm u có dữ liệu từng phút nhưng không mưa → câu "không mưa"; kịch bản đêm không có dữ liệu từng phút → dòng ẩn.
- Kịch bản đêm luôn là đêm, bất kể giờ thật.
- Kịch bản âm u ẩn cả khối AQI (giả lập `air: null`).
- Kịch bản nắng có khối cảnh báo.
- Server cache 600 s (`WEATHER_CACHE_TTL_SECS`) → "Cập nhật lúc" không đổi trong 10 phút dù làm mới. Muốn thấy đổi nhanh: chạy backend với `WEATHER_CACHE_TTL_SECS=60`.

## 3. Checklist nghiệm thu

Đánh dấu `[x]` khi đạt; ghi lỗi kèm màn + bước tái hiện.

**Onboarding (lần đầu mở app / sau khi xoá dữ liệu app)**
- [ ] Bước 1 Ngôn ngữ → bước 2 Quyền vị trí → bước 3 °C/°F, xong vào Home
- [ ] Cho quyền vị trí → Home hiện vị trí GPS; từ chối → Home hiện "Chưa chọn vị trí" (S11) với nút "CHỌN THÀNH PHỐ", drawer/Cài đặt vẫn dùng được
- [ ] Mở lại app → không hiện onboarding nữa

**Home**
- [ ] Đủ khối: header vị trí, nhiệt độ hiện tại + cao/thấp + mô tả, theo giờ, theo ngày, chi tiết (UV, gió, áp suất, …), AQI (trừ kịch bản âm u), mặt trời/mặt trăng, cảnh báo (kịch bản nắng)
- [ ] Nền đủ 4 biến thể `sun` / `rain` / `night` / `overcast` (thêm các thành phố ở §2); vuốt ngang giữa vị trí → mỗi trang 1 nền
- [ ] Kéo xuống để làm mới chạy được; có skeleton khi tải lần đầu
- [ ] Dòng mưa 60 phút (thành phố kịch bản mưa, vd Ho Chi Minh City): hiện câu tóm tắt mưa; chạm → mở rộng biểu đồ 60 phút ngay trong Home
- [ ] Nút ☰ mở drawer; đầu drawer hiện "{vị trí} · {nhiệt độ} {mô tả}" của vị trí đang xem
- [ ] Chạm "Thêm" ở tiêu đề khối theo giờ → màn chi tiết theo giờ (S8)
- [ ] Chạm 1 hàng ngày → màn chi tiết theo ngày (S9) mở đúng ngày đó; đổi tab ngày được

**Vị trí (S4) + Thêm vị trí (S5)**
- [ ] Thêm: tìm theo tên, hoặc chọn quốc gia → thành phố
- [ ] Chạm ô tìm ở S4 → S5 mở với bàn phím bật sẵn; mở S5 bằng nút + hoặc "CHỌN THÀNH PHỐ" → bàn phím không tự bật (decision #38)
- [ ] Sắp xếp bằng nút Lên/Xuống; thứ tự trang ở Home đổi theo
- [ ] Xoá → có Hoàn tác ~5 s; Hoàn tác trả lại vị trí

**Cài đặt (S6)**
- [ ] Đơn vị (nhiệt độ, giờ 12/24, định dạng ngày, lượng mưa, gió, áp suất, tầm nhìn): đổi → Home/chi tiết hiển thị theo đơn vị mới
- [ ] Ngôn ngữ: chỉ **en + vi** có bản dịch (decision #4); đổi → UI đổi ngay
- [ ] Giao diện: Hệ thống / Sáng / Tối
- [ ] Cài đặt giữ nguyên sau khi tắt mở lại app

**Ngoại tuyến + tự làm mới**

> Expo Go / dev build tải JS từ Metro qua mạng → **không** tắt hẳn app rồi mở lại khi đang mất mạng (app sẽ không lên — không phải lỗi). Mở lạnh khi offline chỉ kiểm được trên bản release, ngoài demo. Tắt backend **không** phải là offline: máy vẫn có mạng nên app hiện banner lỗi server kèm cache (decision #16), khác banner ngoại tuyến.

- [ ] Đã xem 1 vị trí, app đang mở → bật chế độ máy bay (emulator: tắt mạng) → kéo làm mới hoặc ra nền rồi vào lại: Home vẫn hiện dữ liệu cache + banner "Ngoại tuyến — cập nhật lúc …" + nút "Thử lại"
- [ ] Bật mạng lại → tự tải, banner biến mất
- [ ] Lỗi server có cache (decision #16): app đang mở, máy có mạng, **tắt backend** → kéo làm mới: Home vẫn hiện cache + banner "Không thể cập nhật — dữ liệu lúc …" (khác banner Ngoại tuyến); bật lại backend → làm mới được
- [ ] (Tuỳ chọn) Vị trí chưa có cache + không mạng → màn lỗi "Không có kết nối mạng" + "Thử lại". Cách thử: thêm vị trí mới (cần mạng), tắt mạng **trước khi** dữ liệu tải xong — khó canh, bỏ qua nếu không tái hiện được
- [ ] Tự làm mới: chọn "30 phút" ở Cài đặt → để app ở nền > 30 phút rồi mở lại → dữ liệu tải lại ("Cập nhật lúc" đổi). App chỉ tự làm mới khi đang mở/quay lại foreground, không chạy nền

## 4. Lệch design cần DUYỆT (G13, spec-validator L3)

Chọn **Duyệt** (giữ như code, cập nhật `.context/design-spec.md` cho khớp — như decision #18) hoặc **Sửa** (mở task sửa code).

| # | Lệch so với design-spec | Decision | Duyệt / Sửa |
|---|---|---|---|
| 1 | S9: tab đầu ghi "Hôm nay" thay vì thứ + ngày | #24 | [ ] Duyệt · [ ] Sửa |
| 2 | Cài đặt: hàng "Tự động làm mới" hiện nhãn "1 giờ" thay vì "Mỗi giờ" | #26 | [ ] Duyệt · [ ] Sửa |
| 3 | Khối AQI: màu mức 4–5 là đề xuất (ĐX), chưa duyệt | #22 | [ ] Duyệt · [ ] Sửa |
| 4 | S4a: nút xoá vị trí màu đỏ `status.danger` — layer-4-task-05 đã sửa (9eba3a6) → chỉ cần xác nhận nút đỏ | #25 | [ ] Duyệt · [ ] Sửa |

## 5. Hoãn — KHÔNG có trong demo

| Hạng mục | Khi nào |
|---|---|
| Thời tiết OWM thật (`WEATHER_PROVIDER=owm` hiện dừng khi khởi động; key đã hoạt động — decision #36) | Layer 5 (layer-5-task-01) |
| 7 ngôn ngữ còn lại (id, hi, zh, ru, ja, pt, es) — hiện fallback UI en | Layer 5 |
| Quảng cáo (banner cao 0 dp, decision #7), analytics | Layer 7+ |
| Gói VIP / billing, Paywall | Layer 7+ |
| Thông báo (push, cảnh báo mưa, tóm tắt hàng ngày) | Layer 11+ |
| Số thập phân theo ngôn ngữ (vi "4,2"; demo hiện "4.2", decision #32) | layer-5-task-02 |
| Deep link đi qua onboarding (decision #33) | layer-13-task-02 |
| Card xem trước thời tiết ở Onboarding bước °C/°F (decision #34) | Chưa gán task |
