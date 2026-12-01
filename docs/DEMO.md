# Demo Layer 4–5 — hướng dẫn chạy + checklist nghiệm thu

Mốc DEMO = human checkpoint Layer 4 và Layer 5 ("core hoàn chỉnh"). Demo chạy **local** (decision #9): backend + app Android qua Expo Go hoặc dev build. Backend có 2 chế độ: `fixture` (dữ liệu mẫu, không gọi OWM) và `owm` (thời tiết thật từ OpenWeatherMap, Layer 5). Chi tiết từng phần: `crates/api/README.md`, `apps/mobile/README.md`.

## 1. Chạy demo

Mọi lệnh chạy từ root repo, trong Git Bash / shell POSIX (riêng `pnpm dev` có thêm ví dụ PowerShell).

**Cách nhanh — một terminal:** từ root repo chạy `pnpm dev` (backend + Expo Go LAN) hoặc `pnpm dev:client` (backend + dev build). Chế độ backend đổi bằng env như sau:

```powershell
# PowerShell — thời tiết thật OWM (key chỉ truyền qua env của shell; KHÔNG commit, KHÔNG in ra log)
$env:WEATHER_PROVIDER='owm'; $env:OWM_API_KEY='...'; pnpm dev
```

```sh
# Bash (Git Bash) — cùng ý nghĩa; hoặc nạp key từ .env.local ở root như mục b) bên dưới
WEATHER_PROVIDER=owm OWM_API_KEY=... pnpm dev
# hoặc: set -a; . ./.env.local; set +a; WEATHER_PROVIDER=owm pnpm dev
```

Không set env nào thì mặc định là `fixture`. Trên PowerShell, `$env:...` giữ nguyên tới khi đóng cửa sổ: muốn quay lại `fixture` thì chạy `Remove-Item Env:WEATHER_PROVIDER, Env:OWM_API_KEY`. `apps/mobile/.env.local` vẫn cần `EXPO_PUBLIC_API_URL` trỏ tới IP LAN (bảng bên dưới). Cách chạy từng terminal như dưới vẫn dùng được; chi tiết: `README.md` gốc.

**Backend** (terminal 1) — chọn 1 trong 2 chế độ:

```sh
sh crates/api/scripts/fetch-geonames.sh        # lần đầu: tải GeoNames → crates/api/data/

# a) Dữ liệu mẫu (không cần key, kịch bản cố định — xem §2)
GEONAMES_PATH=crates/api/data/cities15000.txt WEATHER_PROVIDER=fixture PORT=8080 \
  cargo run -p weather-api

# b) Thời tiết thật OWM (cần OWM_API_KEY trong .env.local ở root repo — KHÔNG commit, KHÔNG in key ra log)
set -a; . ./.env.local; set +a
GEONAMES_PATH=crates/api/data/cities15000.txt WEATHER_PROVIDER=owm PORT=8080 \
  cargo run -p weather-api

curl http://localhost:8080/healthz              # kiểm tra backend đã lên
```

`WEATHER_PROVIDER=owm` mà thiếu `OWM_API_KEY` → backend dừng ngay khi khởi động với lỗi rõ ràng.

**App** (terminal 2) — tạo `apps/mobile/.env.local` từ `.env.example`, điền `EXPO_PUBLIC_API_URL`:

| Cách chạy | Lệnh | `EXPO_PUBLIC_API_URL` |
|---|---|---|
| Expo Go trên máy thật (dùng được tới trước Layer 7) | `pnpm --dir apps/mobile exec expo start --go --lan` | `http://<IP-LAN>:8080` |
| Dev build trên emulator | `pnpm --dir apps/mobile android` | `http://10.0.2.2:8080` |
| Dev build trên máy thật | `pnpm --dir apps/mobile android` | `http://<IP-LAN>:8080` |

Đổi `.env.local` → dừng và chạy lại Metro. Đổi chế độ backend (fixture ↔ owm) không cần chạy lại Metro: kéo xuống làm mới trên app là đủ.

## 2. Lưu ý dữ liệu trước khi nghiệm thu

### 2a. Chế độ `fixture`

Provider `fixture` chọn **1 trong 4 kịch bản** theo toạ độ (làm tròn 2 số lẻ, `crates/api/src/weather/provider.rs`). Cùng vị trí → luôn cùng kịch bản; giờ được dời theo giờ hiện tại cho trông như dữ liệu thật.

| Kịch bản | Nền | Thử bằng thành phố (thêm qua tìm kiếm S5) |
|---|---|---|
| Nắng + có cảnh báo | `sun` | London (GB), Sydney (AU), Tokyo (JP) |
| Mưa | `rain` | Ho Chi Minh City (VN), Seoul (KR), Berlin (DE) |
| Đêm quang | `night` | Hanoi (VN), Paris (FR), Huế (VN) |
| Âm u, **không có AQI** | `overcast` | Đà Nẵng (VN), Bangkok (TH), Cần Thơ (VN) |

Chọn đúng quốc gia trong kết quả tìm (vd London **GB**, không phải London ở Canada). Nên thêm vị trí bằng **tìm kiếm**, không dựa vào GPS (GPS cho kịch bản tuỳ toạ độ máy). Kiểm nhanh 1 toạ độ: `curl "http://localhost:8080/v1/weather?lat=<lat>&lon=<lon>&lang=vi" -H "X-Install-Id: dev"` rồi xem `current.weather[0].icon`.

Hành vi **đúng, không phải lỗi** khi chạy fixture:
- Chữ mô tả thời tiết luôn tiếng Anh (fixture bỏ qua `lang`) → đổi ngôn ngữ ở Cài đặt chỉ đổi chữ giao diện, **không** đổi mô tả thời tiết. Dùng chế độ `owm` để thấy mô tả đổi theo ngôn ngữ.
- Dòng mưa 60 phút: kịch bản **mưa** có mưa từng phút; nắng và âm u có dữ liệu từng phút nhưng không mưa → câu "không mưa"; kịch bản đêm không có dữ liệu từng phút → dòng ẩn.
- Kịch bản đêm luôn là đêm, bất kể giờ thật.
- Kịch bản âm u ẩn cả khối AQI (giả lập `air: null`).
- Kịch bản nắng có khối cảnh báo.

### 2b. Chế độ `owm` (Layer 5)

- Mô tả thời tiết theo ngôn ngữ app (vd vi "mây đen u ám"); đổi ngôn ngữ ở Cài đặt → kéo làm mới → mô tả đổi theo.
- Dòng mưa 60 phút và khối cảnh báo **có thể vắng** ở nhiều nơi (vd Hà Nội — decision #36): OWM không trả thì app ẩn dòng/khối, không báo lỗi.
- Toạ độ được làm tròn 0.01 trước khi gọi OWM. Mỗi lần làm mới gọi OWM 2 request (One Call + Air Pollution, song song); cache server + trần theo IP vẫn bật nên dùng demo bình thường không lo hết quota.
- OWM lỗi/quá hạn (8 s) → app nhận 503 với message cố định → banner "Không thể cập nhật" (có cache) hoặc màn lỗi (chưa có cache).

### 2c. Chung

- Server cache 600 s (`WEATHER_CACHE_TTL_SECS`) → "Cập nhật lúc" không đổi trong 10 phút dù làm mới. Muốn thấy đổi nhanh: chạy backend với `WEATHER_CACHE_TTL_SECS=60`.

## 3. Checklist nghiệm thu

Đánh dấu `[x]` khi đạt; ghi lỗi kèm màn + bước tái hiện.

**Onboarding (lần đầu mở app / sau khi xoá dữ liệu app)**
- [x] Bước 1 Ngôn ngữ → bước 2 Quyền vị trí → bước 3 °C/°F, xong vào Home
- [x] Cho quyền vị trí → Home hiện vị trí GPS; từ chối → Home hiện "Chưa chọn vị trí" (S11) với nút "CHỌN THÀNH PHỐ", drawer/Cài đặt vẫn dùng được
- [x] Mở lại app → không hiện onboarding nữa

**Home**
- [x] Đủ khối: header vị trí, nhiệt độ hiện tại + cao/thấp + mô tả, theo giờ, theo ngày, chi tiết (UV, gió, áp suất, …), AQI (trừ kịch bản âm u), mặt trời/mặt trăng, cảnh báo (kịch bản nắng)
  Ghi chú nghiệm thu L5: ngày trăng không mọc (vd Hà Nội 01/12, pha hạ huyền) → OWM `moonrise = 0` (API_SPEC §3.5) → card trăng vẫn đủ 3 phần, ô "Trăng mọc" hiện "Không mọc hôm nay" (CR-001, 2026-12-01).
- [x] Nền đủ 4 biến thể `sun` / `rain` / `night` / `overcast` (fixture, thêm các thành phố ở §2a); vuốt ngang giữa vị trí → mỗi trang 1 nền
- [x] Kéo xuống để làm mới chạy được; có skeleton khi tải lần đầu
- [x] Dòng mưa 60 phút (fixture, thành phố kịch bản mưa, vd Ho Chi Minh City): hiện câu tóm tắt mưa; chạm → mở rộng biểu đồ 60 phút ngay trong Home
- [x] Nút ☰ mở drawer; đầu drawer hiện "{vị trí} · {nhiệt độ} {mô tả}" của vị trí đang xem
- [x] Chạm "Thêm" ở tiêu đề khối theo giờ → màn chi tiết theo giờ (S8)
- [x] Chạm 1 hàng ngày → màn chi tiết theo ngày (S9) mở đúng ngày đó; đổi tab ngày được

**Vị trí (S4) + Thêm vị trí (S5)**
- [x] Thêm: tìm theo tên, hoặc chọn quốc gia → thành phố
- [x] Chạm ô tìm ở S4 → S5 mở với bàn phím bật sẵn; mở S5 bằng nút + hoặc "CHỌN THÀNH PHỐ" → bàn phím không tự bật (decision #38)
- [x] Sắp xếp bằng nút Lên/Xuống; thứ tự trang ở Home đổi theo
- [x] Xoá → có Hoàn tác ~5 s; Hoàn tác trả lại vị trí

**Cài đặt (S6)**
- [x] Đơn vị (nhiệt độ, giờ 12/24, định dạng ngày, lượng mưa, gió, áp suất, tầm nhìn): đổi → Home/chi tiết hiển thị theo đơn vị mới
- [x] Ngôn ngữ: đủ **9 ngôn ngữ** (en, vi, pt, es, id, hi, zh, ru, ja); đổi → UI đổi ngay
- [x] Giao diện: Hệ thống / Sáng / Tối
- [x] Cài đặt giữ nguyên sau khi tắt mở lại app

**Layer 5 — thời tiết thật + ngôn ngữ (chạy backend chế độ `owm`)**
- [x] Home hiện dữ liệu thật của vị trí đang xem (nhiệt độ/mô tả khớp nguồn khác, vd trang OWM); vắng dòng mưa 60 phút/cảnh báo không báo lỗi (§2b)
- [x] Đổi ngôn ngữ → kéo làm mới → mô tả thời tiết đổi theo ngôn ngữ
- [x] Số thập phân theo ngôn ngữ app (G8, decision #32): vi "4,2 km", "1,5 m/s"; en "4.2 km". Xem ở khối chi tiết (tầm nhìn, gió, áp suất), dòng mưa, S8, S9
- [x] Chạy qua Home, S6, S8, S9, onboarding với **ít nhất 3 ngôn ngữ mới** (gợi ý: hi, ru, ja hoặc zh): chữ hiển thị đúng ngôn ngữ, không còn chuỗi tiếng Anh sót, không có ô vuông/lỗi font
- [x] Màn hẹp (~360 dp, hoặc cỡ chữ hệ thống lớn): chuỗi dài không bị cắt/vỡ — chú ý ru "Удовлетворительное" (nhãn AQI), ru/pt/es nút "dùng vị trí hiện tại", tag "chỉ khi mở ứng dụng" ở onboarding; nếu bị cắt → ghi lại màn + ngôn ngữ (task follow-up rút gọn chuỗi)
- [x] Hindi (hi): chữ Devanagari không bị cắt dấu trên/dưới ở màn onboarding chọn ngôn ngữ
- [x] Giờ 12h với es: nhãn "a. m."/"p. m." ở dải theo giờ không bị cắt

**Ngoại tuyến + tự làm mới**

> Expo Go / dev build tải JS từ Metro qua mạng → **không** tắt hẳn app rồi mở lại khi đang mất mạng (app sẽ không lên — không phải lỗi). Mở lạnh khi offline chỉ kiểm được trên bản release, ngoài demo. Tắt hẳn process backend (không phản hồi) thì app cũng coi là ngoại tuyến — không có HTTP response = `offline` (`apps/mobile/src/api/client.ts`, decision #16) → banner "Ngoại tuyến", đây là hành vi đúng. Banner lỗi server "Không thể cập nhật" chỉ hiện khi backend **trả về** HTTP lỗi (vd 429/5xx) — cách thử ở mục "Lỗi server có cache" bên dưới.

- [x] Đã xem 1 vị trí, app đang mở → bật chế độ máy bay (emulator: tắt mạng) → kéo làm mới hoặc ra nền rồi vào lại: Home vẫn hiện dữ liệu cache + banner "Ngoại tuyến — cập nhật lúc …" + nút "Thử lại"
- [x] Bật mạng lại → tự tải, banner biến mất
- [x] Lỗi server có cache (decision #16): đã xem 1 vị trí, app đang mở, máy có mạng → dừng backend rồi chạy lại ở chế độ `owm` với key **giả** (không dùng/in key thật) để backend **trả về** 503 `upstream_unavailable`:

  ```bash
  OWM_API_KEY=khong-hop-le GEONAMES_PATH=crates/api/data/cities15000.txt WEATHER_PROVIDER=owm PORT=8080 \
    cargo run -p weather-api
  ```

  → kéo làm mới: Home vẫn hiện cache + banner cam "Không thể cập nhật — dữ liệu lúc …" (khác banner Ngoại tuyến). Dừng backend, chạy lại bằng lệnh thật ở §1 (b) → kéo làm mới: tải được, banner mất.

  Ghi chú: chỉ tắt backend (không chạy lại) → banner "Ngoại tuyến" là **đúng** (xem ghi chú đầu mục). Khi deploy sau reverse proxy, backend chết thường được proxy trả 502 → app hiện banner lỗi server.
- [x] (Tuỳ chọn) Vị trí chưa có cache + không mạng → màn lỗi "Không có kết nối mạng" + "Thử lại". Cách thử: thêm vị trí mới (cần mạng), tắt mạng **trước khi** dữ liệu tải xong — khó canh, bỏ qua nếu không tái hiện được
- [x] Tự làm mới: chọn "30 phút" ở Cài đặt → để app ở nền > 30 phút rồi mở lại → dữ liệu tải lại ("Cập nhật lúc" đổi). App chỉ tự làm mới khi đang mở/quay lại foreground, không chạy nền

## 4. Lệch design G13 — đã duyệt

User duyệt cả 4 mục ở checkpoint Layer 4 (decision #41): giữ như code, `.context/design-spec.md` đã cập nhật cho khớp.

| # | Lệch so với design-spec ban đầu | Decision |
|---|---|---|
| 1 | S9: tab đầu ghi "Hôm nay" thay vì thứ + ngày | #24 |
| 2 | Cài đặt: hàng "Tự động làm mới" hiện nhãn "1 giờ" thay vì "Mỗi giờ" | #26 |
| 3 | Khối AQI: màu mức 4–5 (hết ĐX) | #22 |
| 4 | S4a: nút xoá vị trí màu đỏ `status.danger` | #25 |

## 5. Hoãn — KHÔNG có trong demo

| Hạng mục | Khi nào |
|---|---|
| Quảng cáo (banner cao 0 dp, decision #7), analytics | Layer 7+ |
| Gói VIP / billing, Paywall | Layer 7+ |
| Thông báo (push, cảnh báo mưa, tóm tắt hàng ngày) | Layer 11+ |
| Deep link đi qua onboarding (decision #33) | layer-13-task-02 |
| Card xem trước thời tiết ở Onboarding bước °C/°F (decision #34) | Chưa gán task |
| Khoảng cách dòng ≥ 1.35 cho Hindi ở toàn app (hiện mới ở màn onboarding chọn ngôn ngữ, design-spec §0.8) | Chưa gán task (residual checkpoint L5) |
| Bản dịch pt/es/id/hi/zh/ru/ja do người bản ngữ duyệt | Layer 14 |
