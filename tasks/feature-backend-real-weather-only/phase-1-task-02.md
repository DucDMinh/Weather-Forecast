# Task 02: `pnpm dev` tự nạp `OWM_API_KEY` từ `.env.local` + cập nhật tài liệu chạy thật (CR-009)

## Type
feature (MODIFY) — tooling dev + doc; không đổi code backend/app.

## Classification / Risk
- Work item type: FEATURE · Change type: MODIFY (spec 1.4.0, decision #57)
- Scope: `scripts/dev.mjs` + tài liệu
- Review level expected: STRICT (xử lý secret: đọc key từ file, không được in ra log)
- Blast radius: cách khởi động dev local (`pnpm dev`, `dev:api`, `dev:client`). Không đụng `crates/api`, CI, Dockerfile (task 01).
- Doc impact: `README.md`, `docs/DEMO.md`, `crates/api/README.md`, `apps/mobile/README.md` (mục fixture/demo → chạy thật). `docs/API_SPEC.md`: no doc impact.
- Decision impact: decision #57 (đã ghi)

## Phase
1

## Yêu cầu (thiết kế đã chốt)
Hành vi backend sau task 01 (viết tài liệu theo đây): `OWM_API_KEY` bắt buộc, thiếu → server không khởi động, báo `missing required env var OWM_API_KEY`; `WEATHER_PROVIDER` tuỳ chọn, chỉ nhận `owm`, `fixture` → lỗi khởi động. Chế độ demo/fixture **không còn** khi chạy.

### `scripts/dev.mjs`
1. Bỏ default `WEATHER_PROVIDER: 'fixture'` trong `backendEnv()` (~dòng 34) và cập nhật comment đầu file (dòng 8-10): không còn nói mặc định fixture; ghi `OWM_API_KEY` lấy từ `.env.local` hoặc shell.
2. Nạp `OWM_API_KEY` từ `<ROOT>/.env.local` (git-ignored qua `.gitignore:29 .env.*`) khi biến chưa có trong `process.env` (biến đã set trong shell **thắng**). Parser tối giản bằng Node built-in (không thêm dependency): dòng `KEY=VALUE`, bỏ dòng trống/`#`, cho phép tiền tố `export `, bỏ cặp nháy `'`/`"` bao ngoài, trim. **Chỉ lấy `OWM_API_KEY`** (không nạp mọi biến trong file, tránh ghi đè `PORT`/`DATABASE_URL`...). Xử lý BOM/CRLF (file tạo trên Windows).
3. Preflight (trong `preflightBackend`, trước khi spawn cargo): nếu sau khi nạp mà `OWM_API_KEY` vẫn thiếu/rỗng → in lỗi rõ tiếng Việt (nêu cách sửa: đặt `OWM_API_KEY=...` vào `.env.local` ở root, hoặc `$env:OWM_API_KEY='...'` trên PowerShell), thoát mã ≠ 0, **không spawn cargo**. Chỉ áp dụng khi `runApi` (`pnpm dev:app` — chỉ Expo — KHÔNG đòi key).
4. Nếu shell còn `WEATHER_PROVIDER` khác `owm` (vd `fixture` do lệnh cũ) → preflight báo rõ "không còn hỗ trợ, bỏ biến này" và thoát ≠ 0 (nhất quán với backend). `owm` hoặc không set → OK.
5. **Tuyệt đối không in giá trị key** ra stdout/stderr/log (kể cả khi lỗi parse; chỉ in tên biến và đường dẫn file). Truyền key cho cargo qua `env` của child (như hiện tại), không qua argv.
6. Giữ nguyên mọi hành vi còn lại (port probe, tree-kill, prefix `[api]`, Expo `stdio: inherit`).

### Tài liệu (bỏ mọi hướng dẫn chạy fixture/demo; thay bằng chạy thật)
- `README.md`, `docs/DEMO.md`, `crates/api/README.md`, `apps/mobile/README.md`: sửa mục chạy nhanh/env. `OWM_API_KEY` bắt buộc; `pnpm dev` tự đọc `.env.local` ở root (không commit, không in key); `WEATHER_PROVIDER` tuỳ chọn chỉ `owm`; chạy `cargo run -p weather-api` trực tiếp thì phải tự set `OWM_API_KEY`. Ghi rõ: fixture OWM chỉ còn là test double cho test/CI, không chạy được qua env.
- `docs/DEMO.md`: bỏ chế độ a) fixture; giữ lệnh PowerShell/Bash với `owm`. Mục "banner Không thể cập nhật" (CR-006) kiểm lại cho còn đúng (nếu hướng dẫn dựa vào fixture thì sửa cách tái hiện, vd tắt backend hoặc đặt `EXPO_PUBLIC_API_URL` sai).
- Không ghi giá trị key thật vào bất kỳ doc nào. Chỉ dùng placeholder (`<OWM_API_KEY>`).

