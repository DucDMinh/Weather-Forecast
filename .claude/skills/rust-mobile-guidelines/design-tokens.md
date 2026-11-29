# Design Tokens: Weather App (Aether)

> **Stack thực tế: Expo React Native + TypeScript (`apps/mobile/`).** File này nằm trong thư mục skill
> `rust-mobile-guidelines` chỉ vì `.agent/loop.md` (dòng 194, 222) và `.agent/design.md` trỏ cứng tới đường dẫn này.
> Các convention Dioxus/Rust trong `SKILL.md` cùng thư mục **không áp dụng** cho app. Builder chỉ dùng file token này.
>
> - Sinh bởi agent `design` ngày 2026-11-29, từ mẫu design user đã duyệt (canvas 11 artboard, "Aether") + PDF foundations.
> - Spec màn hình: `.context/design-spec.md`. Yêu cầu: `SPECIFICATIONS.md` v1.1.1, R-20..R-28, R-30, R-41.
> - Không phải source code. Đoạn TS ở §10 chỉ là gợi ý shape cho `theme.ts`.
> - Đơn vị: **1 px trên artboard = 1 dp** trong RN (artboard rộng 390 = màn 390 dp).

## 0. Quy ước cột "Nguồn"

| Ký hiệu | Nghĩa |
|---|---|
| `Main` `Home` `HomeLight` `Drawer` `Places` `Settings` `Paywall` `Onboarding` `Offline` `Hourly` `Daily` | Giá trị lấy nguyên từ artboard `<tên>.dc.html` đã duyệt |
| `PDF` | Lấy từ PDF foundations Aether (`pdf.txt`, `pdf_*.png`) |
| `Brief` | Quyết định đã chốt trong brief của session chính |
| **`ĐX`** | **Đề xuất (suy ra)**, không có trong mẫu đã duyệt. **Cần user xác nhận** |
| **`ĐX-a11y`** | **Lệch khỏi mẫu** để đạt WCAG (lý do ghi kèm). **Đã duyệt 2026-11-29** (OQ-D1) |
| **`Duyệt`** | Đề xuất user đã quyết ngày 2026-11-29 (OQ-D2..D10) |

**Design read:** app tiện ích thời tiết Android cho người dùng phổ thông, ngôn ngữ thiết kế tối, yên tĩnh, nhiều thông tin (Aether), dùng native RN + token riêng (không dùng thư viện UI kit).
**Dials (taste-skill §1):** `DESIGN_VARIANCE 3` (bám mẫu đã duyệt, bố cục dọc ổn định) · `MOTION_INTENSITY 3` (chuyển cảnh chức năng, không trang trí) · `VISUAL_DENSITY 6` (nhiều chỉ số trong 1 màn).

---

## 1. Màu theo vai trò (color roles)

Mọi component chỉ đọc **role**, không dùng hex trực tiếp. Hai bảng `dark` / `light` có cùng tập key.

### 1.1 Nền & bề mặt

| Role | Dark | Light | Nguồn (dark / light) | Dùng cho |
|---|---|---|---|---|
| `bg.app` | `#071426` Midnight | `#F4F7FB` | Main, Brief / HomeLight | Nền màn không có nền thời tiết; phần dưới gradient |
| `bg.surface` | `#10243A` Surface | `#FFFFFF` | Main / HomeLight | Card, drawer panel, list card |
| `bg.raised` | `#17324D` Raised | `#E4EDF7` | Main / HomeLight | Chip, track segmented, đĩa la bàn, track AQI |
| `bg.surfaceOverlay` | `rgba(16,36,58,0.82)` | `rgba(255,255,255,0.86)` | Daily / **ĐX** | Card đặt trực tiếp trên gradient (thẻ ngày đang chọn) |
| `bg.banner` | `#0C1C2F` | `#E9EFF6` | Places / **ĐX** | Khung chứa banner quảng cáo đáy |
| `bg.scrim` | `rgba(3,9,18,0.62)` | `rgba(11,26,44,0.40)` | Drawer / **ĐX** | Lớp phủ sau drawer, bottom sheet |
| `bg.skeleton` | `#17324D` | `#E4EDF7` | **ĐX** (= raised) | Khối skeleton loading |

### 1.2 Chữ

