# Brainstorm log

> Ghi mỗi Q&A ngay khi nhận answer (`.agent/brainstorm.md` Phase 1).

## Phase 0 — Scan (2026-11-28)

- Không có `SPECIFICATIONS.md`, không có code app (chỉ `crates/core` + `crates/tools` = tooling template).
- Repo **chưa phải git repo**. `opencode-tools` chưa build.
- `.context/project-config.md` toàn placeholder.
- User chọn: **App mới ở repo này** → bỏ qua `/spec-init`, vào thẳng brainstorm.
- Docs: `docs/MONETIZATION_PLAYBOOK.md` (ads/paywall/currency playbook, **chứa key thật — private, không commit public**).

## Phase 1 — Clarify

### Q1. App là gì?
**A:** App xem thời tiết, **chỉ Android**.
- Quảng cáo theo `docs/MONETIZATION_PLAYBOOK.md`, nhưng **chỉ banner + video quảng cáo sau một khoảng thời gian** (không có GEM/currency vì app thời tiết không có gì để tiêu).
- Không đăng nhập/đăng ký.
- Hiển thị: ngày giờ, vị trí.
- Nhiệt độ hiện tại, cảm giác thực tế, dự báo theo giờ, theo ngày, tình trạng mây (mây dày, quang mây…).
- Chất lượng không khí, độ ẩm, UV, tầm nhìn, điểm sương, mây che phủ.
- Chu kỳ mặt trời, mặt trăng.
- Bản đồ gió, áp suất, hướng gió, tốc độ gió.
- Dự báo mưa.
- Chọn vị trí theo đất nước, thành phố.
- Cài đặt: bật/tắt thông báo; tự động làm mới theo giờ/ngày; 9 ngôn ngữ (`en, vi, id, hi, zh, ru, ja, pt, es` theo playbook §1.1); đơn vị nhiệt độ, định dạng giờ, định dạng ngày, lượng mưa, tốc độ gió, áp suất, tầm nhìn.

### Q2. Video quảng cáo hiển thị thế nào?
**A:** Interstitial (video) **chỉ ở điểm chuyển màn** (đổi màn, đổi vị trí, quay lại app từ nền) + gap tối thiểu giữa 2 lần (mặc định playbook `{INTERSTITIAL_GAP}` = 90 s). Không bật theo đồng hồ thuần (vi phạm policy AdMob/AppLovin).

### Q3. Có bán gói "bỏ quảng cáo" (Paywall/VIP) không?
**A:** **Có** — paywall + Google Play subscription (weekly/yearly theo playbook §6) → cần server verify giao dịch. Không có currency/GEM, check-in, wheel, rewarded (app không có core action tốn currency).

### Q4. Nguồn dữ liệu thời tiết?
**A:** **OpenWeatherMap One Call 3.0** (current/hourly/daily/alerts, AQI qua Air Pollution API, pha mặt trăng có sẵn trong daily, geocoding API, tile bản đồ gió/áp suất/mưa/mây). Free 1.000 call/ngày, vượt trả theo call.

### Q5. Bản đồ gió/áp suất dạng nào?
**A:** **Không bản đồ** — chỉ widget: la bàn hướng gió + tốc độ gió + áp suất (số/biểu đồ) tại vị trí đang chọn.

### Q6. Loại thông báo?
**A:** (1) **Tóm tắt hàng ngày** (giờ user chọn, mặc định 07:00); (2) **Cảnh báo mưa sắp tới** (mưa trong 1–2 h tới, check nền định kỳ); (3) **Cảnh báo thời tiết nguy hiểm** (từ `alerts` OWM One Call). Không có thông báo thường trực.

### Q7. Vị trí?
**A:** **GPS + nhiều vị trí lưu** — mặc định GPS (nếu cho phép); thêm vị trí bằng Quốc gia → Thành phố hoặc tìm tên; lưu danh sách, chuyển qua lại. Thông báo theo vị trí đang chọn.

### Q8. Lần đầu mở app?
**A:** **Ngắn gọn**: chọn ngôn ngữ (9) → xin quyền vị trí (hoặc chọn thành phố tay) → chọn °C/°F → vào app. Có banner trong onboarding. Không intro 4 slide, không câu hỏi profile, không native ad. Paywall lần đầu sau khi vào màn chính.

### Q9. Analytics?
**A:** **Adjust + Firebase** đúng playbook §5.6 (ad revenue → Firebase `ad_impression` + Adjust; `Aj_Purchase` lần mua đầu; Crashlytics). Cần `google-services.json` cho package mới (owner tạo).

### Q10. Kiến trúc tổng thể?
**A:** **Backend Rust, frontend React Native** (đổi so với stack Dioxus mặc định của template).
- Hệ quả: playbook vốn viết cho Expo/RN → dùng thẳng SDK RN của AppLovin MAX, Play Billing (IAP), Firebase, Adjust, UMP — bỏ rủi ro FFI Dioxus↔Kotlin, không cần spike banner-dưới-WebView.
- Backend Rust (Axum) giữ vai trò theo phương án A: proxy OWM có cache (giấu key, kiểm soát quota) + dữ liệu quốc gia/thành phố + verify subscription.
- Skill áp dụng: `rust-guidelines` cho backend; `rust-mobile-guidelines` (Dioxus) KHÔNG áp dụng cho app.

### Q11. React Native setup?
**A:** **Expo + dev build** (Expo SDK mới nhất, `expo prebuild` + config plugin AppLovin/Firebase/Adjust, TypeScript, build EAS hoặc local Gradle). Đúng playbook (`EXPO_PUBLIC_*`).

### Q12. Paywall tự mở khi nào?
**A:** **Đúng playbook §6.3** — lúc khởi động (startup step 3) + mỗi lần quay lại từ nền ≥ `{PAYWALL_RETURN_AFTER}` (10 s), không cooldown; giữ đủ danh sách "Never when" (external-activity, full-screen ad, VIP/unknown, billing off…). Interstitial khi return-from-background chỉ khi paywall không mở được (§5.4 #5).

### Q13. Quy tắc "Ads user"?
**A:** **Áp dụng đúng playbook §5.4 #6** — sau `{ADS_USER_DECLINES}` = 3 lần đóng paywall không mua → mọi nút (trừ `noInterstitial`) là trigger interstitial, gap `{ADS_USER_GAP}` = 30 s; lưu trên thiết bị, xoá khi VIP.

### Q14. Tự động làm mới?
**A:** **Chu kỳ cố định**: Tắt · 30 phút · 1 giờ · 3 giờ · 6 giờ · 12 giờ · 1 ngày (mặc định 1 giờ). Làm mới khi app mở + chạy nền theo chu kỳ (Android tối thiểu 15 phút).
- Quyết định kèm (default, không hỏi): chạy nền dùng **toạ độ GPS lần cuối lấy ở foreground** — KHÔNG xin `ACCESS_BACKGROUND_LOCATION` (Play hạn chế gắt).

### Q15. Tên app + Android package?
**A:** **Chưa có** → placeholder `{APP_NAME}` / `com.example.weather` (Open Question — phải chốt trước khi tạo Firebase app + Play Console).

### Q16. Backend deploy ở đâu?
**A:** **Chưa quyết** → backend portable bằng Dockerfile; chốt `deploy_platform` ở bước DevOps.

### Q17. Thông báo tạo ở đâu?
**A:** **Server push qua FCM** — backend cron 15–30', dùng cache theo toạ độ, gửi push. Server lưu FCM token + toạ độ làm tròn của vị trí đang chọn + giờ tóm tắt + loại thông báo bật → ghi Privacy Policy.