## Acceptance Criteria
- [ ] `pnpm dev:api` với `.env.local` có `OWM_API_KEY` và shell không set → backend nhận được key (không báo thiếu key). Nếu không có key hợp lệ để gọi OWM: dùng key giả trong file tạm/ENV tạm, ghi rõ.
- [ ] Thiếu key ở cả shell lẫn `.env.local` → báo lỗi rõ, thoát ≠ 0, không spawn cargo.
- [ ] Biến trong shell thắng `.env.local`.
- [ ] `pnpm dev:app` không đòi `OWM_API_KEY`.
- [ ] `WEATHER_PROVIDER=fixture pnpm dev:api` → bị chặn với thông báo rõ.
- [ ] Giá trị key KHÔNG xuất hiện trong output của script ở mọi nhánh (kiểm bằng grep output với key giả duy nhất).
- [ ] Không còn tài liệu nào hướng dẫn chạy fixture/demo (grep `WEATHER_PROVIDER=fixture`, `chế độ fixture`, `mặc định .fixture` trên README.md, docs/DEMO.md, crates/api/README.md, apps/mobile/README.md, scripts/ sạch hoặc chỉ nhắc "fixture = test double").
- [ ] Windows (Git Bash) PASS; PowerShell ghi rõ chưa chạy trực tiếp nếu không chạy được.

## Files được phép sửa (manifest)
`scripts/dev.mjs`, `README.md`, `docs/DEMO.md`, `crates/api/README.md`, `apps/mobile/README.md`.
KHÔNG sửa: `crates/api/src/*`, `crates/api/tests/*`, `Dockerfile`, `ci.yml`, `SPECIFICATIONS.md`, `.context/*`, `apps/mobile/src/*`. KHÔNG đọc/in nội dung `.env.local` thật (chứa key); test bằng file tạm/key giả. KHÔNG dừng server đang chạy ở cổng 8080 của user (dùng `PORT` khác khi test).

## Verification summary
**Round 2 (sau reviewer FAIL round 1) — trạng thái: builder KHÔNG chạy được verify (BLOCKED); session chính đã chạy lại → PASS (xem mục "Verification summary — round 2" ở cuối file). Reviewer round 2: PASS.** Bash bị từ chối quyền sau lệnh builder gửi nhầm (có `grep` lên `.env.local` thật — đã báo, không đọc/in nội dung), nên không `node --check` và không chạy lại 5 kịch bản copy. Đã sửa tĩnh:
- MAJOR-1: DEMO §3 "Đủ khối" viết lại theo OWM thật (không còn kịch bản âm u/nắng), đánh dấu `[ ] [OWM thật]`.
- MAJOR-2: DEMO §3 giữ `[x]` làm bản ghi lịch sử L4 (ghi rõ "dữ liệu mẫu fixture") + thêm mục `[ ] [OWM thật]` cho nền và dòng mưa; mưa ghi rõ chỉ thấy khi có mưa thật. Thêm đoạn giải thích `[x]` là lịch sử ở đầu §3.
- MINOR-1: DEMO "chọn 1 trong 2 chế độ" → "**Backend** (terminal 1):".
- MINOR-2: `dev.mjs` `hasValue()` (trim) dùng ở `backendEnv` và `checkOwmKey`; chuỗi toàn khoảng trắng coi như chưa set → lấy từ `.env.local`.
- MINOR-3: `dev.mjs` regex dùng escape `/^\uFEFF/` (không còn ký tự BOM vô hình).
- MINOR-4: parser trim giá trị sau khi bỏ nháy; README gốc + DEMO §1 ghi: giá trị đứng một mình, không comment cùng dòng, lưu UTF-8 (PowerShell 5.1 `>` ghi UTF-16; dùng `Set-Content -Encoding utf8`). Chưa tự thêm hành vi cắt comment (giữ đúng spec parser tối giản).
- MINOR-5: `main()` chỉ gọi `backendEnv()` khi `runApi`; `dev:app` không đọc `.env.local`.
- MINOR-6: `crates/api/README.md` Docker dùng `-e OWM_API_KEY` (passthrough từ shell) hoặc `--env-file`, kèm lý do tránh shell history/process list.
- Grep rộng (kịch bản/âm u/nắng/fixture/demo/mẫu/chế độ) trên DEMO + 3 README: chỉ còn nhắc fixture dạng "test double/không chạy được qua env" và ghi chú lịch sử `[x]`.
- aislop ci.yml:42 (task-01): bỏ qua theo chỉ đạo.

