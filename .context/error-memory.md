# Error Memory

## Purpose
Log errors encountered during development to prevent repeating the same mistakes.

## Format

```markdown
### Error {N}
- **Date:** YYYY-MM-DD
- **Task:** layer-{N}/task-{NN}
- **Error:** {Error message or description}
- **Root Cause:** {Why it happened}
- **Fix:** {How it was resolved}
- **Pattern:** {General lesson — applies to future tasks}
- **Prevention:** {How to avoid this in the future}
```

## Standing Rules (Pre-loaded)

These rules were learned from real bugs. Apply them to every task, not just when an error occurs.

### Rule 001 — Assert on shared contract, not implementation format
- **Pattern:** Tests that assert on backend response format (e.g. `expect(res.body.token)`) will pass even when the frontend can't parse the response — because they're locked to the current implementation, not the actual contract the client consumes.
- **Prevention:** Tests MUST assert on the shared contract: the same shape that the client-side `parse()` / type definition expects. If the client reads `body.data.token`, the test must assert `body.data.token`, not `body.token`.
- **Example fix:**
  ```js
  // ❌ Wrong — asserts implementation detail
  expect(res.body.token).toBeDefined();

  // ✅ Correct — asserts client contract
  expect(res.body.data.token).toBeDefined();
  expect(res.body.success).toBe(true);
  ```

### Rule 002 — All responses MUST go through shared helper (ok()/fail())
- **Pattern:** If one endpoint writes `res.json({token, user})` manually while all others use `ok({token, user})`, the format diverges silently. Tests pass, frontend breaks.
- **Prevention:** Never use `res.json()` directly for API responses. Always use the shared response helper (`ok()` / `fail()`). If the helper doesn't support a case, extend the helper — don't bypass it.
- **Enforcement:** Add a lint rule or grep check in CI: `res.json(` in route files should be flagged for review.

### Rule 003 — Write contract tests that simulate client parsing
- **Pattern:** Unit/integration tests only cover the server side. The client-side `parse()` function is never tested against real API responses, so format mismatches only surface in the browser.
- **Prevention:** For every auth/critical endpoint, write a contract test that:
  1. Calls the real endpoint
  2. Passes the raw response body through the client `parse()` function
  3. Asserts the parsed result matches expected shape
  ```js
  // Contract test example
  const res = await request(app).post('/auth/login').send(credentials);
  const parsed = parseLoginResponse(res.body); // actual client parser
  expect(parsed.token).toBeDefined();
  expect(parsed.user.id).toBeDefined();
  ```

## Entries

_Errors encountered during this project will be logged below._

## 2026-11-30 — Flaky timeout src/ui/controls.test.tsx + controls2.test.tsx khi chạy song song
- Triệu chứng: full suite lần đầu fail 1–2 test (OptionSheet radio, Tabs selectedIndex) do quá timeout (5s, sau L3-T01 là 15s), suite mất 70–83s khi 3 worktree chạy jest/lint cùng lúc trên Windows. Chạy riêng / rerun → PASS.
- Gặp ở: L3 wave 1 (T02, T03) và wave 2 (T04, T05). Dispatcher verify tuần tự (máy rảnh) chưa lần nào fail.
- ~~Chưa có root cause chứng minh~~ → **Root cause (L4-T05, G14, đã chứng minh):** `react-native` export Modal/ScrollView/TextInput qua lazy getter → test ĐẦU TIÊN render các component đó mới `require` (và với transform cache lạnh — mỗi worktree có rootDir riêng nên cache jest riêng, lần chạy đầu luôn lạnh — Babel-compile) cả cụm module bên trong thân test, tức là trong ngân sách `testTimeout`. Đo bằng `jest --json` + `--cacheDirectory` mới: OptionSheet "selected option has a filled radio" 2460 ms, Tabs "shows the initial selectedIndex" 2311 ms, SearchField test đầu 2621 ms (cache lạnh, máy rảnh) so với ~250–350 ms (cache ấm); mọi test khác ~10 ms. 3 worktree chạy jest/lint cùng lúc → chậm ×6+ → vượt 15 s. Dispatcher verify tuần tự = cache ấm + máy rảnh nên không bao giờ fail. Khớp đúng 2 test từng fail.
- **Fix:** ở đầu `src/ui/controls.test.tsx` (Modal, ScrollView) và `controls2.test.tsx` (ScrollView, TextInput) chạm các getter đó ở cấp module (`expect([...]).not.toContain(undefined)`) → chi phí load một lần chuyển sang lúc nạp file test (Jest không tính timeout). Không dùng `beforeAll` (hook cũng bị tính timeout), không tăng timeout. Sau fix, cache lạnh: 16 ms / 23 ms / 352 ms.
- **Residual:** suite khác render Modal/ScrollView lần đầu trong thân test có cùng rủi ro; fix chung = file `setupFiles` preload (ngoài scope task L4-T05 — đề xuất task riêng nếu tái diễn).