| Role | Dark | Light | Nguồn | Tương phản tối thiểu đo được |
|---|---|---|---|---|
| `text.primary` | `#EAF2FB` | `#0B1A2C` | Main, Brief / HomeLight | 11.62 trên raised · 14.82 trên chip sáng |
| `text.secondaryStrong` | `#C7D5E6` | `#2F4258` | Home / HomeLight | 10.55 trên surface · 8.70 trên chip sáng |
| `text.secondary` | `#9DB0C7` | `#3E5168` | Main, Brief / HomeLight | 5.92 trên raised · 7.57 trên bg sáng |
| `text.tertiary` | `#7F93AB` | `#51657C` | Paywall, Brief / **ĐX** | 4.99 trên surface · 5.07 trên chip sáng |
| `text.onPrimary` | `#FFFFFF` | `#FFFFFF` | Paywall | 6.44 trên `#6650A6` |
| `text.onAccent` | `#071426` | `#FFFFFF` | Settings / **ĐX** | 11.43 trên Sky · 5.74 trên `#0A6E92` |
| `text.onSuccess` | `#072A1F` | `#FFFFFF` | Settings / **ĐX** | 9.08 trên `#77D9B2` · 4.95 trên `#1E7F5C` |

### 1.3 Chữ trên nền thời tiết (`onWeather.*`)

Chữ/icon đặt **trực tiếp** lên gradient (header Home, hero, tiêu đề khối, link "Thêm", header + tab màn chi tiết). Không dùng `text.secondary` / `text.tertiary` trên gradient.

| Role | Dark | Light | Nguồn | Ghi chú |
|---|---|---|---|---|
| `onWeather.primary` | `#EAF2FB` | `#0B1A2C` | Home / HomeLight | |
| `onWeather.secondary` | `#DCE6F2` | `#2F4258` | Home (hero) / HomeLight | **ĐX-a11y (dark):** header subtitle trong mẫu là `#C7D5E6`, chỉ đạt 3.24:1 gần quầng nắng → đổi sang `#DCE6F2` |
| `onWeather.link` | `#73D9F7` | `#085A78` | Home / **ĐX-a11y** | Light: `#0A6E92` chỉ đạt 4.34 đến 4.60 trên gradient sáng (mưa/đêm) → đậm hơn, 5.79+ |
| `onWeather.icon` | `#EAF2FB` | `#0B1A2C` | Home / HomeLight | ☰, +, back |
| `onWeather.tabSelected` | `#FFFFFF` | `#0B1A2C` | Daily / **ĐX** | |
| `onWeather.tabIdle` | `#C7D5E6` | `#2F4258` | Daily / **ĐX** | |
| `onWeather.divider` | `rgba(234,242,251,0.16)` | `rgba(11,26,44,0.12)` | Daily / **ĐX** | Gạch chân tablist |

### 1.4 Nhấn, hành động, viền

| Role | Dark | Light | Nguồn | Dùng cho |
|---|---|---|---|---|
| `accent.sky` | `#73D9F7` | `#0A6E92` | Main / HomeLight | Link, mục đang chọn, nhãn "Bây giờ", xác suất mưa, overline nhóm |
| `accent.skyPressed` | `#A8E9FB` | `#06526D` | Main (a:hover) / HomeLight (a:hover) | Trạng thái nhấn của link |
| `accent.violet` | `#A99BFF` | `#6650A6` | Main / **ĐX** | Đường nhiệt độ theo giờ, kim la bàn, cung trăng, icon "Gỡ quảng cáo" trong drawer |
| `action.primary` | `#6650A6` | `#6650A6` | Main, Brief / HomeLight | Nút chính (pill), FAB |
| `action.primaryPressed` | `#574592` | `#574592` | **ĐX** | Nhấn nút chính (7.86:1 với chữ trắng) |
| `action.disabledOpacity` | `0.38` | `0.38` | **ĐX** | Nút/hàng bị khoá |
| `border.divider` | `#1E3A57` | `#E4EDF7` | Main, Brief / HomeLight | Đường kẻ giữa hàng trong card |
| `border.decor` | `#3A5674` | `#C9D6E6` | Home / HomeLight | Đường chân trời mặt trời, vòng la bàn (trang trí, không mang nghĩa) |
| `border.input` | `#56718F` | `#7189A3` | **ĐX-a11y** | Viền ô tìm kiếm. Mẫu dùng `#3A5674` = 2.43:1, dưới mức 3:1 của WCAG 1.4.11 → 3.65:1 / 3.36:1 |
| `border.selected` | `#73D9F7` | `#0A6E92` | Paywall / **ĐX** | Viền 2 dp gói đang chọn |
| `border.current` | `#2B5B78` | `#9CC7DB` | Places / **ĐX** | Viền card "Vị trí hiện tại (GPS)" |
| `focus.ring` | `#73D9F7` | `#0A6E92` | **ĐX** | Viền focus bàn phím/TalkBack, 2 dp, offset 2 |

