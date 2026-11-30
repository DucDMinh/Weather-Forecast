# Spec Update — 2026-11-30 r30-r31-banner-staleness
**spec_version:** 1.1.2 → 1.1.3 (PATCH)
**Trigger:** initial-build (spec delta giữa build — user duyệt tại checkpoint Layer 2, work item `start/weather-app`)
**Requirements:**
- SỬA: R-30 Weather client & offline — thêm nhánh lỗi server (429/5xx) + có cache → hiện cache + banner "Không thể cập nhật — dữ liệu lúc HH:MM" (en: "Couldn't update — data from HH:MM"), tách khỏi banner mất mạng "Ngoại tuyến — cập nhật lúc HH:MM". Không cache → giữ nguyên màn lỗi + "Thử lại".
- SỬA: R-31 Auto-refresh — "dữ liệu cũ hơn chu kỳ" tính theo `fetched_at` của server (giờ server lấy dữ liệu), kể cả bản `stale: true` → bản stale được thử lại sớm khi upstream hồi phục.
- Không thêm/xoá requirement.
**Lý do:** spec-validator L2 F2 (store phân biệt `offline` vs `error` nhưng AC cũ gộp mọi lỗi + cache → banner ngoại tuyến); reviewer L2-T07 MINOR-2 (bản stale reset mốc auto-refresh về lúc app nhận). Quyết định: `.context/decisions.md` #16 (banner lỗi server), #17 (độ cũ theo `fetched_at`). Decisions #18–#20 cùng checkpoint không đổi `SPECIFICATIONS.md` (design-spec / task-level).
**Ảnh hưởng:** `apps/mobile` — weather store + banner màn Home (layer-4-task-01), logic auto-refresh. Test: mất mạng + cache → banner ngoại tuyến; 429/5xx + cache → banner "Không thể cập nhật"; không cache → màn lỗi + "Thử lại"; bản `stale` có `fetched_at` cũ hơn chu kỳ → tự tải lại khi mở/quay lại app; chu kỳ "Tắt" → không tự tải.
**Scope sinh:** — (giữa initial build; `spec/test-scope/current.json` sinh ở bước 5h sau layer cuối, sẽ bao gồm R-30/R-31 cập nhật)
