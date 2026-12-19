# Verification Record

## Context
Work order: `workflow/tasks/photoscene-backend-001/PLAN.md` (photoscene-backend-001, Risk: Medium, Mode: Budget)
Environment: Linux, node v24.22.3, npm 11.19.1, Next.js 16.5.3. Backend served via `npm run serve` (`next start -p 3200`) from a production build. Test image: real 512×512 JPEG `frontend/public/mock/photo.jpg` (18926 bytes). All HTTP tests are real curl against the running server — not code-read-only.
Operating mode: Budget
Commit/diff baseline: Not assumed; work order forbids push/merge. Commit created after verification (hash recorded in final report / commit log).

## Results

| Check | Exact command or procedure | Exit code | Result | Evidence | Limitations |
|---|---|---:|---|---|---|
| Lint | `cd backend && npm run lint` | 0 | PASS | Below §Static | ESLint flat config from scaffold; no custom rules added |
| Type check | `cd backend && npx tsc --noEmit` | 0 | PASS | Below §Static | — |
| Build | `cd backend && npm run build` | 0 | PASS | Below §Static; all 4 API routes marked ƒ (Dynamic) | — |
| AC3 precond | `ss -ltn \| grep -E ":8000\b"` | 1 (no match) | PASS | §AC3: "(nothing listening on :8000)" | ai-service genuinely absent — this is the real repo state |
| AC1 upload | `curl -s -w '\nHTTP %{http_code}\n' -X POST http://localhost:3200/api/scenes -F "file=@<photo.jpg>;type=image/jpeg"` | 0 | PASS | §AC1: HTTP 201, exact STS shape, file + record on disk | — |
| AC3 unreachable | GET the AC1 scene while :8000 empty; repeat with a 2nd upload; health between | 0 | PASS | §AC3: `"status":"error"`, ECONNREFUSED message, server alive before/after, 2nd upload also errors | — |
| 400 validation | POST text/plain file; POST with no file | 0 | PASS | §Validation: both HTTP 400 with readable errors | — |
| 404 unknown id | `curl -s http://localhost:3200/api/scenes/does-not-exist` | 0 | PASS | §Validation: HTTP 404 | — |
| AC2 lifecycle | POST real JPEG; immediate GET (processing); poll each 1s until ready | 0 | PASS | §AC2: processing at T0 and T+1s, ready at T+2s | ai-service is a contract mock (not yet built) with 1.5s artificial delay — mock implements exactly the DECISION-003 contract |
| AC2 assets | `curl -o dl -w '...%{http_code} type=... bytes=...'` on both `imageUrl` and `depthMapUrl`; md5sum vs sources | 0 | PASS | §AC2: 200 image/jpeg 18926B and 200 image/png 70B; md5s byte-identical to uploaded original and mock's PNG | — |
| AC4 restart | kill server pid → confirm port free + connection refused → `npm run serve` again → GET pre-restart scenes + assets | 0 | PASS | §AC4: both pre-restart scenes (one error-era, one ready-era) returned intact after restart; assets still fetchable; scenes.json unchanged on disk | — |
| Bonus: traversal guard | `curl 'http://localhost:3200/api/files/..%2f..%2fpackage.json'` | 0 | PASS | §Bonus: HTTP 400 invalid; missing file → 404 | Encoded-slash normalization is router-dependent; both lexical and resolved guards present in code |
| Cleanup | kill test server + mock pids; `ss -ltn` | 0 | PASS | §Bonus: ports 3200/8000 free afterwards | — |

No unit tests, no DB/migration tests (no DB by design — file store), no browser UI tests (backend-only task; frontend suite explicitly out of scope and untouched). Categories exercised: static analysis, type checking, build, integration/E2E over real HTTP, runtime/operational verification (restart), failure-injection (ai-service absent/timeout path via real ECONNREFUSED).

## Evidence categories
All evidence below is **runtime/HTTP** (real curl against the live server) or **static analysis/build** output, reproduced literally.

### Static analysis / type checking / build
```
$ npm run lint
> backend@0.1.0 lint
> eslint
LINT_EXIT=0

$ npx tsc --noEmit
TSC_EXIT=0

$ npm run build   (tail)
✓ Generating static pages using 9 workers (6/6) in 88ms
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /api/files/[...path]
├ ƒ /api/health
├ ƒ /api/scenes
└ ƒ /api/scenes/[id]

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
BUILD_EXIT=0
```
All four API routes are ƒ (dynamic) — required: they read/write per-request state.

### Preconditions (before any AC test)
```
$ ss -ltn | grep -E ":8000\b" || echo "(nothing listening on :8000)"
(nothing listening on :8000)

$ file /home/astraltrinity/Development/PhotoScene/frontend/public/mock/photo.jpg
/home/astraltrinity/Development/PhotoScene/frontend/public/mock/photo.jpg: JPEG image data, JFIF standard 1.01, aspect ratio, density 1x1, segment length 16, baseline, precision 8, 512x512, components 3
```