### 1.5 Trạng thái

| Role | Dark | Light | Nguồn | Dùng cho |
|---|---|---|---|---|
| `status.success` | `#77D9B2` | `#1E7F5C` | Main / HomeLight | Chữ "BẬT", nút ON, AQI tốt |
| `status.successContainer` | `#1C4A42` | `#E1F3EA` | Settings / **ĐX** | Nền pill BẬT, badge "TIẾT KIỆM NHẤT" |
| `status.successOnContainer` | `#77D9B2` | `#17694B` | Settings / **ĐX** | Chữ trên `successContainer` (5.86 / 5.77) |
| `status.warning` | `#F5B26B` | `#8A5A00` | Offline, Home / **ĐX** | Banner ngoại tuyến, nhãn "KHÔNG CÓ DỮ LIỆU ĐÃ LƯU" |
| `status.warningContainer` | `#3A2A16` | `#FBEFD9` | Offline / **ĐX** | Nền banner ngoại tuyến (7.53 / 5.21) |
| `status.danger` | `#FF9A8B` | `#A3261B` | **ĐX** | Khối cảnh báo nguy hiểm (`alerts`) |
| `status.dangerContainer` | `#3D1E24` | `#FDE8E6` | **ĐX** | Nền khối cảnh báo (7.27 / 6.27) |

### 1.6 Glyph thời tiết (icon SVG tự vẽ)

| Role | Dark | Light | Nguồn |
|---|---|---|---|
| `glyph.sun` | `#FFD36E` | `#F2A93B` | Home / HomeLight |
| `glyph.cloud` | `#C9D6E6` | `#9AAFC6` | Home / **ĐX** |
| `glyph.rain` | `#73D9F7` | `#0A6E92` | Home / HomeLight |
| `glyph.moonLit` | `#E4E9F2` | `#B8C3D6` | Home / **ĐX** |
| `glyph.moonShadow` | `#2A4563` | `#DCE3EE` | Home / **ĐX** |

Icon thời tiết luôn đi kèm chữ mô tả nên là đồ hoạ trang trí (`accessibilityElementsHidden`), không bắt buộc 3:1. `glyph.sun` light chỉ 2.0:1 trên trắng: chấp nhận vì có chữ đi kèm.

### 1.7 Thang AQI (OWM 1–5)

| Mức | Nhãn (vi) | Dark chữ/vạch | Dark nền badge | Light chữ/vạch | Light nền badge | Nguồn |
|---|---|---|---|---|---|---|
| 1 | Tốt | `#77D9B2` | `#1C4A42` | `#17694B` | `#E1F3EA` | Home / **ĐX** |
| 2 | Khá | `#FFD36E` | `#4A4118` | `#8A6400` | `#FBF3D6` | Home (vạch) / **ĐX** |
| 3 | Trung bình | `#F5B26B` | `#4A3518` | `#9A4F00` | `#FCEBD9` | Home / **ĐX** |
| 4 | Kém | `#FF8A7A` | `#4A2226` | `#A3261B` | `#FDE8E6` | **ĐX** |
| 5 | Rất kém | `#D98BFF` | `#3B2550` | `#8E3FB8` | `#F3E8FA` | **ĐX** |

Mọi cặp chữ/nền badge ≥ 4.84:1. Vạch màu dưới từng chất ô nhiễm dùng màu theo mức của chính chất đó (ngưỡng nồng độ theo bảng của OWM Air Pollution API).

---

## 2. Nền theo thời tiết (gradient)

Gradient là **nền của nội dung cuộn** (cuộn cùng nội dung), toạ độ tính bằng dp **từ đỉnh vùng nội dung** (ngay dưới status bar). Sau stop cuối là `bg.app`. Bảng map mã OWM → biến thể và bảng đo tương phản: `.context/design-spec.md` §3.

### 2.1 Home

