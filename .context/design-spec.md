# Design Spec: Weather App (Aether)

> Sinh bởi agent `design` ngày 2026-11-29 (bước 3 của `/start`). Chuyển hoá **mẫu design đã duyệt** (canvas 11 artboard
> "Weather App: Mẫu design (Aether)", user duyệt 2026-11-29) + PDF foundations Aether thành spec cho builder.
> **Không thiết kế lại.** Phần nào mẫu không vẽ được đánh dấu **`ĐX`** (đề xuất). User đã quyết OQ-D1..D10 ngày 2026-11-29 (§8); mục đã quyết ghi **`Duyệt`**.
>
> - Token: `.claude/skills/rust-mobile-guidelines/design-tokens.md` (stack thực tế là Expo RN, xem banner đầu file đó).
> - Yêu cầu: `SPECIFICATIONS.md` v1.1.1 (R-20..R-28, R-30, R-41; tham chiếu R-31, R-42..R-44).
> - Builder **đọc token trước** khi viết bất kỳ component UI nào; component chỉ dùng **role token**, không hex trực tiếp.
> - Kích thước tính bằng dp (1 px artboard = 1 dp). Màn chuẩn 390 × 844.
> - Copy trong app xưng **"bạn"**. Copy dưới đây là tiếng Việt mẫu; mọi chuỗi đi qua i18n (9 ngôn ngữ, R-32).

---

## 0. Design read & quy tắc chung

**Design read:** app tiện ích thời tiết Android cho người dùng phổ thông, ngôn ngữ tối yên tĩnh nhiều thông tin (Aether), native RN + token riêng.
**Dials:** VARIANCE 3 · MOTION 3 · DENSITY 6 (lý do ở file token §0).

Quy tắc áp dụng mọi màn:

1. **Theme:** Cài đặt Giao diện `system | light | dark` (mặc định `system`, theo `useColorScheme()`). Đổi áp dụng ngay toàn app qua theme context, không khởi động lại (R-28 AC). Cấu trúc màn **giống nhau** ở 2 theme, chỉ đổi role màu.
2. **Lề màn** 20 dp; header dùng padding ngang 8 dp để nút icon 48 dp thẳng hàng với lề 20 ở phần icon.
3. **Safe area:** nội dung dưới status bar (status bar trong suốt, icon sáng ở dark và trên gradient tối; icon tối ở light). Banner đáy cộng thêm inset đáy (gesture bar).
4. **Banner quảng cáo (R-41):** 1 `BannerSlot` duy nhất ở **root**, **cố định đáy**, ngoài vùng cuộn (mẫu Home vẽ banner trong luồng nội dung chỉ để minh hoạ; theo R-41 + Places artboard là cố định đáy). Chi tiết §4.21.
5. **Vùng chạm ≥ 44 dp** (§5). **Tương phản** chữ thường ≥ 4.5:1, chữ lớn (≥ 24 regular hoặc ≥ 18.66 bold) và đồ hoạ mang nghĩa ≥ 3:1. Đã đo (§3.4, token §1).
6. **TalkBack:** mọi nút icon có `accessibilityLabel`; icon trang trí `importantForAccessibility="no"`; nhóm hàng (nhãn + giá trị) đọc thành 1 câu ("Độ ẩm, 55 phần trăm"); trạng thái chọn dùng `accessibilityState={{ selected | checked }}`; vùng cập nhật (banner ngoại tuyến, lỗi) dùng `accessibilityLiveRegion="polite"`.
7. **Giảm chuyển động:** tôn trọng `isReduceMotionEnabled` (token §7).
8. **Đa ngôn ngữ:** nhãn trái được xuống tối đa 2 dòng, giá trị phải không co; nút pill không xuống dòng (`numberOfLines={1}` + `adjustsFontSizeToFit`, `minimumFontScale 0.85`); chữ हिन्दी cần lineHeight ≥ 1.35 × size (**ĐX**). Không cắt cụt tên vị trí quá 1 dòng ở header (ellipsize cuối).
9. **Đơn vị/định dạng:** mọi giá trị render qua bộ convert theo Cài đặt (R-23); giờ/ngày theo **timezone của vị trí** (header, theo giờ, mọc/lặn).
10. **Chuỗi có dấu gạch dài:** taste-skill §9.G cấm `—`/`–` trong UI. Ngoại lệ đã duyệt (OQ-D8): chuỗi banner R-30 **giữ nguyên** "Ngoại tuyến — cập nhật lúc HH:MM". Copy mới do spec này đề xuất không dùng gạch dài. Khoảng giờ dùng gạch nối thường: "1-2 giờ tới".

---

## 1. Bản đồ điều hướng

```mermaid
flowchart TD
  Start([Mở app]) --> FirstRun{Đã onboarding?}
  FirstRun -- chưa --> OB1[Onboarding 1: Ngôn ngữ] --> OB2[Onboarding 2: Vị trí]
  OB2 -- cho phép --> OB3[Onboarding 3: Đơn vị]
  OB2 -- từ chối / tự chọn --> AddPlace[Thêm vị trí: tìm / quốc gia → thành phố] --> OB3
  OB3 --> Home
  FirstRun -- rồi --> HasLoc{Có vị trí?}
  HasLoc -- có --> Home[Home: pager vị trí]
  HasLoc -- không --> AddPlace
  Home -- "☰" --> Drawer[Menu ngăn kéo]
  Home -- "+" --> AddPlace
  Home -- "Thêm (khối giờ)" --> Hourly[Chi tiết theo giờ]
  Home -- "Thêm (khối ngày)" --> Daily[Chi tiết theo ngày]
  Drawer --> Places[Vị trí]
  Drawer --> Paywall[Paywall: Gỡ quảng cáo]
  Drawer --> Settings[Cài đặt]
  Drawer -. "external-activity" .-> Rate[[Play In-App Review]]
  Drawer -. "external-activity" .-> Share[[Share sheet Android]]
  Places -- "+ / ô tìm" --> AddPlace
  Places -- chọn card --> Home
  Settings -- Gỡ quảng cáo --> Paywall
  Settings -- hàng giá trị --> Sheet[Bottom sheet chọn giá trị]
  Home -. "startup step 3 / quay lại ≥10 s" .-> Paywall
```

- Stack: `Onboarding` (stack riêng, không có drawer) · `Main` (Home trong drawer navigator; Places, AddPlace, Settings, Hourly, Daily push trên stack) · `Paywall` = **full-screen modal** (R-24).
- Drawer **chỉ mở bằng nút ☰** (tắt vuốt từ mép trái vì xung đột với pager vuốt ngang giữa các vị trí) — **ĐX**.
- Nút Back Android: đóng sheet → đóng drawer → pop stack → (ở Home) thoát app.
- Diagram archify: **bỏ qua** (skill archify chưa cài, `docs/diagrams/` chưa có). Diagram Mermaid ở trên thay thế.

---

## 2. Danh sách màn & trạng thái

| ID | Màn / trạng thái | Artboard nguồn | R-xx |
|---|---|---|---|
| S1 | Onboarding 1: Ngôn ngữ | Onboarding | R-20, R-23 |
| S1b | Onboarding 2: Vị trí | PDF (pdf_1) · **ĐX** chuyển sang style đã duyệt | R-20, R-22 |
| S1c | Onboarding 3: Đơn vị | PDF (pdf_1) · **ĐX** | R-20, R-23 |
| S2 | Home (dark) | Home | R-21, R-28, R-41 |
| S2-L | Home (light) | HomeLight | R-28 |
| S2a | Home: đang tải lần đầu | **ĐX** | R-21, R-30 |
| S2b | Home: kéo làm mới / tự làm mới | **ĐX** | R-21, R-31 |
| S2c | Home: cảnh báo nguy hiểm (`alerts`) | **ĐX** (vị trí theo R-21) | R-21 |
| S2d | Home: không có AQI (`air: null`) | theo R-21 | R-21 |
| S3 | Menu ngăn kéo | Drawer | R-25 |
| S4 | Vị trí | Places | R-22 |
| S4a | Vị trí: chế độ sửa (xoá / sắp xếp) | **ĐX** | R-22 |
| S4b | Vị trí: quyền GPS tắt / chưa có vị trí lưu | **ĐX** | R-22 |
| S5 | Thêm vị trí: tìm kiếm · quốc gia · thành phố | PDF (pdf_2 "Add a place") · **ĐX** | R-22, R-05 |
| S6 | Cài đặt | Settings | R-23, R-28 |
| S6a | Bottom sheet chọn giá trị · chọn giờ tóm tắt | **ĐX** | R-23, R-44 |
| S7 | Paywall | Paywall | R-24 |
| S8 | Chi tiết theo giờ | HourlyDetail | R-26 |
| S9 | Chi tiết theo ngày | DailyDetail | R-27 |
| S10 | Ngoại tuyến có cache | Offline (nửa trên) | R-30 |
| S10b | Lỗi, không có cache | Offline (nửa dưới) + PDF (pdf_5) | R-30 |
| S11 | Chưa có vị trí | PDF (pdf_5) | R-22 |
| S12 | Gói của bạn (VIP) | **Duyệt** OQ-D6, hình thức ĐX (§4.31) | R-24, R-45, R-06 |

---

## 3. Nền theo thời tiết (R-28)

Giá trị gradient: token §2. Ở đây là **map mã OWM → biến thể**, quy tắc áp dụng và bảng đo tương phản.

### 3.0 Ảnh nền (CR-014, user duyệt 2026-12-04)

- **Nguồn ảnh:** user cung cấp 4 ảnh first-party (`sun.jpg`, `rain.jpg`, `overcast.jpg`, `night.jpg`) tại `apps/mobile/assets/backdrops/` — 1080×2340, JPG quality 84, tổng ~523 KB (đã cắt watermark góc dưới; ảnh gốc lưu ngoài repo). Ảnh do Gemini tạo theo yêu cầu user; user xác nhận quyền sử dụng (first-party). Không dùng ảnh bên thứ ba.
- **Hiển thị:** ảnh phủ **cover toàn màn** (`resizeMode="cover"`, fixed, không cuộn theo nội dung), nằm dưới scrim và nội dung. Ảnh dùng chung light/dark; khác theme bằng scrim + tint. Không parallax, không zoom animation (tránh giật trên máy yếu).
- **Scrim (bắt buộc):** lớp gradient theo theme phủ lên ảnh, khởi điểm:
  - dark: `rgba(7,20,38,0.55)` đỉnh → `rgba(7,20,38,0.70)` đáy;
  - light: `rgba(255,255,255,0.55)` đỉnh → `rgba(255,255,255,0.75)` đáy.
  Giá trị cuối chỉnh theo ảnh thật để đạt §3.4; được phép khác nhau theo biến thể (vd ảnh `sun` sáng → alpha cao hơn).
