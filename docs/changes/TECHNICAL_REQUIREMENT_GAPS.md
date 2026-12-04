# Sổ Gap · Open Question · Quyết định chờ user

> Nguồn sự thật cho mọi gap/OQ còn mở hoặc vừa đóng. Quy tắc trình bày: `CLAUDE.md` § "Gap · Open Question · Câu hỏi cho user".
> Cập nhật lần cuối: 2026-12-03 (user chốt O-2..O-5, decision #61). Báo cáo gốc:
> `.context/review-reports/build-weather-app-layer-9-spec-validation.md` (G-01…G-11) và
> `…-spec-validation-addendum.md` (N-1…N-10).
> Mỗi mục: **Là gì · Bằng chứng · Hậu quả nếu bỏ qua · Phương án · Khuyến nghị · Trạng thái/chủ**.

---

## A. Cần user quyết (mở)

### O-1. Màn paywall có cần link Điều khoản / Quyền riêng tư không (G-10, OQ#6)
- **Là gì:** màn mua gói (S7) hiện chỉ có dòng giải thích gia hạn tự động và cách huỷ. Chưa có link tới Điều khoản (Terms) và Chính sách quyền riêng tư (Privacy). URL thật chưa tồn tại.
- **Bằng chứng:** `SPECIFICATIONS.md:142` (URL Terms/Privacy `[cần xác nhận]`, OQ#6); `SPECIFICATIONS.md:146` (R-24 không yêu cầu link ở paywall, link nằm ở Cài đặt); `layer-10-task-01.md` (hàng Điều khoản & Quyền riêng tư ở Cài đặt).
- **Hậu quả nếu bỏ qua:** không vi phạm spec hiện tại. Rủi ro là Google Play có thể yêu cầu người dùng thấy điều khoản trước khi mua; điều này **chưa được xác minh** với policy hiện hành. Nếu bị từ chối lúc review, phải thêm gấp trước khi phát hành.
- **Phương án:**
  - **A. Giữ nguyên, chỉ để link ở Cài đặt.** Ưu: không tốn việc, đúng spec. Nhược: rủi ro policy chưa kiểm.
  - **B. Thêm link vào S7 qua change request, dùng env `EXPO_PUBLIC_*` cho URL.** Ưu: chắc về policy. Nhược: cần có URL thật (OQ#6) và một change request (spec + design + 9 locale).
  - **C. Kiểm policy Play trước, rồi chọn A hoặc B.** Ưu: quyết định có căn cứ. Nhược: tốn 1 lượt tra cứu, bạn hoặc tôi làm.
- **Khuyến nghị:** C, rồi nhiều khả năng B khi OQ#6 có URL. Tôi không bịa URL.
- **Trạng thái:** mở, chờ user. Chủ nếu chọn B: change request mới.

### O-2. Câu phụ đề trên paywall có bị đọc thành "hứa không quảng cáo" không (G-08)
- **Là gì:** phụ đề ở 9 ngôn ngữ nói ý "không gian cho dự báo, không phải cho quảng cáo" (lấy nguyên văn từ design-spec S7). R-24 cấm hứa "unlimited" hoặc "no ads". Dòng lợi ích bên dưới đã nêu cụ thể "không banner và quảng cáo xen kẽ".
- **Bằng chứng:** `locales/*/paywall.json` (key subtitle); `SPECIFICATIONS.md:19` (app chỉ có banner và interstitial; rewarded/native/app-open ngoài phạm vi); addendum G-08.
- **Hậu quả nếu bỏ qua:** hôm nay câu này đúng vì VIP gỡ cả banner lẫn interstitial. Nếu sau này thêm một định dạng quảng cáo khác mà không đổi câu, nó thành lời hứa sai. Test hiện chỉ khoá từ cấm, không bắt được ý nghĩa tương đương.
- **Phương án:**
  - **A. Giữ nguyên** + copy owner xác nhận. Ưu: không đổi gì. Nhược: dựa vào việc không ai thêm định dạng mới.
  - **B. Đổi sang câu trung tính** (ví dụ "Dành chỗ cho dự báo, không phải cho banner") ở 9 ngôn ngữ + sửa design-spec. Ưu: không thể bị đọc thành "không quảng cáo". Nhược: sửa 9 file + dịch lại.
  - **C. Bỏ phụ đề.** Ưu: hết rủi ro. Nhược: mất một dòng thiết kế đã duyệt.
- **Khuyến nghị:** B nếu bạn muốn an toàn pháp lý, A nếu chấp nhận rủi ro nhỏ. Đây là quyết định về nội dung nên cần bạn hoặc người phụ trách copy.
- **Trạng thái:** ĐÃ CHỐT 2026-12-03 — phương án **B** (decision #61). Việc thực hiện (9 locale `paywall.json` + design-spec S7 + test ban-list) CHƯA làm, chủ: task mới sau L9 (cần user cho phép chạy). Phần overline "GÓI KHÔNG QUẢNG CÁO" đã đổi sang "PREMIUM" (đã đóng).

### O-3. Các hàng Cài đặt có phải kích hoạt quảng cáo xen kẽ không (R-43)
- **Là gì:** R-43 nói: sau 3 lần đóng paywall không mua, "mọi nút" kích hoạt quảng cáo (trừ danh sách nút miễn trừ). Hiện các hàng trong Cài đặt (`SettingRow`) và các hàng chọn tuỳ chọn (OptionSheet: đơn vị, giao diện, ngôn ngữ) không đi qua cơ chế này, nên không bao giờ kích hoạt quảng cáo.
- **Bằng chứng:** `SPECIFICATIONS.md:208` (R-43); `useInterstitialTriggers.ts`, `ui/TapGate.tsx`; addendum "Đánh giá quyết định dispatcher".
- **Hậu quả nếu bỏ qua:** người dùng ads-mode thấy **ít** quảng cáo hơn spec (không hại người dùng, chỉ giảm doanh thu). Nhưng R-43 là tài liệu intent: tôi không được tự hạ nó cho khớp code.
- **Phương án:**
  - **A. Ghi decision: chấp nhận miễn trừ** (các hàng thuộc danh sách `noInterstitial` hoặc là chọn tuỳ chọn). Ưu: giữ UX Cài đặt sạch, không tốn việc. Nhược: sửa chữ R-43 cho khớp; cần bạn duyệt.
  - **B. Bọc TapGate cho các hàng còn lại** để đúng chữ R-43. Ưu: đúng spec. Nhược: quảng cáo hiện khi đổi cài đặt (trải nghiệm xấu), cần sửa `SettingRow`, `OptionSheet`.
  - **C. Làm B cho hàng hành động (Điều khoản, v.v.), A cho hàng chọn tuỳ chọn.** Ưu: cân bằng. Nhược: quy tắc phức tạp hơn.
- **Khuyến nghị:** A, vì nó khớp ý đồ danh sách `noInterstitial` và không làm xấu UX.
- **Trạng thái:** ĐÃ ĐÓNG 2026-12-03 — phương án **A** (decision #61); R-43 trong SPECIFICATIONS 1.5.2 đã ghi miễn trừ.

### O-4. Banner có cần thu lại khi mở lại màn consent / ad-privacy sau khi app đã chạy (N-10)
- **Là gì:** `BannerHost` đang đặt cứng `consentOpen: false`, vì consent chỉ chạy lúc khởi động khi banner chưa gắn. Nếu người dùng mở lại "Ad privacy choices" ở Cài đặt (chỉ vùng GDPR), form consent hiện ra mà banner vẫn nằm đó.
- **Bằng chứng:** `BannerHost.tsx:94`; `SPECIFICATIONS.md` R-41 (banner collapse khi consent).
- **Hậu quả nếu bỏ qua:** chỉ ảnh hưởng người dùng vùng GDPR mở lại form. Banner có thể chồng lên form consent. Tác động thấp.
- **Phương án:**
  - **A. Chấp nhận residual** và ghi sổ. Ưu: không tốn việc. Nhược: lỗi nhỏ còn đó.
  - **B. Giao L10-A1:** khi mở lại consent từ Cài đặt, bật `consentOpen` qua `setInterstitialFlags` và cho `BannerHost` đọc. Ưu: đúng R-41. Nhược: thêm AC và file vào L10-A1.
  - **C. Dùng `uiStore`** (đã có `sheetOpen`) thêm `consentOpen`. Ưu: một nguồn cờ chung. Nhược: chạm shared store.
- **Khuyến nghị:** B, vì L10-A1 đã sở hữu hàng Ad privacy.
- **Trạng thái:** ĐÃ CHỐT 2026-12-03 — phương án **B** (decision #61), chủ `layer-10-task-01.md` (đã thêm AC). Chưa làm code.

### O-5. Sàn backoff 60 giây của client và câu "reconcile mỗi lần mở" của R-50 (N-7)
- **Là gì:** R-50 viết "reconcile mỗi lần mở". Decision #58 yêu cầu client retry có backoff. Task 06 đặt sàn 60 giây sau lỗi (nhân đôi tới 15 phút). Nên mở app trong vòng 60 giây sau một lần lỗi sẽ bỏ qua reconcile (kể cả làm mới VIP).
- **Bằng chứng:** `reconcile.ts:7-8,29-32,41,50,68-73`; `.context/decisions.md:350`; spec-validator addendum kiểm đặc biệt mục 3.
- **Hậu quả nếu bỏ qua:** không mâu thuẫn thật (decision #58 cho phép), nhưng chữ R-50 và code lệch nhau. Người đọc sau này có thể coi là bug. Có một lỗ hổng phụ: nếu đồng hồ máy chỉnh lùi, backoff bị đóng băng (đã ghi vào L11-01).
- **Phương án:**
  - **A. Thêm 1 dòng làm rõ vào decision #58 và R-50** ("mỗi lần mở, trừ khi đang trong cửa sổ backoff sau lỗi"). Ưu: hết lệch, rẻ. Nhược: sửa intent doc, cần bạn duyệt.
  - **B. Bỏ sàn khi mở app** (chỉ giữ backoff cho foreground). Ưu: đúng chữ R-50. Nhược: dễ chạm trần 10 request/phút của backend khi người dùng mở app liên tục lúc backend lỗi.
  - **C. Giữ nguyên, không ghi.** Ưu: không tốn việc. Nhược: lệch tài liệu kéo dài.
- **Khuyến nghị:** A.
- **Trạng thái:** ĐÃ ĐÓNG 2026-12-03 — phương án **A**: R-50 (spec 1.5.2) + decision #61 đã làm rõ. Lỗ hổng đồng hồ lùi vẫn là AC của `layer-11-task-01`.

---

## B. Đã có chủ, chưa làm (việc "nối dây" ở Layer 10 và 11)

Điểm chung: các thành phần của Layer 9 đã viết và đã review, nhưng **chưa gắn vào app**. Kết quả: build APK hôm nay **chưa hiện quảng cáo và chưa mua được gói**.

| # | Việc | Hậu quả nếu thiếu | Chủ và AC |
|---|---|---|---|
| B-1 | Gắn `BannerHost` thay `BannerSlot` ở root (G-05); gắn hook `useInterstitialTriggers` (G-04) | Không có banner; interstitial không bao giờ hiện | `layer-10-task-02.md` |
| B-2 | Gọi `startAds()` và `startAdRevenueTracking` cho **cả banner lẫn interstitial** (G-03a) | MAX không khởi tạo; R-46 không gửi doanh thu | `layer-10-task-02.md` |
| B-3 | Kết nối billing + gọi `reconcileOnAppOpen/Foreground` (phần nối của G-01) | Người đã mua nhưng chưa có VIP không tự phục hồi | `layer-11-task-01.md` |
| B-4 | Đặt `startupPaywallComplete` đúng lúc (N-2) | Interstitial bị chặn mãi | `layer-11-task-01.md` (chủ duy nhất) |
| B-5 | Kiểm đệm đáy bị cộng đôi ở `LocationsScreen`, `HourlyDetailScreen` (N-1) | Khoảng trống thừa ở đáy 2 màn | `layer-10-task-02.md` (đã thêm Files) |
| B-6 | Chỗ điều hướng tới `/paywall` phải kiểm `isBillingConfigured` (N-4) | Billing tắt: màn nháy trắng rồi quay lại | `layer-10-task-01.md` |
| B-7 | Gọi `useVipStore.refresh()` lúc khởi động và khi foreground (N-6) | VIP không cập nhật | `layer-10-task-02.md` |
| B-8 | Kiểm thật trên thiết bị: banner/interstitial test, `ad_impression` trong DebugView; mua/restore/huỷ với Play license tester | Chưa có bằng chứng chạy thật | `layer-10-task-02.md`, `layer-11-task-01.md` |

- **Phương án chung cho nhóm B:**
  - **A. Giữ kế hoạch:** làm đúng L10 rồi L11. Ưu: đúng thứ tự, review từng layer. Nhược: chưa thử quảng cáo thật trên APK cho tới hết L10.
  - **B. Mở sớm riêng phần ads của L10-B1** (B-1, B-2, B-7 + AC máy thật), để build APK thử quảng cáo. Ưu: có bằng chứng chạy thật sớm. Nhược: phải build thêm lần nữa cho L11.
  - **C. Mở L10 và L11 liền nhau rồi build một lần.** Ưu: một APK chứa cả quảng cáo và mua. Nhược: layer lớn, review lâu.
- **Khuyến nghị:** B nếu bạn cần thử quảng cáo ngay; còn không thì A.
- **Trạng thái:** có chủ, chờ bạn chọn thứ tự.

---

## C. Gap đã đóng (có bằng chứng)

| Gap | Nội dung | Bằng chứng đóng |
|---|---|---|
| G-01 | Luồng mua/restore không gọi được | `billingSdk.ts` (mua + finish idempotent), `purchasePort.ts`, `billingRuntime.ts`, `app/paywall.tsx`; task 06 STRICT PASS |
| G-02 | Chưa có bộ đếm "3 lần đóng paywall" | `ads/dismissals.ts`; task 07 STRICT PASS round 2 |
| G-03b | Banner không có đường doanh thu | `BannerHost.tsx` → `dispatchAdEvent`; task 07 |
| G-04 | `canOpenPaywall` hard-code `true`, `paywallOpen` | `useInterstitialTriggers.ts`; task 07 (phần mount: xem B-1) |
| G-06 | Đóng paywall / Back / notify chạy sai thời điểm | `app/paywall.tsx` một đường đóng; trigger hoãn tới lần đổi route; task 06+07 |
| G-07 | Banner hiện dưới paywall | `BannerHost.tsx` theo `pathname`; task 07 |
| G-08 (phần overline) | "GÓI KHÔNG QUẢNG CÁO" tương đương "no ads" | `design-spec.md:477,590` → "PREMIUM"; phụ đề: xem O-2 |
| G-09 | Client chưa có backoff retry (decision #58) | `reconcile.ts` sàn 60 s tới 15 phút; task 06 |
| G-11 | Các MINOR nhỏ | `trackPurchaseSafely`, `awaiting-price`, kiểm chiều cao banner, test nút Menu; xem mục D cho phần còn lại |
| OQ#5 | Giá và trial | **Đã chốt từ trước** (decision #57): ID từ env, giá/trial do Play Console. Các tin nhắn trước của tôi ghi nhầm là còn mở. |

---

## D. Residual kỹ thuật (MINOR, không chặn commit)

- **Là gì:** các lỗi nhỏ reviewer ghi nhận ở task 01–07 và chưa sửa.
- **Danh sách và chủ:**
  - Billing (review task 06): m1 listener Play không được gỡ khi hết timeout 5 phút của Play sheet; m2 hai lần mua đồng thời chỉ bị chặn bằng trạng thái UI; m3 thiếu test cho timeout; m4 đồng hồ chỉnh lùi làm backoff đóng băng; m5 `applyVerifiedVip` chưa timeout; m6 màn trắng 1 frame khi billing off; m7 setState sau await chưa kiểm mounted; m8 cảnh báo `act` trong test → **đã ghi thành AC của `layer-11-task-01.md`**.
  - Ads (review task 07): MINOR-A `sessionDelta` chưa xoá sau lần đọc thành công; MINOR-B test reset VIP chưa bắt được hồi quy; MINOR-C test chưa kiểm giá trị ghi lại storage → **đã ghi vào `layer-11-task-01.md`**.
  - Khác: `revenue.ts` dùng `Set` ở cấp module nên Fast Refresh có thể đăng ký trùng (chỉ dev); `canOpenPaywall` đang dùng `onboardingDone` thay cho trạng thái `launchState = ready` vì chưa có store (xem lại ở L10/L11); gói Play ở trạng thái `suspended` có thể chặn mua mới (chưa xác minh); `refreshVip` nuốt lỗi `/v1/me` nên lỗi đó vẫn tính là lần chạy sạch; nếu lần đọc storage đầu tiên lúc khởi động lỗi thì dismissal của phiên đó không được lưu (store không nằm trong danh sách retry).
- **Hậu quả nếu bỏ qua:** đa số là lỗi hiếm hoặc chỉ dev. Đáng ngại nhất là m1 và MINOR-A (đếm đôi nếu sau này thêm retry).
- **Phương án:** **A.** Sửa tất cả ngay trong một task nhỏ trước khi commit L9 (cần review lại). **B.** Làm ở `layer-11-task-01` trước khi kiểm máy thật (đã ghi). **C.** Chấp nhận mục dev-only.
- **Khuyến nghị:** B cho billing và ads, C cho mục dev-only.
- **Trạng thái:** có chủ (`layer-11-task-01`).

---

## E. Residual backend (từ CR-010 và CR-011)

- **Là gì:** các rủi ro backend đã ghi từ hai change request gần nhất, chưa sửa.
- **Bằng chứng:** `.context/progress.json` (bugs CR-010, CR-011, trường `residualRisk`).
- **Danh sách:**
  - `me.rs:71` gọi `upsert_install` không khoá: `/v1/me` đầu tiên chạy đồng thời với verify đầu tiên của install mới có thể trả 503.
  - `verify.rs` dài 306 dòng (vượt 300); bảng `billing_events` chưa có index `install_id` (cần migration).
  - Trần IP của `/v1/billing/verify` là 300/phút (~432 nghìn lời gọi rác/ngày/IP); sau reverse proxy mọi user chung IP (gate deploy L14-T04).
  - Backoff và single-flight chỉ theo từng process; token ngoài bảng backoff (trần 4096) vẫn re-query mỗi request.
  - Log CI job `api` trên dev để xác nhận test có Postgres chưa được xem.
- **Hậu quả nếu bỏ qua:** race hiếm ở lần mở đầu; rủi ro lạm dụng và chi phí khi lên production.
- **Phương án:** **A.** Một change request riêng cho cả nhóm (migration + race + giới hạn IP). **B.** Gắn vào L14 (gate deploy). **C.** Chấp nhận tới khi có traffic thật.
- **Khuyến nghị:** A cho `me.rs` race và index; B cho trần IP vì phụ thuộc kiến trúc deploy.
- **Trạng thái:** mở, chưa có chủ. Chờ user chọn.

---

## F. Open Questions của spec (trạng thái theo `SPECIFICATIONS.md` §9)

| OQ | Nội dung | Trạng thái | Ảnh hưởng hiện tại |
|---|---|---|---|
| #1 | Tên app + package | Đã chốt (decision #53). Còn chờ `google-services.json` cho package này | Firebase/Crashlytics chưa chạy thật |
| #2 | Nơi deploy backend | Mở | Chặn bước DevOps; trần IP (mục E) phụ thuộc |
| #3 | OWM One Call 3.0 + quota Air Pollution | Mở theo spec (CR-009 đã kiểm OWM thật chạy với key hiện có) | Cần xác nhận quota trước khi phát hành |
| #4 | Bản địa hoá tên thành phố | Mở | Chưa chặn |
| #5 | Giá, trial | **Đã chốt** (decision #57) | Không còn |
| #6 | Copy GDPR, URL Privacy/Terms | Mở | Xem O-1; chặn mục Điều khoản ở Cài đặt khi phát hành |
| #7 | Điều kiện cảnh báo mưa, nội dung tóm tắt | Mở, "không chặn" (user 2026-11-30) | Chặn Phase 5 |
| #8 | Token Play gắn install khác | Đã chốt (decision #52) | Không còn |
| #9 | RTDN hay re-query | Đã chốt: re-query (decision #52) | Không còn |

Với mỗi OQ còn mở, phương án chung: **A.** User quyết và cung cấp dữ liệu; **B.** Tôi đề xuất giá trị mặc định và đánh dấu "giả định" rõ ràng để làm tiếp (chỉ khi user cho phép); **C.** Hoãn sang layer cần nó. Khuyến nghị: C với #4, #7; A với #1, #2, #3, #6 vì chỉ user có dữ liệu.

## L10 (2026-12-03) — việc nối dây đã làm

| # | Việc | Trạng thái / bằng chứng |
|---|---|---|
| B-1 | `BannerHost` thay `BannerSlot` ở root; mount `useInterstitialTriggers` | ĐÃ ĐÓNG — `app/_layout.tsx`, `startup/startupSequence.test.ts`; L10-B1 PASS r2 |
| B-2 | `startAds()` + `startAdRevenueTracking` cho banner và interstitial | ĐÃ ĐÓNG — `startup/startupSequence.ts` |
| B-5 | Đệm đáy cộng đôi ở LocationsScreen/HourlyDetailScreen | ĐÃ ĐÓNG — bỏ edge bottom; chưa kiểm thiết bị |
| B-6 | Chỗ điều hướng tới `/paywall` kiểm `isBillingConfigured` | ĐÃ ĐÓNG — `PlanStatus.tsx` (`useBillingEntry`); L10-A1 PASS r1 |
| B-7 | `useVipStore.refresh()` lúc khởi động + foreground | ĐÃ ĐÓNG — `startupSequence.ts` |
| O-4 | consentOpen khi mở lại Ad privacy | ĐÃ ĐÓNG — `uiStore.consentOpen` + `BannerHost` |
| B-3, B-4 | reconcile + `startupPaywallComplete` | CÒN — `layer-11-task-01` (chủ duy nhất); interstitial fail-closed tới lúc đó |
| B-8 | Kiểm thiết bị thật | CÒN — user chạy dev build (banner, DebugView, mua/restore) |

## L11 (2026-12-03) — việc nối dây billing đã làm

| # | Việc | Trạng thái / bằng chứng |
|---|---|---|
| B-3 | Kết nối billing + `reconcileOnAppOpen/Foreground` | ĐÃ ĐÓNG — `startup/startupSequence.ts` (connect+giá ≤15 s, reconcile ≤15 s, foreground), test `startupSequence.test.ts`; L11-A1 PASS r1 (STRICT) |
| B-4 | `startupPaywallComplete` đúng lúc (N-2/G-04) | ĐÃ ĐÓNG — set trong `finally` sau khi push `/paywall` hoặc bỏ qua, không chờ đóng paywall; chặn vĩnh viễn không xảy ra (tối đa ~60 s) |
| — | Paywall khi về từ nền ≥ 10 s | ĐÃ ĐÓNG — `premium/usePaywallTriggers.ts` (+test) |
| — | Follow-up review L9 task 06/07: m1 m2 m3 m4 m5 m7 | ĐÃ ĐÓNG — billingSdk/purchasePort/reconcile/paywall.tsx + test |
| — | Push client (R-61) | ĐÃ ĐÓNG — `src/push/push.ts` (+test); L11-B1 PASS r1; native path chưa chạy thiết bị |
| — | FCM HTTP v1 sender (R-09) | ĐÃ ĐÓNG — `crates/api/src/notify/fcm.rs`, `tests/fcm_sender.rs`; L11-B2 PASS r1 (STRICT) |
| B-8 | Kiểm thiết bị thật | CÒN — mua/restore bằng Play license tester do user chạy; phần ads hoãn |
| ADS-DEFERRED | Never-when/VIP-no-ads integration (R-44), MINOR-A dismissals, flake `dismissals.test` (rò `retryStorageRead`), AC manual MAX/DebugView, đệm banner | HOÃN theo chỉ đạo user 2026-12-03 (chưa test được ads) |
| D1 | Khoá RSA test-only inline trong `tests/fcm_sender.rs:16-44`, repo `dev` công khai | MỞ — chờ user chọn (a) giữ / (b) ghép header bằng `concat!` (khuyến nghị) / (c) dev-dep `rsa` / (d) fixture + allowlist |
| L12-01 | Backend `/v1/push` phải trả JSON `{}` (không 204) | CHỦ: layer-12-task-01 — `api/client.ts:63-64` ném lỗi khi 2xx body rỗng |
| L12/13 | Task dùng `FcmSender`: 404 trơn → `InvalidToken` | ĐÃ ĐÓNG — cùng mục L13-d (`notify/fcm.rs`, task L13-01 PASS r2) |
| D1-bis | Khoá RSA test-only (cùng khoá với D1) được lặp thêm ở `crates/api/tests/notify_cron.rs` | MỞ — cùng chủ và phương án với D1 |
| R-60 | `SPECIFICATIONS.md` R-60 chưa ghi chi tiết Decision 63 (hỏi một lần sau paywall; máy đã cấp sẵn quyền → hộp xác nhận của app) | HOÃN — cập nhật khi chạy spec-publish cuối build |

### B-8a (2026-12-03) — Không tải được giá gói trên máy thật
- **Là gì:** paywall không lấy được giá, nút mua không dùng được.
- **Bằng chứng:** logcat `BillingClient: queryProductDetailsAsync failed, Response code: 2` (`react-native-iap` `query-product`); cùng giây `Finsky: getToken() -> BAD_AUTHENTICATION … User needs to (re)enter credentials`, `UNAUTHENTICATED`.
- **Nguyên nhân gốc:** Play Store trên máy test hết phiên đăng nhập Google; lỗi nằm ở thiết bị, không ở code. Chưa có request nào tới backend.
- **Việc kế tiếp:** (1) đăng nhập lại Google trong Play Store; (2) thay `EXPO_PUBLIC_SUB_WEEKLY_ID` / `EXPO_PUBLIC_SUB_YEARLY_ID` trong `apps/mobile/.env.local` (đang là `weeklyid`/`yearlyid`) bằng ID đăng ký thật trên Play Console; (3) tài khoản test phải là license tester và app package `app.liveweather.android` phải có trên Play Console (ít nhất internal testing).
- **Trạng thái:** mở, chủ: user (thiết bị + Play Console).

### B-8b (2026-12-03) — Hoãn kiểm luồng mua gói tới khi có Play Console
- **Quyết định user:** chưa có Play Console → tạm bỏ qua kiểm mua/restore trên máy thật, giống ads.
- **Giữ nguyên:** code billing/paywall/reconcile/backend verify đã PASS review + test; không mở việc mới cho billing.
- **Chờ:** Play Console (package `app.liveweather.android`, 2 gói đăng ký Active, license tester) + ID gói thật trong `apps/mobile/.env.local`; xem B-8a. Layer 14 (AAB, store listing) cũng chờ Play Console.

## L12 (2026-12-03) — việc chuyển sang Layer 13 và trước release

| # | Việc | Chủ / trạng thái |
|---|---|---|
| L12-01 | Backend `/v1/push` trả JSON 200 `{"ok":true}` (không 204) | ĐÃ ĐÓNG — `push_routes.rs` + test; L12-B1 PASS r1 (STRICT) |
| L13-a | `usePushSync`/`enablePush` phải truyền `lang` ĐÃ resolve (setting mặc định `'auto'` làm backend trả 400 `invalid_params`) | ĐÃ ĐÓNG — `push/usePushSync.ts` gửi lang đã resolve + test; task 02 PASS r4 |
| L13-b | Cron L13: `tz` chỉ kiểm định dạng ở `/v1/push` → tên IANA lạ phải bị bỏ qua, không làm hỏng cả lượt gửi (select.rs đã bỏ qua thiết bị) | ĐÃ ĐÓNG — `notify/cron.rs`, `select.rs` + test; task 01 PASS r2 (STRICT) |
| L13-c | Tóm tắt hàng ngày: giới hạn N phút sau `summary_time`, tránh gửi "tóm tắt hôm nay" lúc 23:00 cho máy đăng ký muộn | ĐÃ ĐÓNG — `SUMMARY_WINDOW_MINUTES = 30` + test biên; task 01 PASS r2 |
| L13-d | Task xoá đăng ký FCM: 404 trơn → `InvalidToken`; giới hạn số đăng ký xoá mỗi lô | ĐÃ ĐÓNG — chỉ `UNREGISTERED` xoá token, trần 100/lượt + test; task 01 PASS r2 |
| L13-e | `sent_alert_keys` tăng không giới hạn → dọn khoá cũ | ĐÃ ĐÓNG — giữ 50 khoá mới nhất + test ghi liên tiếp (DB thật); task 01 PASS r2 |
| L13-f | Quyền thông báo chỉ đọc lúc mount ở màn Cài đặt → đọc lại khi AppState về `active` | ĐÃ ĐÓNG — đọc lại quyền khi AppState active + test; task 02 PASS r4 |
| PRE-REL-a | `sqlx migrate run --source crates/api/migrations` trên DB dev trước khi promote (đã verify bằng psql, chưa có sqlx CLI) | MỞ — user/DevOps trước release |
| PRE-REL-b | `/v1/push` chưa có rate limit: mỗi PUT với UUID mới tạo 1 hàng `installs` + 1 hàng `push_subscriptions` | MỞ — hoãn, không chặn chạy (nằm trong API_SPEC.md:601) |
| ASSUMP | OQ#7 chốt theo GIẢ ĐỊNH (Decision 62); cửa sổ hourly `[now, now+2h)` bỏ mốc giờ hiện tại là giả định | ghi nhận; đổi bằng hằng số trong `select.rs` |

### L13-g (2026-12-03) — Lần mở đầu không hỏi quyền thông báo (R-60 step 4) · mức MED
- **Là gì:** thông báo mặc định đang tắt, nên ở lần mở app đầu tiên app không hỏi quyền thông báo; chỉ hỏi khi người dùng tự bật trong Cài đặt.
- **Bằng chứng:** `SPECIFICATIONS.md:243` ("chỉ khi user đã bật thông báo / lần đầu"); `apps/mobile/src/features/settings/schema.ts:74` (`notificationsEnabled: false`); review `.context/review-reports/build-weather-app-layer-13-task-02-round-1-review.md` (M2).
- **Hậu quả nếu bỏ qua:** phần lớn người dùng mới không bao giờ nhận thông báo nếu không tự vào Cài đặt.
- **Phương án:** (a) giữ nguyên code, ghi nhận cách hiểu "chỉ hỏi khi bật" — không tốn thêm việc, ít người bật thông báo; (b) hỏi quyền ở lần mở đầu sau paywall, cho phép thì bật thông báo và đăng ký — đúng chữ "lần đầu", cần thêm 1 cờ lưu "đã hỏi", task builder + review riêng; (c) hiện màn giới thiệu trước rồi mới hỏi — tỉ lệ đồng ý thường tốt hơn, tốn thêm UI + 9 locale + design.
- **Khuyến nghị:** (b) — đúng spec với chi phí nhỏ, không cần thêm màn mới.
- **Trạng thái và chủ:** ĐÃ ĐÓNG — decision #63; `startup/startupSequence.ts` + `push/push.ts` + test; task 02 PASS r4 (`build-weather-app-layer-13-task-02-round-4-review.md`). Chưa kiểm trên máy thật.

### SEC-01 (2026-12-03) — Khóa service account FCM bị công cụ review gửi ra dịch vụ ngoài · mức HIGH
- **Là gì:** file private key đặt tạm trong thư mục app đã bị `ocr review` đưa vào nội dung gửi tới LLM bên ngoài.
- **Bằng chứng:** đối chiếu cục bộ log phiên `ocr` với khóa thật (chi tiết trong run journal Layer 13, không export).
- **Hậu quả nếu bỏ qua:** ai có được khóa có thể thao tác trên project Firebase.
- **Phương án:** (a) thu hồi khóa, tạo khóa mới, cập nhật env backend — vài phút, hết rủi ro; (b) giữ khóa — không tốn việc nhưng rủi ro còn nguyên.
- **Khuyến nghị:** (a), làm ngay. Không đặt secret trong thư mục repo, kể cả file đã gitignore.
- **Trạng thái và chủ:** MỞ — user báo đã thay khóa 2026-12-03; env backend đã dùng khóa mới. Log cục bộ chứa khóa cũ đã xóa 2026-12-03. Còn: xác nhận khóa cũ đã xóa trên console; quy ước chạy lại `ocr`.

### L13-k (2026-12-03) — Thông báo đến lúc app đang mở thì không hiện · mức MED
- **Là gì:** push tới máy khi app đang ở tiền cảnh bị bỏ âm thầm; người dùng không thấy gì và tóm tắt hôm nay đã bị tính là đã gửi.
- **Bằng chứng:** logcat A515F 2026-12-03 `17:00:33.334 RNFirebaseMsgReceiver: broadcast received for message` khi `MainActivity` đang resumed (17:00:18 → 17:00:40); `push_subscriptions.last_summary_date = 2026-12-03`; app không có kênh thông báo nào sau đó; `ReactNativeFirebaseMessagingReceiver.java:60-63` (foreground chỉ phát event cho JS); `apps/mobile/src`, `apps/mobile/app` không có `onMessage` hay `setNotificationHandler`.
- **Hậu quả nếu bỏ qua:** ai mở app đúng lúc gửi sẽ mất thông báo đó (cảnh báo mưa, thời tiết xấu không gửi lại).
- **Phương án:** (a) app nghe `onMessage` (merged manifest: service của RNFB thắng service của expo, priority -1) rồi đăng thông báo cục bộ bằng `expo-notifications` + `setNotificationHandler` — sửa nhỏ, chỉ JS, không cần build lại; (b) hiện banner trong app — thêm UI và chuỗi 9 ngôn ngữ; (c) giữ nguyên, coi app đang mở là đã thấy thời tiết — không tốn công, mất cảnh báo.
- **Khuyến nghị:** (a).
- **Trạng thái và chủ:** ĐÃ ĐÓNG (code + unit test) — `apps/mobile/src/push/foreground.ts`, `apps/mobile/src/push/nativeSdks.ts`, `apps/mobile/app/_layout.tsx`, `apps/mobile/src/push/foreground.test.ts`; STRICT PASS (`.context/review-reports/bug-push-foreground-not-shown-phase-1-task-01-round-1-review.md`). Còn kiểm thủ công trên SM-A515F (banner tiền cảnh + không trùng nền).

### L13-l (2026-12-03) — Giờ tóm tắt chỉ chọn được theo bước 30 phút · mức MED
- **Là gì:** người dùng không đặt được giờ tuỳ ý (vd 07:15, 17:12), chỉ chọn trong danh sách cách nhau 30 phút.
- **Bằng chứng:** `features/settings/NotificationSettings.tsx:23-24,246-262` (`SUMMARY_TIME_STEP_MINUTES = 30`); trái `.context/design-spec.md:472` (hộp chọn giờ Android, `@react-native-community/datetimepicker`) và `tasks/weather-app/layer-12-task-03.md:23` (time picker); không có decision cho phép đổi. User báo 2026-12-03.
- **Hậu quả nếu bỏ qua:** người dùng không đặt được giờ mong muốn; khó thử thông báo trên máy.
- **Phương án:** (a) đổi sang hộp chọn giờ Android — đúng thiết kế, dependency đã khai trong `package.json`, backend nhận mọi `HH:mm`; (b) danh sách bước 5 phút — sửa một hằng, danh sách 288 mục khó cuộn; (c) giữ 30 phút và ghi decision.
- **Khuyến nghị:** (a).
- **Trạng thái và chủ:** ĐÃ ĐÓNG (code + unit test) — `apps/mobile/src/features/settings/NotificationSettings.tsx` (bỏ `SUMMARY_TIME_STEP_MINUTES`, dùng `@react-native-community/datetimepicker` `mode="time"`, `is24Hour` theo `timeFormat`, `sheetOpen` cho R-44), `apps/mobile/src/ui/useSheetOpenSignal.ts` (tách từ `OptionSheet.tsx`); NORMAL PASS (`.context/review-reports/bug-summary-time-picker-phase-1-task-01-round-1-review.md`). Còn kiểm thủ công trên SM-A515F (mở dialog, chọn phút lẻ, huỷ).

### L13-h (2026-12-03) — Nội dung thông báo đẩy chỉ có tiếng Anh · mức LOW
- **Là gì:** người dùng ngôn ngữ khác vẫn nhận thông báo tiếng Anh.
- **Bằng chứng:** `crates/api/src/notify/cron.rs` (`render`); review `build-weather-app-layer-13-task-01-round-1-review.md`. Spec không bắt buộc dịch nội dung push; R-61/R-23 có gửi `lang`.
- **Hậu quả nếu bỏ qua:** trải nghiệm lệch ngôn ngữ app; app vẫn chạy đúng chức năng.
- **Phương án:** (a) giữ tiếng Anh cho bản đầu — không tốn việc; (b) dịch 3 mẫu thông báo cho 9 ngôn ngữ ở backend — đồng bộ với app, tốn 1 task + soát bản dịch.
- **Khuyến nghị:** (a) trước, (b) trước khi phát hành.
- **Trạng thái và chủ:** MỞ — hoãn.

### L13-i (2026-12-03) — Nhiều instance backend sẽ gửi trùng thông báo · mức MED (trước deploy)
- **Là gì:** mỗi instance chạy cron riêng, không có khoá chung.
- **Bằng chứng:** review `build-weather-app-layer-13-task-01-round-1-review.md` (residual risk).
- **Hậu quả nếu bỏ qua:** chạy từ 2 instance trở lên thì người dùng nhận thông báo lặp.
- **Phương án:** (a) deploy đúng 1 instance — không tốn việc, không scale ngang; (b) `pg_try_advisory_lock` mỗi lượt — việc nhỏ, cho phép scale.
- **Khuyến nghị:** (b) trước khi scale; hiện chạy 1 instance.
- **Trạng thái và chủ:** MỞ — hoãn, gate deploy.

### L13-j (2026-12-03) — Lỗi nhỏ còn lại sau review Layer 13 · mức LOW (hoãn)
- **Là gì:** (1) token hỏng bị FCM trả lỗi vĩnh viễn khác `UNREGISTERED` thì cron gửi lại mãi; (2) panic hoặc DB/FCM chưa sẵn sàng lúc khởi động làm cron tắt tới khi restart; (3) hộp xác nhận thông báo bật đúng lúc app xuống nền thì đồng bộ push khoá tới hết phiên.
- **Bằng chứng:** report review task 01 r1/r2 (F5, F7, F8, N1), task 02 r4 (mi-r4-1).
- **Hậu quả nếu bỏ qua:** tốn lượt gọi FCM; mất thông báo tới khi khởi động lại backend hoặc app; không gửi trùng, không bật thông báo trái ý người dùng.
- **Phương án:** (a) hoãn tới khi kiểm trên máy thật — không tốn việc; (b) một task gom 3 mục — ít rủi ro vận hành hơn, tốn 1 lượt build + review.
- **Khuyến nghị:** (a) bây giờ, (b) trước khi deploy.
- **Trạng thái và chủ:** MỞ — hoãn.

### CR-014 task-03 (2026-12-04) — Reviewer subagent không chạy / không ghi report · mức HIGH (block review)
- **Là gì:** ở bước `reviewer` STRICT cho `feature-weather-photo-backdrop-glass` phase-1-task-03, subagent `reviewer` trả về **rỗng** và **không ghi report** `.context/review-reports/feature-weather-photo-backdrop-glass-phase-1-task-03-round-1-review.md`, đã thử **3 lần** (lần 3 scope hẹp nhất + đưa sẵn kết quả verify). Không phải lỗi code; verify đã xanh. Không thể hoàn tất review độc lập.
- **Bằng chứng:** journal `.context/runs/feature-weather-photo-backdrop-glass-phase-1-task-03.md` (step `reviewer` round 1, `loopSignal`, `architecture_review_needed`); `git status` không có file report mới; task `tasks/feature-weather-photo-backdrop-glass/phase-1-task-03.md` (AC `reviewer STRICT PASS` chưa tick). Verify session chính đã chạy thật: `pnpm --dir apps/mobile typecheck` PASS · `lint` PASS · `test` 63/63·1240/1240 PASS · `scripts/measure-backdrop-contrast.ps1` PASS exit 0. (Cùng môi trường subagent đã cắt `builder` 4 lần "maximum steps" — interrupted ≠ failed attempt.)
- **Hậu quả nếu bỏ qua:** **không có reviewer STRICT PASS** → theo CLAUDE.md **không commit/close-out** task-03; `spec-publisher` scopeVersion 11 + `progress.json` done + archive + commit staging bị chặn; close-out `feature-weather-photo-backdrop-glass` không thể đóng trung thực. Task-03 đã có code+test+evidence trên đĩa nhưng chưa được review độc lập.
- **Phương án:**
  - **A. Rerun reviewer** (matrix `reviewer/running` → rerun + dọn report dở; hoặc session mới `/resume-work feature/weather-photo-backdrop-glass`) — không đổi code; **ưu tiên thử trước**. Ưu: giải quyết không cần đổi kiến trúc. Nhược: có thể lại rỗng nếu giới hạn subagent/runtime.
  - **B. Reviewer khác / model reviewer khác tier** (`.context/project-config.md` `models.reviewer`, builder≠reviewer; hoặc review thủ công độc lập người). Ưu: đổi điểm kẹt. Nhược: cần cấu hình/người.
  - **C. Close-out có điều kiện tường minh user duyệt** ("bỏ reviewer STRICT, commit dù chưa có report reviewer") — ngoại lệ nổi rõ, ghi residual `reviewer not run`. Ưu: không kẹt. Nhược: **vi phạm non-negotiable không commit khi chưa reviewer PASS trừ khi user override rõ**; rủi ro đưa code chưa review lên `staging`.
- **Khuyến nghị:** **A** trước (không tăng attempt; interrupted≠failed); nếu vẫn rỗng → **B**; chỉ chọn **C** nếu user **duyệt rõ** việc bỏ reviewer + chấp nhận rủi ro, kèm residual. Không tự claim reviewer PASS.
- **Trạng thái và chủ:** **`architecture_review_needed` — MỞ, chờ user.** Không commit/push/close-out cho tới khi reviewer PASS hoặc user override rõ. Chủ: session chính + user.