| Biến thể | Theme | Linear 180° (stop dp: màu) | Quầng radial (tâm x,y dp · bán kính · màu · alpha tại tâm → 0 ở mép) | Nguồn |
|---|---|---|---|---|
| `sun` | dark | 0: `#2C5C8F` · 460: `#143457` · 980: `#071426` | (82% rộng ≈ 320, 139) · r 220 · `rgb(255,190,100)` · **0.20** | Home (`condition=sun`); alpha **ĐX-a11y**: mẫu 0.45 làm chữ 12–15 dp tụt còn 3.24–3.80:1 |
| `rain` | dark | 0: `#3A4A63` · 460: `#1A2A40` · 980: `#071426` | không | Home (`condition=rain`) |
| `overcast` | dark | 0: `#45505C` · 460: `#1F2A37` · 980: `#071426` | không | **Duyệt** (OQ-D2, nền thứ 4: âm u / sương mù ban ngày; giá trị màu do design đề xuất) |
| `night` | dark | 0: `#1D2457` · 460: `#0E1639` · 980: `#071426` | (80% ≈ 312, 167) · r 150 · `rgb(220,226,255)` · 0.22 | Home (`condition=night`) |
| `sun` | light | 0: `#BFDDF7` · 460: `#E3EFFA` · 900: `#F4F7FB` | (320, 139) · r 220 · `rgb(255,190,100)` · 0.40 | HomeLight; tâm y **ĐX** (mẫu = 5% của artboard 1640 → 82; thống nhất 139 với dark) |
| `rain` | light | 0: `#C9D3DF` · 460: `#E3E9F0` · 900: `#F4F7FB` | không | **ĐX** |
| `overcast` | light | 0: `#D3D8DE` · 460: `#E6EAEE` · 900: `#F4F7FB` | không | **Duyệt** (OQ-D2; giá trị màu do design đề xuất) |
| `night` | light | 0: `#C9CCEB` · 460: `#E3E6F5` · 900: `#F4F7FB` | (312, 167) · r 150 · `rgb(255,255,255)` · 0.35 | **ĐX** |

### 2.2 Màn chi tiết (theo giờ / theo ngày)

Cùng màu biến thể như Home nhưng stop nén: **0 · 320 · 700** dp, **không** quầng radial (theo `DailyDetail.dc.html`).
`HourlyDetail.dc.html` trong mẫu dùng nền phẳng `#071426`; spec R-28 yêu cầu màn chi tiết cũng đổi nền → áp gradient như Daily (ghi chú lệch mẫu).

### 2.3 Gợi ý triển khai RN

- Linear: `expo-linear-gradient` (gói Expo chuẩn). Radial: RN không có sẵn → vẽ bằng `react-native-svg` (`<RadialGradient>` trong `<Defs>`, một `<Rect>` tuyệt đối phía sau nội dung). Nếu chưa muốn thêm SVG cho nền: **fallback chỉ linear** chấp nhận được (tương phản chỉ tốt lên vì bỏ quầng).
- Đổi biến thể (dữ liệu mới / đổi vị trí): crossfade 2 lớp nền `motion.duration.bg` (400 ms); giảm chuyển động → đổi tức thì.

---

## 3. Typography

Font: **Roboto** (PDF Aether). Khuyến nghị dùng **font hệ thống Android** (Roboto sẵn có, tự fallback Noto cho हिन्दी / 中文 / 日本語 / Русский) thay vì bundle font. Gợi ý `fontFamily` theo weight trên Android:
`300 → 'sans-serif-light'`, `400 → 'sans-serif'`, `500 → 'sans-serif-medium'`, `700 → 'sans-serif'` + `fontWeight: '700'`. Kiểm tra trên máy thật (API 28+ hỗ trợ weight số, máy cũ cần family riêng).

`letterSpacing` của RN là dp tuyệt đối: `0.08em × 12 = 0.96`, `0.06em × 11 = 0.66`, `0.04em × 12 = 0.48`.

