# Spec Update — 2026-12-03 l9-gap-decisions
**spec_version:** 1.5.1 → 1.5.2 (PATCH)
**Trigger:** user chốt gap L9 (decision #61) — làm rõ requirement, không đổi hành vi đã test
**Requirements:** LÀM RÕ R-43 (`SettingRow` + `OptionSheet` miễn trừ, thuộc `noInterstitial`) và R-50 (reconcile "mỗi lần mở" trừ cửa sổ backoff sau lỗi tạm). Không đổi API, không migration.
**Ảnh hưởng:** không đổi code; test-scope không đổi (scope v8). Phụ đề paywall (O-2) và consentOpen (O-4) là việc code/copy riêng, chưa làm.
