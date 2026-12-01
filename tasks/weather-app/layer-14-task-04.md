# Task 04: IP client thật sau reverse proxy (trusted proxy / X-Forwarded-For) + gom IPv6 theo /64 cho trần IP

## Layer
14

## Lane
B

## Mapped from
- Follow-up reviewer layer-4-task-04 (MINOR-1, MINOR-2). Decision 39 (user 2026-12-01).

## Type
build (initial)

## Requirements
R-04 (rate limit), R-03 (quota upstream), decision #6, #20, #37

## OQ Gate
**OQ#2** (nơi deploy backend — quyết định có proxy/LB hay không và dải IP proxy)

## Description
Trần theo IP (layer-4-task-04) lấy IP từ TCP peer (`ConnectInfo`). Sau reverse proxy/LB mọi client chung IP của proxy → trần IP thành trần toàn cục. Thêm cấu hình danh sách proxy tin cậy: chỉ khi peer thuộc danh sách đó mới đọc IP client từ `X-Forwarded-For` (lấy địa chỉ phải-nhất không thuộc proxy tin cậy); peer ngoài danh sách → bỏ qua header (chống giả mạo). Gom IPv6 theo prefix /64 khi tính trần IP.

## Dependencies
- layer-4-task-04 (trần IP đã có)
- OQ#2 chốt nơi deploy

## Acceptance Criteria
- [ ] Env danh sách proxy tin cậy (tên chốt khi làm, vd `TRUSTED_PROXIES`, CIDR, mặc định rỗng = hành vi hiện tại) — test parse + giá trị sai bị từ chối
- [ ] Peer thuộc proxy tin cậy + có `X-Forwarded-For` → trần tính theo IP client; nhiều client sau cùng proxy không chung trần — test
- [ ] Peer KHÔNG thuộc proxy tin cậy gửi `X-Forwarded-For` giả → header bị bỏ qua, trần theo peer — test
- [ ] IPv6: các địa chỉ cùng /64 chung 1 bucket trần IP; IPv4 không đổi — test
- [ ] Ghi as-built `docs/API_SPEC.md` §3.3 (bỏ caveat proxy khi xong) + README backend env mới

## Verify
- `cargo fmt --all --check && cargo clippy -p weather-api --all-targets -- -D warnings` (api_lint)
- `cargo test -p weather-api` (phần cargo của test_command)

## DoD (Definition of Done)
- [ ] Code written (chỉ trong scope)
- [ ] Tests added + pass
- [ ] Check commands pass (theo `.context/project-config.md` — xem mục Verify)
- [ ] Reviewer độc lập PASS (STRICT — rate limit/security)
- [ ] committed (chỉ khi user duyệt)

## Files to Create/Modify
- `crates/api/src/ratelimit.rs`
- `crates/api/src/config.rs`
- `crates/api/tests/ratelimit.rs`
- `docs/API_SPEC.md`
- `crates/api/README.md`

## Notes
- Không trùng file với layer-14-task-01/02/03 (docs legal/store listing/RELEASE_CHECKLIST, app.config.ts/eas.json) → chạy song song được trong Layer 14.
- Nếu OQ#2 chốt deploy KHÔNG có proxy/LB → chỉ làm phần IPv6 /64, ghi rõ trong task.
- Có thể kéo lên sớm hơn nếu deploy staging sau proxy trước Layer 14.