| Token | Size | lineHeight | Weight | letterSpacing | Dùng cho | Nguồn |
|---|---|---|---|---|---|---|
| `displayXL` | 80 | 80 | 300 | 0 | Nhiệt độ hero Home | Home, Brief |
| `display` | 56 | 56 | 300 | 0 | Nhiệt độ thẻ giờ, thẻ offline | Main, PDF, Hourly, Offline |
| `displayS` | 40 | 40 | 300 | 0 | Cao nhất thẻ ngày, số AQI | Daily, Home |
| `tempList` | 30 | 34 | 300 | 0 | Nhiệt độ trong card vị trí | Places |
| `headlineL` | 30 | 36 | 700 | 0 | Tiêu đề paywall | Paywall |
| `headline` | 26 | 32 | 700 | 0 | Tiêu đề onboarding, tốc độ gió | Main, PDF, Onboarding, Home |
| `conditionHero` | 24 | 30 | 500 | 0 | Mô tả thời tiết hero | Home |
| `screenTitle` | 22 | 28 | 700 | 0 | Tiêu đề màn (Vị trí, Cài đặt, chi tiết), giờ mọc/lặn, tên app drawer | Places, Settings, Home |
| `sectionTitle` | 20 | 26 | 700 | 0 | Tiêu đề khối Home | Home, Brief |
| `locationTitle` | 20 | 26 | 500 | 0 | Tên vị trí header | Home |
| `titleS` | 18 | 24 | 500 / 700 | 0 | Tên vị trí card (500), tên gói/ lỗi (700), giá trị ô chỉ số (500) | Places, Paywall, Offline, Hourly |
| `bodyL` | 16 | 22 | 400 / 500 | 0 | Nhãn hàng cài đặt (400), giá trị hàng (500), mục drawer | Settings, Home, Drawer |
| `body` | 15 | 21 | 400 | 0 | Nhãn chi tiết, dòng mưa, cao/thấp hero, mô tả ngày | Home, Daily |
| `bodyS` | 14 | 20 | 400 | 0 | Body PDF, link "Thêm", mô tả | Main, PDF, Home |
| `label` | 13 | 18 | 500 | 0 | Nhãn giờ/ngày, chip, nút segmented | Home, Settings |
| `caption` | 12 | 16 | 400 | 0 | Phụ đề hàng, ngày tháng, xác suất mưa | Home, Settings |
| `overline` | 12 | 16 | 500 | 0.96 | Nhãn nhóm cài đặt (CƠ BẢN, ĐƠN VỊ, KHÁC), nhãn paywall | Settings, Paywall |
| `micro` | 11 | 14 | 500 | 0 (0.66 khi chữ in hoa) | Caption PDF, tag GPS, đơn vị AQI, chú thích pháp lý | Main, PDF, Places |

"Caption · 11 / Roboto Medium" trong PDF và brief = token **`micro`** (token `caption` ở đây là 12/400, cỡ phụ đề dùng nhiều nhất trong mẫu).

Chữ số trong bảng/chỉ số: `fontVariant: ['tabular-nums']` (**ĐX**) để cột số không nhảy khi cập nhật.
Font scale hệ thống: cho phép `allowFontScaling` (mặc định), giới hạn `maxFontSizeMultiplier` 1.3 cho `displayXL`/`display` để hero không tràn (**ĐX**).

---

## 4. Spacing

Thang: `4 · 8 · 12 · 16 · 20 · 24 · 32` (Main). Các khoảng nhỏ lẻ (2, 3, 6, 10, 14, 18) chỉ dùng **bên trong** component, đã ghi ở spec từng component.

| Token | dp | Dùng cho |
|---|---|---|
| `space.xs` | 4 | Khoảng chữ/phụ đề, padding dọc list card |
| `space.sm` | 8 | Padding ngang header, khoảng icon |
| `space.md` | 12 | Khoảng tiêu đề khối → card, khoảng giữa card vị trí |
| `space.lg` | 16 | Padding card list, padding ngang list card |
| `space.xl` | 20 | **Lề màn** (`layout.screenMargin`), khoảng giữa các khối Home, padding card nội dung |
| `space.2xl` | 24 | Padding đáy nội dung, padding drawer |
| `space.3xl` | 32 | Padding ngang nút pill lớn |

Hằng layout:

| Token | Giá trị | Nguồn |
|---|---|---|
| `layout.screenMargin` | 20 | Main, Brief |
| `layout.headerHeight` | 48 nút + 12 trên + 8 dưới | Home |
| `layout.sectionGap` | 20 | Home, Settings |
| `layout.rowMinHeight` | 52 (chi tiết) · 58 (ngày) · 60–64 (cài đặt) · 56 (drawer) · 48 (radio ngôn ngữ) | Home, Settings, Drawer, Onboarding |
| `layout.drawerWidth` | 300 | Drawer |
| `layout.fabSize` | 64 · cách phải 20 · cách đáy banner 32 | Places |
| `layout.contentMaxWidth` | không giới hạn (chỉ điện thoại Android dọc) | ĐX |

---

## 5. Bo góc