- **Fallback:** ảnh thiếu/lỗi tải → dùng gradient hiện tại (§3.1-§3.4) làm nền; không crash, không màn trắng.
- **Chuyển biến thể:** crossfade 400 ms (`motion.bg`); reduce motion → đổi tức thì. Ảnh mới fade-in khi `onLoad` (opacity 0 → 1) trên gradient fallback; đặt `fadeDuration={0}` cho `Image` để không cộng dồn 2 hiệu ứng; không flash trắng/đen giữa 2 biến thể.
- **Phạm vi kính (G-13):** chỉ màn thời tiết (Home/S8/S9) và chỉ `Card` nội dung thời tiết + `HomeHeader` + `ScreenHeader`; `AlertCard`, `StatusBanner`, `BannerSlot`, tab bar giữ nền đặc hiện tại. `SectionHeader` không kính (chữ trực tiếp trên scrim).

### 3.1 Bảng map mã OWM → biến thể nền (**Duyệt** OQ-D2, 4 biến thể)

Đầu vào: `weather[0].id` (mã điều kiện) + `weather[0].icon` (hậu tố `d` ngày / `n` đêm) của **current** (Home) hoặc của Home vị trí đó (màn chi tiết dùng **cùng biến thể với Home của vị trí**, không đổi theo tab để tránh nền nháy, **ĐX**).

Biến thể: `sun` · `rain` · `overcast` (âm u / sương mù ban ngày) · `night`. Thứ tự ưu tiên (áp từ trên xuống, dừng ở dòng khớp đầu tiên):

| # | Điều kiện | Biến thể | Lý do |
|---|---|---|---|
| 1 | `id` 200–299 (giông), 300–399 (mưa phùn), 500–599 (mưa), 600–699 (tuyết) | `rain` | Có giáng thuỷ, ưu tiên hơn ngày/đêm (xem ghi chú dưới bảng) |
| 2 | icon kết thúc `n` (mọi mã còn lại ban đêm) | `night` | Trời không giáng thuỷ về đêm |
| 3 | `id` 800, 801, 802 (quang, ít mây, mây rải rác) | `sun` | Nắng / ít mây ban ngày |
| 4 | `id` 700–799 (sương mù, khói, bụi…), 803, 804 (nhiều mây, u ám), ban ngày | `overcast` | Trời xám ban ngày |
| 5 | Mọi trường hợp khác (mã lạ / thiếu) | icon `n` → `night`, còn lại → `sun` | Fallback tổng, không bao giờ trả `undefined` |

Ghi chú: quyết định user ghi "2xx/3xx/5xx/6xx → rain" và "mọi mã ban đêm `n` → night". Spec này đặt giáng thuỷ **trước** đêm (mưa đêm → `rain`). Nếu ý user là mưa đêm cũng → `night` thì chỉ cần đổi thứ tự dòng 1 và 2 (và 2 ca test `211/11n`, `601/13n` → `night`).

Hàm gợi ý: `backdropFor(id: number | undefined, icon: string | undefined): 'sun' | 'rain' | 'overcast' | 'night'` (thuần, không phụ thuộc UI).

Ca test Jest tối thiểu (R-28 AC):

| `id` | `icon` | Kỳ vọng |
|---|---|---|
| 800 | `01d` | `sun` |
| 800 | `01n` | `night` |
| 802 | `03d` | `sun` |
| 804 | `04d` | `overcast` |
| 803 | `04d` | `overcast` |
| 804 | `04n` | `night` |
| 741 | `50d` | `overcast` |
| 701 | `50n` | `night` |
| 211 | `11n` | `rain` |
| 501 | `10d` | `rain` |
| 601 | `13n` | `rain` |
| 999 | `01d` | `sun` |
| `undefined` | `undefined` | `sun` |
| `undefined` | `02n` | `night` |

### 3.2 Áp dụng

- Home: mỗi vị trí trong pager có 1 nền riêng theo biến thể của vị trí đó — ảnh cover full-screen + scrim §3.0 (CR-014). Nội dung cuộn phía trên. Fallback gradient: stop tính từ đỉnh vùng nội dung; vượt stop cuối → `bg.app`.
- Màn chi tiết (S8, S9): dùng cùng biến thể với Home của vị trí, cùng ảnh + scrim; fallback gradient stop nén 0 · 320 · 700, không quầng radial.
- Các màn khác (Drawer, Places, AddPlace, Settings, Paywall, Onboarding, lỗi): nền phẳng `bg.app`.
- Dữ liệu mới làm đổi biến thể → crossfade 400 ms (reduce motion: đổi tức thì).
- Trên ảnh/scrim chỉ dùng role `onWeather.*` cho chữ/icon nằm ngoài card (token §1.3). Card trên nền dùng biến thể `glass` (§4.4), không dùng `bg.surface` đặc.

### 3.3 Lệch so với mẫu để đạt tương phản (**ĐX-a11y, đã duyệt 2026-11-29**, OQ-D1)

Đo trên mẫu nguyên bản (vùng bao chữ thật, layout §6.S2, có và không có khối cảnh báo):

| Phần tử | Mẫu | Đo được | Cần | Sửa đề xuất |
|---|---|---|---|---|
| Header: ngày giờ / cập nhật (12) · dark `sun` | `#C7D5E6`, quầng 0.45 | 3.24 | 4.5 | quầng 0.20 + `onWeather.secondary #DCE6F2` → 4.89 |
| Dòng mưa 60' (15) · dark `sun` | `#EAF2FB`, quầng 0.45 | 3.80 | 4.5 | quầng 0.20 → 5.37 |
| Chevron dòng mưa (đồ hoạ) · dark `sun` | `#9DB0C7` | 1.94 | 3 | `#DCE6F2` → 4.81 |
| Link "Thêm" (14) · light `rain` / `night` (biến thể **ĐX**) | `#0A6E92` | 4.34–4.44 | 4.5 | `onWeather.link #085A78` → 5.79+ |
| Viền ô tìm kiếm (thành phần UI) | `#3A5674` | 2.07–2.43 | 3 | `border.input #56718F` → 3.11–3.65 |

### 3.4 Bảng đo tương phản (sau khi áp §3.3), đo tại điểm bất lợi nhất của gradient dưới chữ

Biến thể `overcast` (OQ-D2): dark `#45505C → #1F2A37 → #071426`, light `#D3D8DE → #E6EAEE → #F4F7FB`, không quầng. Header Home cao thêm 10 dp khi có chấm trang (OQ-D5); quét toàn vùng ở cuối mục vẫn bao trường hợp này.

"Điểm bất lợi nhất" = điểm **sáng nhất** dưới chữ sáng (dark) / điểm **tối nhất** dưới chữ tối (light), quét lưới 2 dp trong hộp bao chữ, gồm cả trường hợp khối cảnh báo đẩy nội dung xuống 96 dp. Ô ghi: tỉ lệ (màu nền tại điểm đó). Hộp bao theo layout S2 (header y 12–60; dòng mưa y 80–100; nhiệt độ hero y 140–220, x 190–295; cao/thấp y 230–248; mô tả y 258–286; tiêu đề khối + "Thêm" y 328–352).

**Home**