### AC1 — POST returns correct shape + file on disk
```
$ curl -s -w '\nHTTP %{http_code}\n' -X POST http://localhost:3200/api/scenes -F "file=@<photo.jpg>;type=image/jpeg"
{"sceneId":"86b4daa6-4de9-4578-be3a-82cdd300b0b9","status":"processing"}
HTTP 201

$ find backend/storage -type f | sort
/home/astraltrinity/Development/PhotoScene/backend/storage/86b4daa6-4de9-4578-be3a-82cdd300b0b9/original.jpg

$ file backend/storage/86b4daa6-4de9-4578-be3a-82cdd300b0b9/original.jpg
...original.jpg: JPEG image data, JFIF standard 1.01, aspect ratio, density 1x1, segment length 16, baseline, precision 8, 512x512, components 3

$ cat backend/data/scenes.json    (excerpt — record created with status "error" by the time of this cat,
                                   because the background ai-service call had already failed with ECONNREFUSED;
                                   the record itself was created as "processing" — see AC3 log ordering below)
    "86b4daa6-4de9-4578-be3a-82cdd300b0b9": {
      "sceneId": "86b4daa6-4de9-4578-be3a-82cdd300b0b9",
      "status": "error",
      ...
      "createdAt": "2026-12-19T11:15:43.340Z",
      "updatedAt": "2026-12-19T11:15:43.349Z"
```
Shape matches STS.md exactly: `{sceneId, status:"processing"}`, HTTP 201, original persisted at `storage/<sceneId>/original.jpg`.

### AC3 — ai-service unreachable → status "error", no crash/hang, process alive
(Precondition proven above: nothing listening on :8000. ECONNREFUSED is immediate — no mock, no stub.)
```
$ curl -s -w '\nHTTP %{http_code}\n' http://localhost:3200/api/scenes/86b4daa6-4de9-4578-be3a-82cdd300b0b9
{"sceneId":"86b4daa6-4de9-4578-be3a-82cdd300b0b9","status":"error","imageUrl":null,"depthMapUrl":null,"error":"ai-service unreachable at http://localhost:8000 (ECONNREFUSED)"}
HTTP 200

--- process still alive and serving (no crash, no hang) ---
$ curl -s -w '\nHTTP %{http_code}\n' http://localhost:3200/api/health
{"status":"ok","aiServiceUrl":"http://localhost:8000","time":"2026-12-19T11:16:14.565Z"}
HTTP 200

--- a SECOND upload also fails gracefully (does not wedge the server) ---
second sceneId=86090224-3004-4154-9965-1d9944493bbf
$ curl -s -w '\nHTTP %{http_code}\n' http://localhost:3200/api/scenes/86090224-3004-4154-9965-1d9944493bbf
{"sceneId":"86090224-3004-4154-9965-1d9944493bbf","status":"error","imageUrl":null,"depthMapUrl":null,"error":"ai-service unreachable at http://localhost:8000 (ECONNREFUSED)"}
HTTP 200

$ curl -s -w '\nHTTP %{http_code}\n' http://localhost:3200/api/health
{"status":"ok","aiServiceUrl":"http://localhost:8000","time":"2026-12-19T11:16:16.581Z"}
HTTP 200
```
Note the ordering proof of "processing first": the AC1 disk excerpt above shows `createdAt 11:15:43.340Z` → `updatedAt 11:15:43.349Z` — the record existed as `processing` and transitioned to `error` 9 ms later via the background task.

### Validation (400 / 404)
```
$ curl -s -w '\nHTTP %{http_code}\n' -X POST http://localhost:3200/api/scenes -F "file=@notimage.txt;type=text/plain"
{"error":"unsupported image type \"text/plain\"; upload a JPEG or PNG"}
HTTP 400
$ curl -s -w '\nHTTP %{http_code}\n' -X POST http://localhost:3200/api/scenes
{"error":"expected multipart/form-data with an image file field"}
HTTP 400
$ curl -s -w '\nHTTP %{http_code}\n' http://localhost:3200/api/scenes/does-not-exist
{"error":"scene \"does-not-exist\" not found"}
HTTP 404
```