| Token | dp | Dùng cho | Nguồn |
|---|---|---|---|
| `radius.card` | 20 | Mọi card, list card, thẻ gói paywall | Main, Brief |
| `radius.tile` | 16 | Ô chỉ số (chi tiết giờ), mục drawer, ô logo drawer | Hourly, Drawer |
| `radius.input` | 12 | Ô tìm kiếm, banner trạng thái, khung banner quảng cáo | Main, Offline |
| `radius.drawer` | 24 (chỉ góc phải) | Panel drawer | Drawer |
| `radius.sheet` | 24 (góc trên) | Bottom sheet chọn giá trị | **ĐX** |
| `radius.pill` | 999 | Chip, nút pill, segmented, FAB (=32) | Main, Brief |
| `radius.bar` | 2 | Vạch AQI, thanh tiến trình onboarding | Home, Onboarding |

---

## 6. Elevation

| Token | Dark | Light | Nguồn |
|---|---|---|---|
| `elevation.card` | không bóng (tách bằng màu bề mặt) | `shadowColor #0B1A2C`, `shadowOpacity 0.08`, `shadowRadius 3`, `shadowOffset {0,1}`, Android `elevation: 1` | Home / HomeLight |
| `elevation.drawer` | scrim `bg.scrim`, không bóng | scrim + `elevation: 8` | Drawer / **ĐX** |
| `elevation.sheet` | scrim + `elevation: 8` | scrim + `elevation: 8` | **ĐX** |
| `elevation.fab` | 0 (mẫu phẳng) | `elevation: 3` | Places / **ĐX** |

---

## 7. Motion

Mẫu là ảnh tĩnh; toàn bộ mục này là **ĐX**. Nguyên tắc: chuyển động chỉ để báo đổi trạng thái/điều hướng.

| Token | Giá trị | Dùng cho |
|---|---|---|
| `motion.duration.fast` | 150 ms | Nhấn (pressed), đổi tab/segmented |
| `motion.duration.base` | 200 ms | Sheet, toggle, mở rộng hàng |
| `motion.duration.drawer` | 250 ms | Mở/đóng drawer |
| `motion.duration.bg` | 400 ms | Crossfade nền thời tiết |
| `motion.easing.standard` | `cubic-bezier(0.2, 0, 0, 1)` | Mặc định (giảm tốc, kiểu Material emphasized) |
| `motion.easing.exit` | `cubic-bezier(0.3, 0, 1, 1)` | Đóng drawer/sheet |
| `motion.skeletonPulse` | opacity 1 ↔ 0.6, 1200 ms, lặp | Skeleton loading |

Giảm chuyển động: `AccessibilityInfo.isReduceMotionEnabled()` = true → mọi duration = 0, skeleton tĩnh, không crossfade nền.

---

## 8. Icon

| Token | dp | Dùng cho | Nguồn |
|---|---|---|---|
| `icon.inline` | 16 | Ghim vị trí header, chevron | Home |
| `icon.sm` | 18 | Kính lúp ô tìm, icon dòng mưa | Main, Home |
| `icon.md` | 22 | Icon mục drawer, icon hàng chi tiết | Drawer, Home |
| `icon.nav` | 24 | ☰, quay lại, đóng | Home, Places |
| `icon.action` | 26 | Nút "+" header | Home |
| `weather.hourly` | 28 | Icon theo giờ | Home |
| `weather.daily` | 30 | Icon theo ngày | Home |
| `weather.moon` | 56 | Pha trăng | Home |
| `weather.hero` | 72 | Icon hero Home / thẻ chi tiết | Home |

Nét icon UI: stroke 2, đầu tròn (`round`), cùng một bộ. Glyph thời tiết vẽ bằng `react-native-svg` theo hình trong mẫu (không dùng hình minh hoạ bên thứ ba, R-28). Bộ icon UI: **`lucide-react-native`** (đã duyệt OQ-D9, strokeWidth 2, màu theo role); glyph thời tiết vẽ SVG riêng.

---

## 9. Vùng chạm

- Mọi phần tử tương tác có vùng chạm **≥ 44 × 44 dp** (nút icon header là 48).
- Phần tử nhìn thấy nhỏ hơn 44 (pill 28/32, segmented 32/36, link "Thêm" chữ 14) → mở rộng bằng `hitSlop` hoặc cho **cả hàng** nhận chạm. Chi tiết từng chỗ ở design-spec §5.
- Khoảng cách giữa 2 vùng chạm kề nhau ≥ 8 dp.