**Cần session chính / người chạy lại trước round 2 (chưa có kết quả):** `node --check scripts/dev.mjs`; bản copy trong thư mục tạm với các kịch bản: key chỉ ở `.env.local`; key ở shell thắng; thiếu key → exit≠0 không spawn cargo; shell chỉ khoảng trắng + `.env.local` có key → dùng file; `dev:app` không key và không đọc `.env.local`; `WEATHER_PROVIDER=fixture` bị chặn; grep output tìm key giả = 0.

### Round 1 (kết quả cũ, trước reviewer)
Test trên BẢN COPY của `scripts/dev.mjs` trong thư mục tạm (cấu trúc repo giả lập, `.env.local` tạm có BOM/CRLF/`export`/nháy kép + key giả `ZZFAKE-...`, `cargo` thay bằng stub in độ dài key và so khớp, `PORT=8099`). Không đụng `.env.local` thật, không dừng server 8080.
- Node syntax check file thật `scripts/dev.mjs`: PASS.
- AC1 `dev:api`, key chỉ trong `.env.local`: PASS (stub nhận đúng key, `match=true`, không báo thiếu).
- AC2 thiếu key ở shell lẫn file: PASS (thoát 1, in thông báo tiếng Việt + cách sửa, không spawn cargo).
- AC3 shell thắng file: PASS (shell key 49 ký tự nhận đúng, file key bị bỏ qua).
- AC4 `dev:app` không cần key: PASS (Expo stub chạy, không báo key).
- AC5 `WEATHER_PROVIDER=fixture`: PASS (thoát 1, thông báo bỏ biến; không spawn cargo). `WEATHER_PROVIDER=owm`: PASS.
- AC6 không lộ key: PASS (grep toàn bộ output của mọi kịch bản với key giả + key shell: 0 kết quả; grep `ZZ`: 0).
- AC7 tài liệu: PASS (grep `WEATHER_PROVIDER=fixture`, `chế độ fixture`, `mặc định fixture`, `§2c`, `§2b`: chỉ còn nhắc "fixture = test double/test-CI" hoặc "không còn hỗ trợ" trong README, crates/api/README, DEMO, scripts/dev.mjs). Đã sửa README.md, docs/DEMO.md, crates/api/README.md, apps/mobile/README.md.
- AC8 Windows Git Bash: PASS (kịch bản chạy qua Git Bash + node). PowerShell: CHƯA chạy trực tiếp (chỉ có lệnh `$env:...` trong doc, chưa verify).
- Chưa chạy: `pnpm dev:api` thật với cargo (ngoài scope test; cần task-01 và key thật — không thực hiện).

Lệch so với thiết kế: (1) Khi shell có `OWM_API_KEY` rỗng, script vẫn lấy key từ `.env.local` (coi rỗng như chưa set). (2) `WEATHER_PROVIDER=` rỗng bị coi là không hợp lệ (không phải `owm`) → chặn. (3) Checklist DEMO mục nền/mưa đã tick trên fixture: giữ [x] nhưng ghi chú cần kiểm lại với thời tiết thật.

Residual risk: PowerShell chưa chạy trực tiếp; `.env.local` thật chưa được kiểm (theo luật không đọc); grep kiểm `.env.local` thật bị từ chối quyền do lệnh builder gửi nhầm (không có nội dung nào được đọc/in).

## Verification summary — round 2 (session chính chạy thay builder vì Bash của builder bị chặn)
Bản copy `scripts/dev.mjs` trong scratchpad (`diff` với bản thật = đúng 1 dòng: `spawn('cargo', …)` → stub), `.env.local` TẠM với key giả duy nhất (BOM + CRLF + `export` + nháy + biến `PORT` gài), `PORT=8099`, Expo stub. Không đụng `.env.local` thật, không đụng cổng 8080.
- `node --check scripts/dev.mjs` (bản thật): PASS.
- a) key chỉ ở `.env.local` (BOM/CRLF/export/nháy): backend nhận đúng key (`key_match=true`), `PORT=1111` trong file KHÔNG bị nạp (port vẫn 8099): PASS.
- b) key ở shell thắng file: PASS. d) shell chỉ khoảng trắng → dùng file: PASS.
- c/c2) thiếu key (file không có biến / không có file): thông báo rõ, exit 1, không spawn cargo: PASS.
- e) `dev:app` không key: Expo chạy, không đòi key, `backendEnv()` chỉ gọi khi `runApi` (dev.mjs:207): PASS.
- f) `WEATHER_PROVIDER=fixture` bị chặn exit 1: PASS; `WEATHER_PROVIDER=owm` cho qua: PASS.
- grep toàn bộ output tìm key giả (3 biến thể): 0 match: PASS.
- Chưa chạy: PowerShell trực tiếp; `pnpm dev` thật với cargo + OWM thật.