### AC2 — full lifecycle processing → ready (contract mock on :8000)
Mock: `/tmp/opencode/backend-ac/mock-ai-service.cjs` — POST /infer → 200 image/png after 1500ms (delay makes the intermediate state observable). Implements exactly DECISION-003.
```
$ curl -s -w '\nHTTP %{http_code}\n' -X POST http://localhost:3200/api/scenes -F "file=@<photo.jpg>;type=image/jpeg"   # T0
{"sceneId":"7044886a-17e1-4299-80f6-dab7f8a72818","status":"processing"}

$ curl -s http://localhost:3200/api/scenes/7044886a-17e1-4299-80f6-dab7f8a72818   # T0+~0s
{"sceneId":"7044886a-17e1-4299-80f6-dab7f8a72818","status":"processing","imageUrl":null,"depthMapUrl":null,"error":null}
poll T+1s: status=processing
poll T+2s: status=ready

--- final record ---
{"sceneId":"7044886a-17e1-4299-80f6-dab7f8a72818","status":"ready","imageUrl":"/api/files/7044886a-17e1-4299-80f6-dab7f8a72818/original.jpg","depthMapUrl":"/api/files/7044886a-17e1-4299-80f6-dab7f8a72818/depth.png","error":null}
```
Assets are real and byte-identical to their sources:
```
$ curl -s -o dl-original.jpg -w 'HTTP %{http_code} type=%{content_type} bytes=%{size_download}\n' http://localhost:3200/api/files/7044886a-.../original.jpg
HTTP 200 type=image/jpeg bytes=18926
$ curl -s -o dl-depth.png -w 'HTTP %{http_code} type=%{content_type} bytes=%{size_download}\n' http://localhost:3200/api/files/7044886a-.../depth.png
HTTP 200 type=image/png bytes=70

$ md5sum <photo.jpg> dl-original.jpg fake-depth.png dl-depth.png
b3a2bc3da22b18c73fe0d10150ccb111  /home/astraltrinity/Development/PhotoScene/frontend/public/mock/photo.jpg
b3a2bc3da22b18c73fe0d10150ccb111  /tmp/opencode/backend-ac/dl-original.jpg
b357a19c87624c7c4d131aeeb4ae677f  /tmp/opencode/backend-ac/fake-depth.png
b357a19c87624c7c4d131aeeb4ae677f  /tmp/opencode/backend-ac/dl-depth.png

$ file dl-original.jpg dl-depth.png
dl-original.jpg: JPEG image data, JFIF standard 1.01, ... 512x512, components 3
dl-depth.png: PNG image data, 1 x 1, 8-bit/color RGBA, non-interlaced

--- server-side files on disk ---
-rw-r--r--. ... 70 ... backend/storage/7044886a-.../depth.png
-rw-r--r--. ... 18926 ... backend/storage/7044886a-.../original.jpg

--- mock ai-service saw the inference request ---
[mock-ai-service] /infer received 19100 multipart bytes
```

### AC4 — records + files survive a server restart
```
--- kill the running server (pid from ss) ---
server pid=715310
$ ss -ltn | grep 3200 || echo "(port 3200 free — server down)"
(port 3200 free — server down)
$ curl -s -m 2 http://localhost:3200/api/health || echo "(connection refused — confirmed down)"
(connection refused — confirmed down)

--- restart the server ---
SERVER_UP after 1s

--- GET scene created BEFORE the restart (AC3-era, status=error) ---
$ curl -s http://localhost:3200/api/scenes/86b4daa6-4de9-4578-be3a-82cdd300b0b9
{"sceneId":"86b4daa6-4de9-4578-be3a-82cdd300b0b9","status":"error","imageUrl":null,"depthMapUrl":null,"error":"ai-service unreachable at http://localhost:8000 (ECONNREFUSED)"}
--- GET scene created BEFORE the restart (AC2-era, status=ready) ---
$ curl -s http://localhost:3200/api/scenes/7044886a-17e1-4299-80f6-dab7f8a72818
{"sceneId":"7044886a-17e1-4299-80f6-dab7f8a72818","status":"ready","imageUrl":"/api/files/7044886a-17e1-4299-80f6-dab7f8a72818/original.jpg","depthMapUrl":"/api/files/7044886a-17e1-4299-80f6-dab7f8a72818/depth.png","error":null}
--- its assets still fetch after restart ---
original.jpg: HTTP 200 type=image/jpeg bytes=18926
depth.png:    HTTP 200 type=image/png bytes=70
```
`backend/data/scenes.json` on disk held all three scenes (two error-era, one ready-era) unchanged across the restart — full file content captured in the session log.

### Bonus — file-route traversal guard + cleanup
```
$ curl -s -w ' HTTP %{http_code}\n' 'http://localhost:3200/api/files/..%2f..%2fpackage.json'
{"error":"invalid file path"} HTTP 400
$ curl -s -w ' HTTP %{http_code}\n' 'http://localhost:3200/api/files/nope%2fmissing.png'
{"error":"file not found"} HTTP 404

--- cleanup ---
killed pid 764918
killed pid 816033
ports 3200/8000 both free — test processes stopped
```

## Known limitations
- AC2's `ready` path was exercised against a **contract mock**, not the real ai-service (which does not exist yet — it is the *next* task per ARCHITECTURE.md's merge order). The mock implements exactly the DECISION-003 contract; when the real ai-service lands, re-running §AC2 against it is the integration check.
- The 120s `INFER_TIMEOUT_MS` timeout path was not separately exercised (would need a >120s hanging responder); the ECONNREFUSED path (same error-handling code) is proven.
- Concurrency under load (many simultaneous uploads) was not stress-tested; the write mutex serializes read-modify-write cycles by construction.
- `data/` and `storage/` are gitignored runtime state — expected and by design (DECISION-002).