---

## 10. Gợi ý shape `theme.ts` (không phải code app)

```ts
// apps/mobile/src/theme/theme.ts : gợi ý shape, builder tự hiện thực
export type ThemeMode = 'system' | 'light' | 'dark';            // Cài đặt Giao diện (R-23, R-28)
export type WeatherBackdrop = 'sun' | 'rain' | 'overcast' | 'night';          // R-28, map ở design-spec §3

export interface ColorRoles {
  bg: { app: string; surface: string; raised: string; surfaceOverlay: string; banner: string; scrim: string; skeleton: string };
  text: { primary: string; secondaryStrong: string; secondary: string; tertiary: string; onPrimary: string; onAccent: string; onSuccess: string };
  onWeather: { primary: string; secondary: string; link: string; icon: string; tabSelected: string; tabIdle: string; divider: string };
  accent: { sky: string; skyPressed: string; violet: string };
  action: { primary: string; primaryPressed: string; disabledOpacity: number };
  border: { divider: string; decor: string; input: string; selected: string; current: string };
  focus: { ring: string };
  status: { success: string; successContainer: string; successOnContainer: string; warning: string; warningContainer: string; danger: string; dangerContainer: string };
  glyph: { sun: string; cloud: string; rain: string; moonLit: string; moonShadow: string };
  aqi: Record<1 | 2 | 3 | 4 | 5, { fg: string; container: string }>;
}

export interface BackdropSpec {
  stops: ReadonlyArray<{ offsetDp: number; color: string }>;
  glow?: { cxRatio: number; cyDp: number; radiusDp: number; rgb: [number, number, number]; alpha: number };
}

export interface Theme {
  scheme: 'light' | 'dark';
  colors: ColorRoles;
  backdrops: { home: Record<WeatherBackdrop, BackdropSpec>; detail: Record<WeatherBackdrop, BackdropSpec> };
  type: Record<'displayXL' | 'display' | 'displayS' | 'tempList' | 'headlineL' | 'headline' | 'conditionHero'
    | 'screenTitle' | 'sectionTitle' | 'locationTitle' | 'titleS' | 'bodyL' | 'body' | 'bodyS'
    | 'label' | 'caption' | 'overline' | 'micro',
    { fontSize: number; lineHeight: number; fontWeight: '300' | '400' | '500' | '700'; letterSpacing: number; fontFamily?: string }>;
  space: { xs: 4; sm: 8; md: 12; lg: 16; xl: 20; '2xl': 24; '3xl': 32 };
  radius: { card: 20; tile: 16; input: 12; drawer: 24; sheet: 24; pill: 999; bar: 2 };
  icon: { inline: 16; sm: 18; md: 22; nav: 24; action: 26; hourly: 28; daily: 30; moon: 56; hero: 72 };
  motion: { fast: 150; base: 200; drawer: 250; bg: 400; easingStandard: [number, number, number, number] };
  minTouch: 44;
}
// Giao diện = 'system' → useColorScheme(); đổi áp dụng ngay qua context, không cần khởi động lại (R-28 AC).
```

---

## 11. Danh sách lệch / đề xuất (trạng thái duyệt)

1. **ĐX-a11y, đã duyệt 2026-11-29:** quầng nắng (dark, `sun`) alpha 0.45 → 0.20; chữ phụ trên nền thời tiết `#C7D5E6` → `#DCE6F2`.
2. **ĐX-a11y, đã duyệt 2026-11-29:** link trên nền thời tiết (light) `#0A6E92` → `#085A78`.
3. **ĐX-a11y, đã duyệt 2026-11-29:** viền ô nhập `#3A5674` → `#56718F` (dark), light `#7189A3`.
4. **Duyệt:** thêm nền thứ 4 `overcast` (dark + light). **ĐX** (chưa duyệt riêng): gradient sáng `rain` / `night` / `overcast`; toạ độ quầng sáng thống nhất y = 139.
5. **ĐX** màu light cho các màn ngoài Home (suy ra theo bảng role), AQI mức 4–5, màu `danger` cho cảnh báo nguy hiểm.
6. **ĐX** motion, elevation light, skeleton, bottom sheet, focus ring.
7. **Duyệt:** font hệ thống (Roboto + fallback Noto), `react-native-svg`, `@react-native-community/datetimepicker`, `lucide-react-native` (OQ-D9, OQ-D10).