| Phần tử | Cần | Dark sun | Dark rain | Dark night | Light sun | Light rain | Light night | Dark overcast | Light overcast |
|---|---|---|---|---|---|---|---|---|---|
| Tên vị trí 20/500 | 4.5 | 5.88 (#355F8B) | 8.07 (#394962) | 12.92 (#1D2456) | 12.23 (#C9DAE6) | 11.69 (#CAD4E0) | 11.22 (#CACDEB) | 7.39 (#444F5B) | 12.33 (#D4D9DE) |
| Ngày giờ / cập nhật 12 | 4.5 | 4.89 (#446484) | 7.45 (#374760) | 10.30 (#262D5D) | 7.04 (#D1D7D3) | 6.92 (#CBD5E0) | 6.65 (#CBCEEC) | 6.83 (#424D59) | 7.31 (#D5DADF) |
| Icon ☰ / + / ghim (đồ hoạ) | 3 | 5.47 (#446484) | 8.07 (#394962) | 11.35 (#272E5E) | 11.97 (#CED7D9) | 11.68 (#CAD4DF) | 11.22 (#CACDEB) | 7.39 (#444F5B) | 12.22 (#D3D8DE) |
| Dòng mưa 60' 15 | 4.5 | 5.37 (#4B657E) | 8.73 (#34445D) | 7.89 (#404771) | 11.93 (#D9D5C7) | 12.05 (#CED7E2) | 11.66 (#CED1ED) | 8.11 (#3E4956) | 12.58 (#D6DBE1) |
| Chevron dòng mưa (đồ hoạ) | 3 | 4.81 (#4B657E) | 7.81 (#34445D) | 7.06 (#404771) | 7.00 (#D9D5C7) | 7.08 (#CED7E2) | 7.30 (#D5D8F0) | 7.26 (#3E4956) | 7.39 (#D6DBE1) |
| Nhiệt độ hero 80/300 (chữ lớn) | 3 | 5.53 (#4B637A) | 9.30 (#304058) | 8.13 (#3E456F) | 12.01 (#DDD5C4) | 12.40 (#D1DAE4) | 12.32 (#D4D7EF) | 8.77 (#394451) | 12.85 (#D9DDE3) |
| Cao / thấp / cảm giác 15 | 4.5 | 6.05 (#3A5671) | 9.12 (#2A3A52) | 9.18 (#2F365F) | 7.51 (#DBDDD7) | 7.58 (#D6DEE8) | 7.37 (#D6D9F0) | 8.75 (#323D4A) | 7.83 (#DDE1E6) |
| Mô tả 24/500 (chữ lớn) | 3 | 7.62 (#2F4E6F) | 10.51 (#28384F) | 12.84 (#1F264F) | 13.22 (#D9E1E4) | 13.06 (#D8DFE9) | 12.79 (#D8DBF1) | 10.09 (#303B47) | 13.47 (#DEE2E7) |
| Tiêu đề khối 20/700 (chữ lớn) | 3 | 9.52 (#1B3F67) | 11.31 (#23334A) | 14.85 (#121A42) | 14.26 (#D9EAF9) | 13.54 (#DCE3EB) | 13.25 (#DCDFF2) | 11.03 (#2A3542) | 13.84 (#E1E5E9) |
| Link "Thêm" 14 | 4.5 | 6.37 (#214267) | 7.91 (#23334A) | 10.40 (#121A41) | 6.13 (#DAE8F3) | 5.91 (#DCE3EB) | 5.79 (#DCDFF2) | 7.72 (#2A3541) | 6.04 (#E1E5E9) |

**Màn chi tiết** (stop 0/320/700, không quầng)

| Phần tử | Cần | Dark sun | Dark rain | Dark night | Light sun | Light rain | Light night | Dark overcast | Light overcast |
|---|---|---|---|---|---|---|---|---|---|
| Tiêu đề màn 22/700 (chữ lớn) | 3 | 6.30 | 8.09 | 13.05 | 12.57 | 11.69 | 11.22 | 7.51 | 12.34 |
| Tab đang chọn 13/500 | 4.5 | 7.81 | 9.87 | 15.21 | 12.96 | 12.05 | 11.66 | 9.31 | 12.70 |
| Tab khác 13 + ngày 12 | 4.5 | 5.24 | 6.62 | 10.21 | 7.61 | 7.08 | 6.84 | 6.24 | 7.45 |

Mọi ô đạt. Quét toàn vùng 0-320 dp (không chỉ các hộp chữ) với quầng 0.20 cho min 5.29 (`#EAF2FB`) và 4.73 (`#DCE6F2`), nên mọi độ dịch nội dung (khối cảnh báo cao hơn, card ngoại tuyến) vẫn đạt. Builder không được đổi màu chữ trên gradient ngoài role `onWeather.*`; nếu đổi geometry gradient phải đo lại (script đo: mô tả ở §9).

**CR-014 — ảnh nền:** bảng trên giữ làm **fallback gradient**. Với ảnh nền, phải đo lại trên **4 ảnh thật × 2 theme** sau scrim §3.0; nếu điểm xấu nhất không đạt, tăng alpha scrim của biến thể đó và ghi giá trị đã dùng vào mục này. Chữ trong card kính đo trên nền tint (§4.4), **không** đo trực tiếp trên ảnh. Tab bar (tab đang chọn + tab khác + nhãn ngày) đo trên scrim tại vùng tab; cả 2 vùng (card, tab) phải đạt ngưỡng 4.5/3 ở **mọi** biến thể × theme. Ảnh `sun` là ca rủi ro nhất (nền sáng) — nếu không đạt, tăng alpha scrim riêng cho `sun` trước khi đổi màu chữ.

**CR-014 — giá trị scrim cuối (đo 2026-12-04, `scripts/measure-backdrop-contrast.ps1`):**

| Biến thể | Dark top → bottom | Light top → bottom |
|---|---|---|
| `sun` | 0.72 → 0.80 | 0.62 → 0.84 |
| `rain` | 0.62 → 0.80 | 0.62 → 0.86 |
| `overcast` | 0.68 → 0.80 | 0.62 → 0.86 |
| `night` | 0.72 → 0.80 | 0.70 → 0.88 |

Màu scrim giữ nguyên dark `#071426`, light `#FFFFFF`; glass tint giữ nguyên `rgba(7,20,38,0.55)` / `rgba(255,255,255,0.55)` (§4.4b) — đo trên tint đã đạt nên không đổi. Vùng đo: header 5–11%, hero 20–40%, section title 50–60%, card kính 30–82%, tab strip 9–15% (S8/S9, ngay dưới header — không phải đáy màn). Min đo được: header 4.74 (dark) / 3.85 (light, role link/icon ngưỡng 3), hero 5.62, section 4.74, card 4.53, tab 4.74; mọi role đạt ngưỡng 4.5/3 ở cả 4 ảnh × 2 theme. Light theme cần alpha đáy cao hơn vì đáy ảnh rất tối trong khi chữ light theme lại tối.

---

## 4. Component tái dùng

Mỗi component: props chính · token · trạng thái · a11y. Tên gợi ý cho `apps/mobile/src/ui/`.

### 4.1 `ScreenHeader`
- Dùng: Places, AddPlace, Settings, Hourly, Daily. Hàng: `IconButton` back (48) · tiêu đề `screenTitle` · tối đa 2 `IconButton` phải. Padding 12/8 (dọc/ngang), gap 4.
- Trên gradient (S8, S9) dùng `onWeather.*`; còn lại `text.primary`.
- **CR-014 (S8, S9):** header dùng thanh kính (`GlassSurface`, §4.4b): blur + tint theo theme + viền dưới 1 `glass.border`; chữ/icon `onWeather.*`. Các màn khác giữ nền phẳng.
- a11y: tiêu đề `accessibilityRole="header"`; back label "Quay lại".

### 4.2 `HomeHeader`
- ☰ (48, label "Mở menu") · khối giữa: ghim `icon.inline` màu `accent.sky`/`onWeather.link` + tên vị trí `locationTitle` (1 dòng, ellipsize) · dòng 2 `caption` `onWeather.secondary`: "{thứ}, {ngày} · {giờ} · Cập nhật lúc {HH:MM}" · "+" (48, `icon.action`, label "Thêm vị trí").
- **CR-014:** bọc trong `GlassSurface` radius 24, margin ngang 12, padding 4/8; nền kính theo theme + viền `glass.border`. Chấm trang và các nút giữ nguyên. Header vẫn nằm trên scrim nên chữ đạt §3.4.
- **Chấm trang (Duyệt OQ-D5):** khi có **≥ 2 vị trí**, thêm hàng chấm dưới dòng ngày giờ (canh trái theo tên vị trí, margin trên 4, gap 6): chấm đang xem 8 dp `onWeather.primary`, chấm khác 6 dp `onWeather.secondary` opacity 0.5. Không tương tác (vuốt pager để đổi). TalkBack: hàng chấm ẩn; header đọc "{tên vị trí}, vị trí {i} trên {n}". 1 vị trí → không render hàng chấm.
- Ghim chỉ hiện khi vị trí đang xem là GPS (**ĐX**: mẫu luôn hiện ghim; dùng ghim để phân biệt GPS với vị trí lưu).

### 4.3 `SectionHeader`
- Hàng: tiêu đề `sectionTitle` (h2) + link tuỳ chọn ("Thêm", `bodyS`, `accent.sky`/`onWeather.link`). Gap tới card 12.
- Chỉ khối theo giờ và theo ngày có link (R-21). Link vùng chạm cao 44, `hitSlop` ngang 12.
- Biến thể `overline` (Settings, Paywall): `overline` màu `accent.sky`, không link.
- **CR-014:** trên màn thời tiết giữ chữ trực tiếp trên nền (không kính); nếu đo tương phản không đạt thì thêm scrim cục bộ, không đổi sang card.

### 4.4 `Card`
- `bg.surface`, `radius.card` 20, `elevation.card`. Padding: `list` = 4/16 (dọc/ngang) chứa các hàng có divider; `content` = 20.
- Biến thể `overlay` (`bg.surfaceOverlay`) cho card trên gradient (thẻ ngày đang chọn).
- Không lồng card trong card.
- **Biến thể `glass` (CR-014, mặc định trên màn thời tiết Home/S8/S9):** nền = `BlurView` (`expo-blur`, intensity ~30-40) + tint `glass.background` + viền 1 `glass.border`; giữ `radius.card`; giảm `elevation` (kính không đổ bóng mạnh). Fallback khi blur không hỗ trợ/giảm hiệu năng: nền đặc `glass.fallback` (alpha cao hơn) + viền, không BlurView.

### 4.4b Token kính (CR-014, đề xuất — chốt sau khi đo ảnh thật)

| Token | Dark | Light |
|---|---|---|
| `glass.background` | `rgba(7,20,38,0.55)` | `rgba(255,255,255,0.55)` |
| `glass.fallback` | `rgba(7,20,38,0.84)` | `rgba(255,255,255,0.86)` |
| `glass.border` | `rgba(255,255,255,0.14)` | `rgba(7,20,38,0.10)` |
| `glass.blurIntensity` | 30 | 40 |

`GlassSurface` là component dùng chung cho `Card` (variant glass) + `HomeHeader` + `ScreenHeader`; nhận `radius`, `padding`, `testID`. Fallback chọn bằng `Platform`/khả năng blur, không crash trên máy không hỗ trợ.

**A11y + fallback (CR-014):** lớp blur/tint/viền là **trang trí** — đặt `pointerEvents="none"`, `accessible={false}`, không thêm node TalkBack; children (chữ/nút) nằm trên và giữ nguyên role/label/hit target ≥ 44. Nút bên trong kính phải bấm được (test press). Fallback kích hoạt khi `expo-blur` không khả dụng/không hỗ trợ hoặc prop `blur={false}`; Jest mock `expo-blur` để test cả 2 nhánh. Blur thật chỉ xác nhận trên Android 13 (SM-A515F) sau khi build lại dev client; nếu chưa build được → ghi residual, không chặn nếu fallback + test PASS.

### 4.5 `HourlyStrip` (Forecast row, theo giờ)
- Card padding 16/8. 6 cột bằng nhau (Home hiện 6 giờ đầu, mẫu không có cuộn ngang). Mỗi cột: nhãn giờ `label` (`text.secondaryStrong`; cột đầu "Bây giờ" màu `accent.sky`) · glyph `weather.hourly` 28 · nhiệt độ `bodyL`/500.
- Dưới: đường nhiệt độ (polyline `accent.violet` 2 dp + chấm `text.primary` r 3.5, cao 22) · hàng xác suất mưa (`caption`, `accent.sky`, giọt nước 10×12).
- Light: mẫu HomeLight bỏ đường nhiệt độ và đặt xác suất mưa trong cột; spec giữ **một** cấu trúc cho cả 2 theme (có đường nhiệt độ) để không phân nhánh component (**ĐX**).
- a11y: mỗi cột 1 phần tử đọc "10:00, 24 độ, nắng, khả năng mưa 0 phần trăm"; đường nhiệt độ ẩn.
- **12h (CR-002, user chốt 2026-12-01):** nhãn giờ **2 dòng** — dòng trên số giờ (`label`, i18n: vi "4", ja "4時", zh "4时"; mốc lẻ phút "3:30"), dòng dưới buổi (`caption`, cùng màu nhãn; vi "CH", ja "午後"). Nhãn "Bây giờ" luôn **1 dòng**, tự co **1 bước** theo bề rộng đo được của chính nhãn (sàn 9 sp; không dùng `adjustsFontSizeToFit`, Android không co tin cậy); mọi nhãn "Bây giờ" đều đi qua cùng bước co này, kể cả khi có khoảng trắng. Cột "Bây giờ" có thêm 1 dòng buổi trống (cùng kiểu `caption`) để khối nhãn cao bằng các cột giờ và glyph, nhiệt độ thẳng hàng. Nhãn giờ thường (không phải "Bây giờ") không bao giờ co chữ. 24h giữ 1 dòng như cũ, không có dòng buổi.

### 4.6 `DailyRow`
- Hàng min 58, gap 12, divider `border.divider` (trừ hàng cuối). Cột ngày rộng 52: tên thứ `label` (hàng đầu "Hôm nay" màu `accent.sky`) + ngày `caption` `text.secondary` · glyph 30 · khối giữa (flex): mô tả `body` + "{pop}% · {lượng mưa}" `caption` `accent.sky` có giọt nước · cao/thấp `bodyL`/500 "27° / 19°".
- Home hiện đủ 8 ngày (R-21).
- **Bố cục 2 tầng (CR-004, user chốt 2026-12-01 — thay bố cục 4 cột ở trên cho Home):** tầng trên: cột ngày (bề rộng chung = nhãn dài nhất trong danh sách, nhãn không cắt) · glyph 30 · (flex) · cao/thấp `bodyL`/500; tầng dưới: thụt thẳng mép glyph, mô tả `body` (tối đa 2 dòng) rồi chip mưa "{pop}% · {lượng mưa}" `caption` `accent.sky` có giọt nước (chip nguyên khối, cách mô tả bằng gap; không vừa thì xuống dòng riêng — tầng dưới tối đa 3 dòng), trải tới mép phải, ngắt theo từ (không ngắt giữa từ ở 360 dp với vi/ru). Ngày ("01/12") nằm dưới tên thứ ở cột ngày như cũ. a11y hàng không đổi.

### 4.7 `DetailRow`
- Hàng min 52, gap 12, divider. Icon slot 22 (`text.secondary`) · nhãn `body` `text.secondaryStrong` (flex) · giá trị `bodyL`/500.
- Mẫu dùng chữ viết tắt ("%", "UV", "km", "°", "M") làm icon: thay bằng icon `lucide-react-native` (Duyệt OQ-D9; vd `Droplets` độ ẩm, `Sun` UV, `Eye` tầm nhìn, `Thermometer` điểm sương, `Cloud` mây che phủ).
- Biến thể không icon cho DailyDetail (min 50).

### 4.8 `SettingRow`
- Hàng min 60 (64 cho nhóm Cơ bản), gap 12, divider. Trái: nhãn `bodyL` + phụ đề `caption` `text.secondary`. Phải (1 trong): giá trị `body` `accent.sky` (mở sheet) · `PillButton` nhỏ · `StatusPill` · `SegmentedControl`.
- **Cả hàng** nhận chạm (vùng ≥ 60). Hàng mở sheet: `accessibilityRole="button"`, hint "Đang chọn {giá trị}. Nhấn đúp để đổi".
- Biến thể `nested` (con của Thông báo): padding trái 12, đường kẻ trái 2 dp `border.divider`, hàng min 52, nhãn `body`.

### 4.9 `SegmentedControl`
- Track `bg.raised`, radius pill, padding 3. Ô chọn: dark Giao diện = nền `accent.sky` + chữ `text.onAccent`; Thông báo MỞ = nền `status.success` + `text.onSuccess`; ô không chọn: nền trong suốt, chữ `text.secondary`/`text.secondaryStrong`. Chữ `label` 13/500.
- Cao 32 (Thông báo) / 36 (Giao diện) nhìn thấy → **vùng chạm 44**: mỗi ô tự cao 44 dp, track vẽ phía sau, margin âm giữ kích thước layout 32/36 (RN `hitSlop` không vượt bounds parent trên Android — decision #18). Ô rộng theo nhãn + chia phần dư (full-width không bắt buộc bằng nhau).
- a11y: `radiogroup` + mỗi ô `radio` với `checked`.

### 4.10 `StatusPill` (BẬT / TẮT, dùng như toggle)
- Mẫu vẽ pill tĩnh "BẬT" (cao 28, `status.successContainer` + chữ `status.successOnContainer` 12/500). Spec: là **toggle thật**: BẬT như mẫu; TẮT = nền `bg.raised` + chữ `text.secondary` "TẮT" (**ĐX**).
- Chạm cả hàng để đổi. `accessibilityRole="switch"`, `accessibilityState={{ checked }}`, label = nhãn hàng.
- Thông báo chung TẮT → các pill con disabled (opacity 0.38, không chạm).

### 4.11 `PillButton`
- `primary`: cao 56 (CTA) / 48 (nút trong card), radius pill, nền `action.primary`, chữ `text.onPrimary` 17/500 (56) hoặc 16/500 (48), padding ngang 28–32. Nhấn: `action.primaryPressed`. Loading: spinner `text.onPrimary` thay chữ, giữ nguyên rộng. Disabled: opacity 0.38.
- `tonal` nhỏ: cao 32, nền `bg.raised`, chữ `accent.sky` 12/500 letterSpacing 0.48 in hoa (XEM, KHÔI PHỤC, MỞ, giờ "07:00"). Vùng chạm 44 qua `hitSlop`.
- Prop `noInterstitial` cho nút thuộc danh sách R-43 (mua, khôi phục, Gỡ quảng cáo, xin quyền vị trí, ad privacy, bật thông báo, Đánh giá, Chia sẻ).

### 4.12 `IconButton`
- 48 × 48, radius 24, nền trong suốt, icon 24/26. Nhấn: nền `bg.raised` opacity 0.6 (**ĐX**). Luôn có `accessibilityLabel`.

### 4.13 `Fab`
- 64, radius 32, `action.primary`, icon "+" trắng 28. Cách phải 20, cách **mép trên banner** 32. Label "Thêm vị trí".

### 4.14 `SearchField`
- Cao 48, radius 12, viền 1 `border.input`, padding ngang 16, icon kính lúp 18 `text.secondary`, chữ 15 `text.primary`, placeholder `text.secondary` ("Tìm thành phố"). Focus: viền 2 `focus.ring`. Có nút xoá (×, 44) khi có chữ.
- Mở bàn phím → banner collapse (R-41).

### 4.15 `LocationCard`
- Card padding 16, gap 14, radius 20. Trái: tên `titleS`/500 (+ tag "GPS" `micro` `accent.sky` trên `bg.raised` cho vị trí hiện tại) + phụ đề `caption`/13 `text.secondary` "{Quốc gia} · {thứ giờ địa phương}". Phải: nhiệt độ `tempList` + cao/thấp `caption`.
- Card GPS: viền 1 `border.current`. Card đang được chọn trên Home: **ĐX** không đánh dấu thêm (mẫu không vẽ).
- Chạm → đặt làm vị trí đang xem, về Home trang tương ứng.

### 4.16 `StatTile` (chi tiết theo giờ)
- `bg.surface`, radius 16, padding 12/14, gap 4: nhãn `caption` `text.secondary` + giá trị `titleS`/500. Lưới 2 cột, gap 10. Ô thiếu dữ liệu → **không render** (lưới tự dồn).

### 4.17 `AqiGauge`
- Card content padding 20, gap 20. Trái: vòng cung 112 (track `bg.raised` stroke 10, cung giá trị theo màu mức AQI, 270°) + số `displayS` + "/ 5" `micro` `text.secondary`. Phải: badge mức (nền `aqi[n].container`, chữ `aqi[n].fg` 13/500, radius pill) · lưới 4 chất (giá trị 15/500, vạch 4 dp màu theo mức của chất, nhãn `micro` `text.secondary`: PM2.5, PM10, O₃, NO₂) · chú thích "µg/m³ · thang OWM 1-5".
- `air: null` → ẩn **cả khối** (tiêu đề + card).
- a11y: "Chất lượng không khí 3 trên 5, trung bình. PM2.5 30 microgam trên mét khối…".

### 4.18 `SunMoonCard`
- Card 1: cung đứt `accent.violet` + phần đã đi `glyph.sun` + chấm mặt trời 9 theo tỉ lệ thời gian giữa mọc/lặn; đường chân trời `border.decor`. Dưới: "Bình minh" / "Hoàng hôn" (`label` `text.secondary` + giờ `screenTitle`).
- Ngoài khoảng mọc-lặn: ẩn chấm mặt trời, giữ cung (**ĐX**). Thiếu sunrise/sunset (vùng cực) → thay cung bằng dòng "Không có mặt trời mọc/lặn hôm nay" (**ĐX**).
- Card 2: Trăng mọc · glyph pha trăng 56 + tên pha (8 tên theo `moon_phase`, i18n) · Trăng lặn.
- Thiếu `moonrise`/`moonset` (trong ngày trăng không mọc/không lặn): **giữ ô**, thay giờ bằng chữ "Không mọc hôm nay" / "Không lặn hôm nay" (`bodyS` `text.secondary`, i18n 9 ngôn ngữ), bố cục 3 phần không đổi (CR-001, 2026-12-01).

### 4.19 `WindCompass`
- Card content: la bàn 120 (đĩa `bg.raised`, vòng chấm `border.decor`, chữ hướng 11 `text.secondary`, hướng Bắc `accent.sky`; chữ hướng i18n: vi = B/N/T/Đ) + kim `accent.violet` xoay theo `wind_deg`. Phải: tốc độ `headline` + đơn vị `bodyS` `text.secondary` · "Hướng {deg}° · {tên hướng}" `label` `text.secondaryStrong` · divider · Gió giật / Áp suất (`bodyS`, nhãn `text.secondary`).
- Beaufort: giá trị "Cấp {n}" thay số + đơn vị. Thiếu gió giật → ẩn dòng.

### 4.20 `StatusBanner` (ngoại tuyến)
- Radius 12, padding 12/14, gap 10, nền `status.warningContainer`, chấm 8 `status.warning` (chấm mang nghĩa trạng thái), chữ 13 `status.warning`. `accessibilityRole="alert"` lần đầu xuất hiện, sau đó `liveRegion polite`.

### 4.21 `BannerSlot` (R-41)
- Root, cố định đáy, ngoài ScrollView. Nền `bg.banner`, viền trên 1 `border.divider`. Chiều cao = **0** cho tới `onAdLoaded` đầu tiên; sau đó = cao ad (50 cho banner chuẩn) + inset đáy. Nội dung cuộn phía trên nhận `paddingBottom` = chiều cao slot hiện tại (không nhảy layout: chỉ tăng 1 lần khi ad đầu tiên load).
- Collapse (cao 0, `autoRefresh=false`, **không unmount**) khi: paywall mở, consent, bàn phím mở, dưới full-screen ad. Unmount chỉ khi VIP / ads off.
- Không native ad, không ad xen nội dung, không quảng cáo chéo.

### 4.22 `AlertCard` (cảnh báo nguy hiểm, **ĐX** hình thức)
- Ngay dưới header, trên dòng mưa 60' (R-21), chỉ khi `alerts` có phần tử. Nền `status.dangerContainer`, radius 20, padding 16, gap 8. Icon cảnh báo 22 `status.danger` + tên sự kiện (`event`) `bodyL`/500 `text.primary` · "{sender} · {bắt đầu} đến {kết thúc}" `caption` `text.secondaryStrong` (9.99:1).
- Nhiều cảnh báo: hiện cái đầu + "+{n} cảnh báo khác". Chạm card → mở rộng tại chỗ hiện `description` (văn bản nguồn, có thể không cùng ngôn ngữ app). Không tạo màn mới.
- a11y: `accessibilityRole="alert"` khi xuất hiện.

### 4.23 `OptionSheet` (**ĐX**)
- Bottom sheet modal: scrim `bg.scrim`, panel `bg.surface`, radius trên 24, padding 8/20, tiêu đề `titleS`/700, danh sách `RadioRow` (min 48, radio 20 viền 2: chọn = `accent.sky` đặc, không chọn = `border.decor`). Chọn → lưu ngay + đóng (200 ms).
- **Sheet đang mở = điều kiện "sheet mở" trong never-when của paywall (R-44)**: store UI phải phát cờ `sheetOpen`.
- Dùng cho: Tự động làm mới, Ngôn ngữ, 7 hàng đơn vị/định dạng.

### 4.24 `Tabs` (chi tiết giờ/ngày)
- Tablist cuộn ngang, padding ngang 8–12, gạch dưới 1 `onWeather.divider`. Tab: giờ min 58 × 52, chữ 14/500; ngày min 72 × 56, 2 dòng (thứ 13/500 + ngày 12/400). Chọn: chữ `onWeather.tabSelected` (Hourly dark dùng `accent.sky` như mẫu) + gạch 2 `accent.sky`. Tự cuộn để tab chọn nằm trong khung.
- a11y: `tablist` / `tab` + `selected`.

### 4.25 `ProgressSteps` (onboarding)
- 3 vạch 28 × 4, radius 2, gap 6: bước hiện tại và đã qua `accent.sky`, còn lại `bg.raised`. Label "Bước {n} trên 3".

### 4.26 `PlanCard` (paywall)
- `button`, nền `bg.surface`, radius 20, padding 16. Chọn: viền 2 `border.selected`; không chọn: viền 1 `border.divider`. Nội dung: tên gói `titleS`/700 · giá `bodyS` `text.secondaryStrong` · ghi chú `caption` `text.secondary`. Badge "TIẾT KIỆM NHẤT" (`micro`, `status.successContainer`) chỉ ở gói năm. Gói không chọn có chữ "Chọn" `accent.sky` bên phải.
- a11y: `radio` + `checked`; giá đọc đầy đủ.

### 4.27 `EmptyState` / `ErrorState`
- Icon tròn 112 nền `bg.raised` + icon 32 (`accent.sky` hoặc `accent.violet`), tiêu đề `headline`, mô tả `bodyS` `text.secondary`, card hành động. Dùng cho S10b, S11.

### 4.28 `Skeleton`
- Khối `bg.skeleton`, radius theo component thật, kích thước bằng component thật (không nhảy layout khi dữ liệu về). Pulse token §7. `accessibilityLabel="Đang tải thời tiết"`, `accessibilityState={{ busy: true }}` trên container.

### 4.29 `DrawerItem`
- Min 56, padding ngang 12, gap 18, radius 16, icon 22 + chữ `bodyL`. Nhấn: nền `bg.raised`. Màu icon: Vị trí / Cài đặt / Chia sẻ `accent.sky`; Gỡ quảng cáo / Gói của bạn `accent.violet`; Đánh giá `glyph.sun` (sao đặc).

---

### 4.30 `MinutelyChart` (Duyệt OQ-D3)
- Card `bg.surface` (trên gradient), radius 20, padding 16, vùng biểu đồ cao 96. 60 cột (1 phút/cột, gap 1) cao theo `minutely[].precipitation` (thang 0 đến max(2 mm/h, giá trị lớn nhất)), màu `glyph.rain`, track `bg.raised`. Trục dưới `caption` `text.secondary`: "Bây giờ" · +15 · +30 · +45 · +60 phút. Không mưa cả 60 phút → không vẽ cột, chỉ chữ "Không có mưa trong 60 phút tới".
- Mở/đóng: chiều cao animate `motion.duration.base` (reduce motion: tức thì). Trạng thái mở không giữ khi đổi vị trí.
- a11y: dòng mưa `accessibilityRole="button"` + `accessibilityState={{ expanded }}`; biểu đồ có `accessibilityLabel` tóm tắt ("Mưa nhẹ từ 10:20 đến 10:45, mạnh nhất 1,2 mm/giờ").

### 4.31 "Gói của bạn" (Duyệt OQ-D6)
- Khi VIP: mục "Gỡ quảng cáo" ở drawer và Cài đặt đổi thành **"Gói của bạn"** (drawer giữ icon `accent.violet`; Cài đặt: phụ đề = tên gói, nút XEM).
- Chạm → màn **Gói của bạn** (push trên stack, nền `bg.app`, `ScreenHeader` "Gói của bạn"). Card content: tên gói `titleS`/700 theo `vip.productId` ("Theo năm" / "Theo tuần" / "Theo tháng") · trạng thái `bodyS` `text.secondary`: "Gia hạn ngày {ngày}" khi `vip.willRenew = true`, "Hết hạn ngày {ngày}" khi `false` (ngày từ `vip.expiresAt` của `GET /v1/me`, định dạng theo Cài đặt) · `PillButton` 48 "Quản lý gói trên Google Play" mở trang quản lý subscription của Play (external-activity, `noInterstitial`).
- Đang tải `/v1/me` → skeleton dòng trạng thái; lỗi → chỉ hiện tên gói + nút quản lý. Không bao giờ mở paywall từ mục này.

## 5. Vùng chạm nhỏ hơn 44 trong mẫu và cách xử lý

| Phần tử | Nhìn thấy | Xử lý |
|---|---|---|
| `SegmentedControl` Thông báo (TẮT/MỞ) | 32 cao | Ô cao 44, track phía sau (decision #18) |
| `SegmentedControl` Giao diện | 36 cao | Ô cao 44, track phía sau (decision #18) |
| `StatusPill` BẬT/TẮT | 28 cao | Cả hàng (52) nhận chạm |
| `PillButton` tonal (07:00, XEM, KHÔI PHỤC, MỞ) | 32 cao | Cả hàng (60) nhận chạm, hoặc `hitSlop` 6 |
| Link "Thêm", "Khôi phục giao dịch" | chữ 14 | Container min 44 + `hitSlop` ngang 12 |
| Radio onboarding | 20 | Cả hàng 48 nhận chạm |
| Nút đóng paywall | 44 | Đạt |
| Tag "GPS" | 18 | Không tương tác |

---

## 6. Spec từng màn

### S1. Onboarding 1: Ngôn ngữ (R-20, R-23) — `Onboarding.dc.html`

**Layout** (nền `bg.app`, padding 56/20/0/20, gap 18):
1. `ProgressSteps` bước 1.
2. Khối tiêu đề (gap 6): tên app `overline` `accent.sky` (= `[TÊN APP]`, chờ OQ#1; chưa có tên thì ẩn dòng) · "Chọn ngôn ngữ" `headline` · "Bạn có thể đổi bất cứ lúc nào trong Cài đặt." `bodyS` `text.secondary`.
3. Card `list` `radiogroup` (cuộn được nếu không đủ chỗ): **mục đầu "Tự động ({tên ngôn ngữ đang áp dụng})"** chọn sẵn, giá trị lưu `auto` (theo spec 1.1.1; mẫu canvas chưa vẽ mục này) · 9 ngôn ngữ, tên viết bằng chính nó: English · Tiếng Việt · Bahasa Indonesia · हिन्दी · 中文 · Русский · 日本語 · Português · Español. Hàng min 48, chữ 16 (chọn: 500), radio 20 phải, divider.
4. CTA "Tiếp tục" (`PillButton` 56, full width) cố định phía trên `BannerSlot`, cách 24.

**Hành vi:** chọn → áp dụng ngôn ngữ ngay cho chính màn onboarding (chuỗi đổi tại chỗ). "Tự động" hiển thị tên ngôn ngữ resolver đang chọn (vd máy `pt-BR` → "Tự động (Português)"; máy ngoài 9 ngôn ngữ → "Tự động (English)"). Có banner; **không** interstitial/paywall.
**a11y:** radio đọc "Tự động, Tiếng Việt, đã chọn, 1 trên 10".

### S1b. Onboarding 2: Vị trí (R-20, R-22) — PDF pdf_1, **ĐX** theo style đã duyệt

**Layout:** `ProgressSteps` bước 2 · icon tròn 112 `bg.raised` + định vị 32 `accent.sky` (canh giữa) · "Dự báo bắt đầu từ nơi bạn đang ở." `headline` · "Cho phép truy cập vị trí để xem thời tiết chính xác và nhận cảnh báo kịp thời." `bodyS` `text.secondary` · Card content: "Dùng vị trí hiện tại" `titleS`/700 + "Vị trí chính xác chỉ được dùng khi app đang mở. App không xin quyền vị trí nền." `caption` + CTA "Cho phép truy cập vị trí" (`noInterstitial`) + link "Tôi sẽ tự chọn thành phố" (`bodyS` `accent.sky`, vùng 44) · tag "CHỈ KHI ĐANG MỞ APP" (`micro`, `bg.raised`, `accent.sky`).
**Hành vi:** cho phép → lấy GPS (foreground) → S1c. Từ chối / "tự chọn" → S5 (AddPlace, chế độ onboarding: chọn xong quay về S1c). Đang lấy GPS: CTA loading.

### S1c. Onboarding 3: Đơn vị (R-20) — PDF pdf_1, **ĐX**

**Layout:** `ProgressSteps` bước 3 · "Bạn đọc thời tiết theo cách nào?" `headline` · "Chọn đơn vị bạn quen dùng." `bodyS` · Card: "Nhiệt độ" `titleS`/700 + `SegmentedControl` °C / °F (chọn sẵn theo **vùng** máy: vùng `US` → °F, còn lại °C; Duyệt) · Card xem trước (nếu đã có vị trí): tên vị trí `caption`, nhiệt độ `display`, mô tả, "Cảm giác thực 30° · Độ ẩm 68%" (đổi đơn vị cập nhật ngay; chưa tải xong → skeleton) · CTA "Bắt đầu" → Home (đánh dấu onboarding xong).
**Ghi chú:** các đơn vị khác lấy mặc định R-23, đổi trong Cài đặt.

### S2. Home (R-21, R-28, R-41) — `Home.dc.html`, light `HomeLight.dc.html`

**Khung:** pager ngang (mỗi vị trí 1 trang, thứ tự = GPS trước rồi danh sách lưu) · mỗi trang là ScrollView có `RefreshControl` (màu `accent.sky`, nền `bg.surface`) · nền gradient §3 · `BannerSlot` ở root.

**Thứ tự khối (R-21, test render kiểm thứ tự):**

| # | Khối | Spec | Gap trên |
|---|---|---|---|
| 1 | `HomeHeader` | §4.2. Padding 12/8/8/8 | — |
| 2 | `AlertCard` (chỉ khi có `alerts`) | §4.22 | 0 (padding nội dung bắt đầu) |
| 3 | Dòng dự báo mưa 60' | Hàng canh giữa min 44, icon ô dù 18 `glyph.rain`, chữ `body` `onWeather.primary`, chevron 16 `onWeather.secondary`. Chuỗi theo `minutely`: "Không có mưa trong 60 phút tới" / "Mưa bắt đầu khoảng {HH:MM}" / "Đang mưa, tạnh khoảng {HH:MM}" / "Mưa tiếp tục trong 60 phút tới" (**ĐX** copy). Không có `minutely` → ẩn dòng. **Chạm (Duyệt OQ-D3):** mở rộng tại chỗ `MinutelyChart` ngay dưới dòng (§4.30), chevron xoay 90° xuống; chạm lại thu gọn. Không phải link "Thêm", không mở màn mới | 20 |
| 4 | Hero hiện tại | Canh giữa, padding 8/0/12. Hàng: glyph `weather.hero` 72 + nhiệt độ `displayXL` (gap 18) · hàng `body` `onWeather.secondary` gap 14: "↑ {max hôm nay}" "↓ {min hôm nay}" "Cảm giác thực {feels_like}" · mô tả `conditionHero` (OWM `description`, viết hoa chữ đầu). Mũi tên ↑↓ là ký tự; đọc TalkBack: "Cao nhất 27 độ, thấp nhất 19 độ" | 20 |
| 5 | Theo giờ | `SectionHeader` "Dự báo theo giờ" + "Thêm" → S8 · `HourlyStrip` 6 giờ đầu | 20 |
| 6 | Theo ngày | `SectionHeader` "Dự báo theo ngày" + "Thêm" → S9 · Card `list` 8 `DailyRow` | 20 |
| 7 | Chất lượng không khí | `SectionHeader` (không link) · `AqiGauge`. Ẩn cả khối khi `air: null` | 20 |
| 8 | Chi tiết | `SectionHeader` · Card `list` 5 `DetailRow`: Độ ẩm · Chỉ số UV ("{n} · {mức}", mức WHO: 0-2 Thấp, 3-5 Trung bình, 6-7 Cao, 8-10 Rất cao, 11+ Cực cao) · Tầm nhìn · Điểm sương · Mây che phủ | 20 |
| 9 | Mặt trời & Mặt trăng | `SectionHeader` · `SunMoonCard` (2 card, gap 12) | 20 |
| 10 | Gió & Áp suất | `SectionHeader` · `WindCompass` | 20 |
| — | Padding đáy | 24 + chiều cao `BannerSlot` | — |

Chỉ 2 link "Thêm" (khối 5, 6). Không có bản đồ, không native ad.

**Tương tác:**
- Vuốt ngang đổi vị trí (trigger interstitial "đổi vị trí" do logic R-42 quyết, UI không tự gọi). Chấm trang dưới tên vị trí khi ≥ 2 vị trí (§4.2, Duyệt OQ-D5); TalkBack thông báo "{tên vị trí}, vị trí {i} trên {n}" khi đổi trang.
- Kéo xuống làm mới; tự làm mới khi mở/quay lại app theo chu kỳ (R-31) dùng cùng chỉ báo nhẹ: chỉ đổi dòng "Cập nhật lúc", **không** che nội dung.
- "+" → S5. ☰ → S3.

**Trạng thái:**
- **S2a Đang tải lần đầu (không cache):** header thật (tên vị trí có sẵn), các khối là `Skeleton` cùng kích thước: hero (tròn 72 + khối 120 × 80 + 2 dòng), theo giờ (card 132), theo ngày (card 8 × 58), AQI (card 152), chi tiết (5 × 52). Nền: biến thể `sun` nếu ban ngày theo giờ máy, `night` nếu đêm (**ĐX**), đổi crossfade khi có dữ liệu.
- **S2b Làm mới:** giữ dữ liệu cũ, spinner RefreshControl; lỗi khi làm mới mà có cache → chuyển S10.
- **S2c Cảnh báo:** khối 2 hiện.
- **S2d `air: null`:** ẩn khối 7.
- Field thiếu trong payload (vd `uvi`) → ẩn hàng đó, không hiện "--".
- Dữ liệu `stale: true` từ server: hiển thị bình thường; "Cập nhật lúc" dùng thời điểm dữ liệu (không phải lúc gọi) để người dùng thấy dữ liệu cũ.

**S2-L Light:** cùng cấu trúc; nền gradient light; card `bg.surface` trắng + `elevation.card`; divider `#E4EDF7`; link trên gradient `onWeather.link`, link trong card `accent.sky` light (`#0A6E92`). Dải bảng màu ở đầu artboard HomeLight là chú thích thiết kế, **không** render.

### S3. Menu ngăn kéo (R-25) — `Drawer.dc.html`

**Layout:** scrim `bg.scrim` phủ Home · panel trái rộng 300, cao full, `bg.surface`, radius phải 24:
1. Khối đầu (padding 48/24/24/24, gap 14, divider dưới): ô icon app 56 (radius 16, `bg.raised`, glyph mặt trời + mây 34) · tên app `screenTitle` (OQ#1; chưa có → dùng tên tạm từ config, không hiện chữ `[TÊN APP]`) · "{vị trí đang xem} · {nhiệt độ} {mô tả}" `label` `text.secondary`.
2. Danh sách (padding 12): `DrawerItem` Vị trí → S4 · Gỡ quảng cáo → S7 (`noInterstitial`) · Cài đặt → S6 · divider (margin 8/12) · Đánh giá · Chia sẻ.
3. Chân: "Phiên bản {x.y.z}" `caption` `text.tertiary`, padding 20/24.

**Hành vi:** mở bằng ☰ (250 ms, trượt từ trái + scrim fade); đóng bằng chạm scrim, Back, vuốt trái trên panel. Mở/đóng **không** là trigger interstitial. Đánh giá: Play In-App Review, coi là external-activity suốt lúc gọi API, fallback mở trang Play chỉ khi API lỗi. Chia sẻ: share sheet với link Play (external-activity). Cả hai `noInterstitial`. Chọn mục → đóng drawer rồi điều hướng.
Theo phase (R-25): Phase 1 có Vị trí + Cài đặt; Đánh giá/Chia sẻ Phase 3; Gỡ quảng cáo Phase 4. Mục chưa tới phase thì **ẩn**, không hiện disabled (**ĐX**).
VIP: mục "Gỡ quảng cáo" đổi thành **"Gói của bạn"** → §4.31 (Duyệt OQ-D6).
**a11y:** panel `accessibilityViewIsModal`, focus vào mục đầu khi mở, trả focus về ☰ khi đóng; label nút ☰ đổi "Đóng menu" khi mở.

### S4. Vị trí (R-22) — `Places.dc.html`

**Layout** (nền `bg.app`):
1. `ScreenHeader` "Vị trí" + `IconButton` sửa (bút, label "Sửa danh sách") + `IconButton` định vị (label "Dùng vị trí hiện tại").
2. Nội dung (padding 4/20, gap 12): `SearchField` "Tìm thành phố" (chạm → S5 chế độ tìm, focus sẵn) · `LocationCard` GPS (viền `border.current`, tag GPS) · các `LocationCard` đã lưu.
3. `Fab` "+" → S5. `BannerSlot` đáy (mẫu: nền `#0C1C2F`, viền trên).

**Hành vi:** chạm card → vị trí đang xem = card đó, pop về Home đúng trang. Nút định vị → xin quyền (`noInterstitial`) nếu chưa, lấy GPS, cập nhật card GPS; lưu toạ độ GPS cuối cho push (R-22).
**S4a Chế độ sửa (**ĐX**):** nút bút đổi thành chữ "Xong" (`label` `accent.sky`, vùng 48). Mỗi card lưu: nút Lên/Xuống (44) để sắp xếp (thay tay nắm kéo của ĐX — dễ truy cập hơn, **Duyệt** 2026-12-01 decision #25), nút xoá (thùng rác 22 `status.danger`, 44, label "Xoá {tên}" — có từ layer-4-task-05) bên phải, ẩn nhiệt độ. Xoá → card biến mất + snackbar "Đã xoá {tên}" với "Hoàn tác" (5 s). Card GPS không xoá/kéo được. FAB ẩn khi sửa.
**S4b:**
- Quyền vị trí bị từ chối / GPS tắt: card GPS đổi nội dung: "Vị trí hiện tại" + "Chưa bật quyền vị trí" `caption` + `PillButton` tonal "BẬT" (`noInterstitial`; từ chối vĩnh viễn → mở cài đặt Android).
- Chưa có vị trí lưu: dưới card GPS hiện chữ `bodyS` `text.secondary` "Chưa có vị trí đã lưu. Nhấn + để thêm thành phố." (không minh hoạ).
- Đang tải nhiệt độ từng card: số nhiệt độ là `Skeleton` 48 × 30.

### S5. Thêm vị trí: tìm · quốc gia · thành phố (R-22, R-05) — PDF pdf_2, **ĐX**

**Layout:** `ScreenHeader` "Thêm vị trí" · `SearchField` "Tìm thành phố" (padding 4/20) · nội dung:
- **Chưa gõ:** `SectionHeader` overline "QUỐC GIA" · Card `list` các quốc gia (tên dịch theo ngôn ngữ app, sắp theo bảng chữ của ngôn ngữ đó; quốc gia của locale máy đưa lên đầu, **ĐX**). Hàng min 56: tên `bodyL` + chevron 16 `text.secondary`.
- **Chọn quốc gia → màn Thành phố:** `ScreenHeader` "{Tên quốc gia}" · Card `list` thành phố sắp giảm theo dân số: tên `bodyL` + phụ đề `caption` "{tỉnh/vùng nếu có}" (**ĐX**: chỉ tên nếu API không có vùng) + nút "+" 44 `accent.sky` (label "Thêm {tên}").
- **Đang gõ (debounce 300 ms, từ 1 ký tự):** kết quả `/v1/geo/search` dạng hàng thành phố như trên, phụ đề = tên quốc gia đã dịch. Tìm không phân biệt dấu/hoa thường (server).

**Hành vi:** chọn thành phố (chạm cả hàng hoặc "+") → thêm vào danh sách (trùng thì chỉ chuyển tới), đặt làm vị trí đang xem, về Home (hoặc về S1c nếu đang onboarding). Mở bàn phím → banner collapse.
**Trạng thái:** đang tải → 6 hàng `Skeleton` 56; không kết quả → "Không tìm thấy “{q}”. Thử tên khác hoặc chọn theo quốc gia." `bodyS`; lỗi mạng → `ErrorState` gọn trong danh sách + "Thử lại".

### S6. Cài đặt (R-23, R-28) — `Settings.dc.html`

**Layout** (nền `bg.app`, padding 4/20/24/20, gap 20): `ScreenHeader` "Cài đặt" (không nút phải) ·

**CƠ BẢN** (overline) · Card `list`:
1. `SettingRow` "Thông báo" / "Hiện thông báo trên thanh trạng thái" + `SegmentedControl` TẮT/MỞ (MỞ = `status.success`). Bật → xin quyền thông báo (`noInterstitial`); từ chối → giữ TẮT + dòng phụ đề đổi "Bạn đã tắt quyền thông báo của app" và `PillButton` tonal "MỞ" mở cài đặt Android.
2. Nhóm con `nested` (disabled khi TẮT): "Tóm tắt hàng ngày" / "Bản tin sáng theo giờ bạn chọn" + `PillButton` tonal giờ "07:00" (chạm → time picker Android, định dạng 12/24h theo cài đặt) + `StatusPill` BẬT/TẮT riêng bên phải nút giờ (Duyệt OQ-D7). Tóm tắt TẮT → nút giờ disabled (opacity 0.38, không chạm, vẫn hiện giờ đã lưu). Hàng có 2 control nên **không** cho cả hàng nhận chạm: mỗi control vùng 44 riêng (`hitSlop`), cách nhau ≥ 8 · "Cảnh báo mưa" / "Mưa trong 1-2 giờ tới" + `StatusPill` · "Cảnh báo nguy hiểm" / "Cảnh báo chính thức về thời tiết xấu" + `StatusPill`.
3. "Tự động làm mới" / "Chỉ khi app đang mở hoặc khi bạn quay lại" + giá trị `accent.sky` = nhãn lựa chọn hiện tại (vd "1 giờ"; **Duyệt** 2026-12-01 decision #26, thay "Mỗi giờ" của mẫu) → `OptionSheet`: Tắt · 30 phút · 1 giờ · 3 giờ · 6 giờ · 12 giờ · 1 ngày.
4. "Ngôn ngữ" / "Tự động · theo ngôn ngữ máy ({tên})" + giá trị ("Tự động") → `OptionSheet` 10 mục (Tự động + 9, tên viết bằng chính nó).
5. "Giao diện" (hàng dọc, padding 14/0, gap 10) + `SegmentedControl` 3 ô: Theo hệ thống · Sáng · Tối. Đổi → áp dụng ngay.

**ĐƠN VỊ** · Card `list` 7 `SettingRow` (nhãn / phụ đề liệt kê lựa chọn / giá trị) → `OptionSheet`:
Nhiệt độ (°C · °F) · Định dạng giờ (12 giờ · 24 giờ; phụ đề = giờ hiện tại theo định dạng) · Định dạng ngày (DD/MM/YYYY · MM/DD/YYYY · YYYY-MM-DD · YYYY/MM/DD) · Lượng mưa (mm · in) · Tốc độ gió (km/h · m/s · mph · knots · Beaufort) · Áp suất (hPa · mbar · inHg · mmHg) · Tầm nhìn (km · mi).

**KHÁC** · Card `list` (hàng + `PillButton` tonal):
Gỡ quảng cáo / "Ủng hộ nhà phát triển" · XEM → S7 (`noInterstitial`; VIP → hàng thành "Gói của bạn" / "{tên gói}" · XEM → §4.31, Duyệt OQ-D6) · Khôi phục giao dịch / "Lấy lại gói bạn đã mua" · KHÔI PHỤC (`noInterstitial`; đang chạy → spinner trong pill; xong → snackbar "Đã khôi phục gói" / "Không tìm thấy gói đã mua") · Lựa chọn quyền riêng tư quảng cáo / "Chỉ có ở khu vực GDPR" · MỞ (**chỉ render ở vùng GDPR**, `noInterstitial`) · Điều khoản & Quyền riêng tư / "Thông tin pháp lý" · XEM (mở trình duyệt, coi là external-activity, URL chờ OQ#6).
"Phiên bản {x.y.z}" `caption` `text.tertiary`, padding trái 4.

`BannerSlot` đáy (mẫu vẽ trong luồng, theo §0.4 là cố định đáy).
Theo phase: nhóm Thông báo hiện từ Phase 5; KHÁC/Gỡ quảng cáo + Khôi phục từ Phase 4. Trước đó ẩn hàng (**ĐX**).

### S6a. Bottom sheet & time picker (**ĐX**)
- `OptionSheet` §4.23; tiêu đề = nhãn hàng. Mục đang chọn có radio đặc. Chọn → lưu, đóng, giá trị hàng cập nhật ngay; nếu là đơn vị → mọi màn render lại theo đơn vị mới.
- Time picker: dialog Android chuẩn (`@react-native-community/datetimepicker`, **ĐX** dependency), cũng tính là "sheet mở" cho R-44.

### S7. Paywall (R-24) — `Paywall.dc.html`

Full-screen modal, nền `bg.app`, padding 16/20/24/20, gap 16. **Không banner** (slot collapse). Không interstitial trong màn.
1. Hàng đầu: overline "PREMIUM" `accent.sky` (đổi từ "GÓI KHÔNG QUẢNG CÁO" ngày 2026-12-02: chữ cũ tương đương "no ads" bị R-24 cấm; code + 9 locale đã dùng "PREMIUM"/bản dịch trung tính) · nút đóng × 44 (label "Đóng").
2. Tiêu đề `headlineL` 2 dòng: "Bầu trời trong hơn." / "Ứng dụng yên tĩnh hơn."
3. Phụ đề `bodyS` `text.secondary`: "Dành chỗ cho dự báo, không phải quảng cáo."
4. Card lợi ích (padding 16, gap 12): ✓ (`status.success`) "Không banner và quảng cáo xen kẽ" · ✓ "Hỗ trợ nhà phát triển". **Cấm** "unlimited", "no ads" và bản dịch tương đương ở 9 locale (R-24 AC).
5. `PlanCard` **Theo năm** (chọn sẵn, viền 2 Sky, badge "TIẾT KIỆM NHẤT"): "{giá Play} / năm" · "Dùng thử và giá theo ưu đãi Google Play hiện có".
6. `PlanCard` **Theo tuần**: "{giá} · dùng thử nếu Google Play có ưu đãi" + "Chọn".
7. `PlanCard` **Theo tháng**: chỉ khi `EXPO_PUBLIC_SUB_MONTHLY_ID` có giá trị (mẫu không vẽ; cùng style gói tuần).
8. Khoảng giãn · CTA `PillButton` 56 "Tiếp tục với gói năm" / "…gói tuần" / "…gói tháng" (theo gói chọn, `noInterstitial`) · link "Khôi phục giao dịch" (vùng 44, `noInterstitial`) · chú thích `micro` `text.tertiary` canh giữa: "Gói tự gia hạn theo điều khoản Google Play. Bạn có thể quản lý hoặc huỷ trong Google Play."

**Trạng thái:** giá chưa có → dòng giá là `Skeleton` 140 × 14, CTA disabled · đang mua/xác minh → CTA loading, khoá chọn gói, không đóng bằng Back · pending (Play báo chờ) → chữ dưới CTA "Giao dịch đang chờ xử lý. Gói sẽ kích hoạt khi Google Play xác nhận." · lỗi → chữ `status.danger` dưới CTA "Chưa mua được. Bạn thử lại nhé." · thành công → đóng modal, banner unmount ngay (R-45).
Giá luôn là chuỗi từ Play (không hardcode, OQ#5). Trial chỉ ghi khi Play trả offer.
**a11y:** focus đầu vào tiêu đề; nút đóng luôn tới được; gói là radiogroup.

### S8. Chi tiết theo giờ (R-26) — `HourlyDetail.dc.html`

**Layout:** nền gradient chi tiết (§3.2; mẫu vẽ nền phẳng, spec theo R-28) · `ScreenHeader` "Dự báo theo giờ" (padding 12/8/4/8) · `Tabs` 48 giờ (nhãn "HH:MM" theo định dạng giờ; chọn sẵn giờ hiện tại) · nội dung (padding 16/20, gap 16):
1. Card thẻ giờ (padding 20, canh giữa, gap 6): "{ngày} · {giờ}" `label` `text.secondary` · glyph 56 + nhiệt độ `display` (gap 14) · mô tả `bodyL`.
2. Lưới `StatTile` 2 cột theo thứ tự: Cảm giác thực · Độ ẩm · Điểm sương · Tầm nhìn · Mây che phủ · Chỉ số UV · Tốc độ gió · Gió giật · Hướng gió ("{deg}° · {tên hướng}") · Xác suất mưa · Lượng mưa (`rain.1h`, nếu có) · Tuyết (`snow.1h`, nếu có).

Chỉ field `hourly` của One Call 3.0; **không** nhiệt độ bóng đèn ướt, cloud ceiling, mưa đá. Field thiếu → ẩn ô. Đơn vị theo R-23. Banner đáy.
**a11y:** đổi tab thông báo "{giờ}, {nhiệt độ}, {mô tả}".

### S9. Chi tiết theo ngày (R-27) — `DailyDetail.dc.html`

**Layout:** nền gradient chi tiết · `ScreenHeader` "Dự báo theo ngày" · `Tabs` 8 ngày (tab đầu "Hôm nay" — khớp hàng đầu DailyList, **Duyệt** 2026-12-01 decision #24; các tab sau: thứ viết tắt + ngày theo định dạng ngày rút gọn; chọn sẵn ngày được chạm ở Home, mặc định Hôm nay) · nội dung (padding 16/20, gap 16):
1. Card `overlay` (padding 20, gap 10): glyph 56 + "{cao}°" `displayS` + " / {thấp}°" 22 `text.secondaryStrong` + mô tả `bodyL` · đoạn `summary` `bodyS` `text.secondaryStrong` **chỉ khi ngôn ngữ app = `en`** (field `summary` của OWM có thể không dịch theo `lang`); ngôn ngữ khác → ẩn đoạn.
2. Card `list` `DetailRow` không icon (min 50), thứ tự: Cảm giác thực (ngày) = `feels_like.day` · Sáng / Chiều / Tối = `temp.morn` / `temp.day` / `temp.eve` · Chỉ số UV · Xác suất mưa · Lượng mưa · Tuyết · Độ ẩm · Điểm sương · Gió ("{tốc độ} · {tên hướng}") · Gió giật · Áp suất · Mây che phủ.

Chỉ field `daily`; field thiếu → ẩn dòng. Banner đáy.

### S10. Ngoại tuyến có cache (R-30) — `Offline.dc.html` (nửa trên)

Home vẫn render **toàn bộ khối từ cache** của vị trí; thêm phía trên nội dung (dưới header, trên `AlertCard`):
1. `StatusBanner` "Ngoại tuyến — cập nhật lúc {HH:MM}" (chuỗi R-30 giữ nguyên, Duyệt OQ-D8).
2. Card thông báo (padding 20, gap 12): "Đang hiện dự báo đã lưu gần nhất." `bodyL`/500 · "Kết nối internet để nhận thời tiết và cảnh báo mới nhất." `bodyS` `text.secondary` · `PillButton` 48 "Thử lại" (canh trái).
Artboard Offline vẽ thêm chip "ĐÃ LƯU" và thẻ tóm tắt hiện tại dạng gọn; spec gộp vào Home để không có 2 bố cục cho cùng dữ liệu (Duyệt OQ-D4). Có mạng lại → tự tải, banner biến mất.

### S10b. Lỗi, không có cache (R-30) — `Offline.dc.html` (nửa dưới) + PDF pdf_5

Nền `bg.app`, header Home vẫn có (☰, +). Nội dung `ErrorState` (padding 20, gap 16): overline `status.warning` "KHÔNG CÓ DỮ LIỆU ĐÃ LƯU" (mẫu) · tiêu đề `headline` theo mã lỗi · mô tả `bodyS` · card "Trạng thái kết nối" + giá trị `status.warning` (PDF) · `PillButton` 56 "Thử lại" · `caption` `text.secondary` "Bạn vẫn có thể xem các vị trí đã lưu." (link mở S4).

| Nguyên nhân (R-10) | Tiêu đề | Mô tả |
|---|---|---|
| Không có mạng | Không có kết nối mạng | Kết nối internet rồi thử lại. |
| `upstream_unavailable` / `quota_exceeded` (503) | Không tải được dự báo | Dịch vụ thời tiết tạm thời không khả dụng. Bạn thử lại sau ít phút. |
| `rate_limited` (429) | Bạn làm mới hơi nhanh | Đợi một chút rồi thử lại. |
| Khác | Không tải được dự báo | Đã có lỗi. Bạn thử lại nhé. |

"Thử lại" đang chạy → loading.

### S11. Chưa có vị trí (R-22) — PDF pdf_5

Khi mở app chưa có vị trí nào → **mở thẳng S5** (R-22). S11 là trạng thái Home khi người dùng quay lại từ S5 mà chưa chọn gì.
Nền `bg.app`, header Home (☰; "+" vẫn có). Canh giữa: icon tròn 112 `bg.raised` + định vị 32 `accent.violet` · "Chưa chọn vị trí" `headline` · "Quyền vị trí đang tắt và bạn chưa lưu thành phố nào." `bodyS` · Card content: "Bật quyền vị trí" `titleS`/700 + "Cho phép khi đang dùng app để xem thời tiết tại chỗ." `caption` + `PillButton` 56 "Mở quyền vị trí" (`noInterstitial`) · divider · "Hoặc tự chọn thành phố" `titleS`/700 + "Duyệt quốc gia và thành phố để thêm vị trí đầu tiên." + `PillButton` tonal "CHỌN THÀNH PHỐ" → S5.

---

## 7. Coverage R-xx

| R-xx | Phủ ở | Ghi chú |
|---|---|---|
| R-20 Onboarding | S1, S1b, S1c, §1 | Mục "Tự động" đầu danh sách; banner có, không interstitial/paywall |
| R-21 Home | S2, S2a–S2d, §4.2–4.7, 4.17–4.19, 4.22 | Thứ tự khối + khối cảnh báo + chỉ 2 link "Thêm" |
| R-22 Locations | S4, S4a, S4b, S5, S11, S1b | GPS foreground, chưa có vị trí → mở S5 |
| R-23 Settings | S6, S6a, S1c | Mọi lựa chọn đơn vị/định dạng, Ngôn ngữ Tự động, Giao diện |
| R-24 Paywall | S7, §4.26 | Monthly ẩn khi env trống; copy cấm |
| R-25 Drawer | S3, §4.29 | Đánh giá/Chia sẻ external-activity + `noInterstitial` |
| R-26 Chi tiết giờ | S8, §4.16, 4.24 | Chỉ field `hourly` |
| R-27 Chi tiết ngày | S9 | `feels_like.day`, `temp.morn/day/eve`, `summary` chỉ khi `en` |
| R-28 Giao diện & nền | §0.1, §3 (map + đo tương phản), token §1–2 | Đã ghi giá trị đo cho 4 biến thể (sun, rain, overcast, night) × 2 theme |
| R-30 Offline | S10, S10b | Chuỗi banner: xem §0.10 |
| R-31 Auto-refresh | S2b, S6 | Chỉ khi app mở / quay lại |
| R-41 Banner | §0.4, §4.21, mọi màn | Collapse ở paywall/consent/bàn phím/full-screen ad |
| R-42/43/44 | §4.11 `noInterstitial`, §4.23 `sheetOpen`, S3, S6, S7 | UI chỉ phát cờ; quyết định ở logic ads/paywall |
| R-32 i18n | §0.8, S1 | Giãn chữ, script हिन्दी |

---

## 8. Quyết định của user (2026-11-29) & giả định còn lại

| OQ | Quyết định (user, 2026-11-29) | Áp ở |
|---|---|---|
| D1 | Chấp nhận 3 chỉnh a11y: quầng nắng dark 0.20 + chữ phụ trên nền `#DCE6F2`; link trên nền (light) `#085A78`; viền ô nhập `#56718F` / `#7189A3` | §3.3, token §1–2 |
| D2 | Thêm nền thứ 4 `overcast` (âm u / sương mù ban ngày) cho tối + sáng | §3.1, §3.4, token §2 |
| D3 | Chevron dòng mưa 60': chạm mở rộng inline biểu đồ 60 phút, chạm lại thu gọn | S2 khối 3, §4.30 |
| D4 | Ngoại tuyến gộp vào Home | S10 |
| D5 | Chấm trang dưới tên vị trí khi ≥ 2 vị trí | §4.2, S2 |
| D6 | VIP: "Gỡ quảng cáo" → "Gói của bạn" (tên gói, ngày gia hạn/hết hạn từ `/v1/me`, link quản lý Google Play) | §4.31, S3, S6 |
| D7 | Tóm tắt hàng ngày có công tắc riêng + nút giờ (giờ disabled khi tắt) | S6 |
| D8 | Giữ nguyên chuỗi R-30 | §0.10, S10 |
| D9 | Icon UI = `lucide-react-native`; icon thời tiết vẽ SVG riêng | §4.7, token §8 |
| D10 | Font hệ thống (Roboto + fallback Noto) + `react-native-svg` + `@react-native-community/datetimepicker` | token §2.3, §3 |
| — | °F chọn sẵn khi vùng máy là US | S1c |

Giả định còn lại (**ĐX**, chưa có quyết định riêng; chỉnh được ở review UI):
- Giá trị màu cụ thể của gradient light `rain` / `night` / `overcast` và dark `overcast`; màu light cho các màn ngoài Home; màu `danger` của cảnh báo. (Màu AQI mức 4–5 đã **Duyệt** 2026-12-01, decision #22.)
- Thứ tự giáng thuỷ trước đêm trong map OWM (ghi chú dưới §3.1).
- Hình thức: onboarding bước 2–3, Thêm vị trí, chế độ sửa danh sách, bottom sheet, loading skeleton, `AlertCard`, `MinutelyChart`, màn "Gói của bạn".
- Mục drawer/Cài đặt chưa tới phase thì ẩn (không hiện disabled).
- Phụ thuộc chưa chốt: tên app (OQ#1, chỗ `[TÊN APP]`), giá/trial (OQ#5), URL pháp lý (OQ#6).

---

## 9. Pre-flight (taste-skill §14, áp cho app mobile) & phương pháp đo

| Mục | Kết quả |
|---|---|
| Brief inference + dials | ✔ §0, token §0 |
| Design system | ✔ Aether (token riêng, không trộn UI kit) |
| Redesign mode | N/A (chuyển hoá mẫu đã duyệt) |
| Zero em-dash trong copy UI | ⚠ Copy do spec này đề xuất không dùng; chuỗi R-30 giữ `—` theo quyết định user (OQ-D8) |
| Theme lock / 1 màu nhấn / 1 hệ bo góc | ✔ Sky là nhấn duy nhất (violet chỉ cho dữ liệu đồ hoạ + mục Gỡ quảng cáo); bo góc 20/16/12/999 |
| Tương phản nút, form, chữ trên nền | ✔ OQ-D1 đã duyệt (§3.3–3.4, token §1) |
| Eyebrow / overline | ⚠ Mẫu đã duyệt dùng overline nhóm (CƠ BẢN, ĐƠN VỊ, KHÁC, PREMIUM [trước đây "GÓI KHÔNG QUẢNG CÁO", đổi theo R-24], tên app ở onboarding). Giữ vì là nhãn nhóm chức năng; ghi nhận xung đột với impeccable "cấm eyebrow" |
| Đường kẻ trái màu > 1 dp | ⚠ Nhóm con Thông báo (2 dp `border.divider`) theo mẫu; màu trung tính, giữ |
| Sparkline / vòng tiến độ | ✔ Đường nhiệt độ và vòng AQI đi kèm số liệu thật, không thay nội dung |
| Icon từ bộ nhất quán, không glyph chữ | ✔ `lucide-react-native` (OQ-D9); chữ viết tắt ở hàng Chi tiết thay bằng icon (§4.7) |
| Empty / loading / error | ✔ S2a, S4b, S5, S7, S10, S10b, S11 |
| Reduced motion, dark + light | ✔ token §7, §0.1 |
| Version footer | Giữ ở drawer/Cài đặt (đây là app, không phải trang marketing) |
| Mục web-landing (hero viewport, logo wall, GSAP, marquee, bento, CWV…) | N/A |

**Phương pháp đo tương phản:** công thức WCAG 2.x relative luminance; gradient tính lại theo token §2 (linear nội suy theo dp + quầng radial giảm tuyến tính alpha từ tâm tới bán kính, blend lên linear); quét lưới 2 dp trong hộp bao từng phần tử (toạ độ ở §3.4), lấy giá trị nhỏ nhất, tính cả trường hợp `AlertCard` đẩy nội dung xuống 96 dp. Nền đặc: tính trực tiếp cặp màu. Kiểm lại trên thiết bị thật ở bước review UI (impeccable craft floor).
