# Spec Update — 2026-12-02 first-purchase-per-install
**spec_version:** 1.5.0 → 1.5.1 (PATCH)
**Trigger:** bug-fix (CR-011) + làm rõ requirement
**Requirements:** LÀM RÕ R-07 (`firstPurchase` theo INSTALL: `true` chỉ khi install chưa từng có sự kiện `verify` của token khác; replay/restore/resubscribe → `false`; giới hạn: install mới mua token mới vẫn `true`) và R-46 (`Aj_Purchase` chỉ lần mua đầu của install). Không đổi shape response `/v1/billing/verify`; không migration. Decision #60.
**Ảnh hưởng:** backend `billing/verify.rs` (+tests), `docs/API_SPEC.md` §4B; client L9-A1 nối `trackPurchase` theo nghĩa mới.
