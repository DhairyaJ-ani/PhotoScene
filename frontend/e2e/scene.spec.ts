/**
 * End-to-end acceptance tests for PhotoScene against the REAL wired stack
 * (work order workflow/tasks/photoscene-integration-001/PLAN.md):
 *
 *   frontend (:3000, `next dev` + next.config.ts rewrites)
 *     -> backend (:3200, `next start -p 3200`, real API routes + file store)
 *     -> ai-service (:8000, FastAPI + Depth-Anything V2 Small, CPU-only)
 *
 * Prerequisite: backend and ai-service already running (playwright.config.ts
 * manages only the frontend). Supersedes the mock-era suite that tested the
 * frontend's own mock API routes on :3100 — those routes are deleted; this
 * suite proves the same ACs against the real services, with real on-disk
 * evidence checks (backend/storage, backend/data/scenes.json).
 *
 * Evidence screenshots are written to e2e/evidence/ and committed.
 */

import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";

/**
 * Real JPEG photo (512x512, `file`-verified; the same asset the backend and
 * ai-service task evidence used) — uploaded as a genuine multipart file.
 */
const PHOTO = path.join(__dirname, "..", "public", "mock", "photo.jpg");
/** The mock-era depth map (256x256) — kept only to prove the real one differs. */
const MOCK_DEPTH = path.join(__dirname, "..", "public", "mock", "depth.png");
const EVIDENCE = path.join(__dirname, "evidence");
const REPO = path.join(__dirname, "..", "..");
const BACKEND_STORAGE = path.join(REPO, "backend", "storage");
const BACKEND_DB = path.join(REPO, "backend", "data", "scenes.json");

/** UUID v4, as produced by the backend's randomUUID(). */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Deadline for processing -> ready. The first inference includes the model
 * lazy-load; it is fast on this machine (~0.4 s measured in the ai-service
 * task) but the budget must not flake on a cold cache.
 */
const READY_TIMEOUT_MS = 150_000;

interface CamState {
  x: number;
  y: number;
  z: number;
  /** camera.matrixWorld.elements (column-major 4x4). */
  elements: number[];
}

function ensureEvidenceDir() {
  fs.mkdirSync(EVIDENCE, { recursive: true });
}

const md5 = (buf: Buffer) => crypto.createHash("md5").update(buf).digest("hex");

/** Assert PNG magic bytes and return the IHDR width/height. */
function pngSize(buf: Buffer): { w: number; h: number } {
  const magic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(
    buf.length > 24 && buf.subarray(0, 8).equals(magic),
    "file must be a real PNG (magic bytes)",
  ).toBe(true);
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

/** Angle (rad) between the world-forward vectors of two camera matrices. */
function angleBetween(elA: number[], elB: number[]): number {
  const f = (el: number[]) => [-el[8], -el[9], -el[10]];
  const a = f(elA);
  const b = f(elB);
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cos = dot / (Math.hypot(a[0], a[1], a[2]) * Math.hypot(b[0], b[1], b[2]));
  return Math.acos(Math.min(1, Math.max(-1, cos)));
}

/** Read the camera state exposed by SceneViewer's onCreated hook. */
async function getCamState(page: Page): Promise<CamState | null> {
  return page.evaluate(() => {
    const cam = (window as unknown as {
      __photoSceneCamera?: {
        position: { x: number; y: number; z: number };
        matrixWorld: { elements: number[] };
      };
    }).__photoSceneCamera;
    if (!cam) return null;
    return {
      x: cam.position.x,
      y: cam.position.y,
      z: cam.position.z,
      elements: Array.from(cam.matrixWorld.elements),
    };
  });
}

/**
 * Full happy path against the real stack: upload the real photo through the
 * UI, poll GET /api/scenes/:id (through the :3000 rewrite -> real backend)
 * until terminal, and wait until the 3D canvas is mounted.
 */
async function uploadToReady(
  page: Page,
  request: APIRequestContext,
): Promise<{ sceneId: string; scene: Record<string, unknown> }> {
  await page.goto("/");
  await page.setInputFiles('input[type="file"]', PHOTO);

  const [postRes] = await Promise.all([
    page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/scenes" &&
        r.request().method() === "POST",
    ),
    page.click("button.btn-primary"),
  ]);
  expect(postRes.status(), "POST /api/scenes must return 201").toBe(201);
  const post = (await postRes.json()) as { sceneId: string; status: string };
  expect(post.status).toBe("processing");
  expect(post.sceneId).toMatch(UUID_RE);

  // Poll until the real backend reports a terminal state (ai-service runs
  // detached; the first call includes the model lazy-load).
  const deadline = Date.now() + READY_TIMEOUT_MS;
  let data: {
    sceneId: string;
    status: string;
    imageUrl: string | null;
    depthMapUrl: string | null;
    error: string | null;
  };
  for (;;) {
    const res = await request.get(`/api/scenes/${post.sceneId}`);
    expect(res.status(), "polling the scene must succeed through the proxy").toBe(200);
    data = (await res.json()) as typeof data;
    if (data.status !== "processing") break;
    expect(
      Date.now(),
      `scene ${post.sceneId} did not reach a terminal state within ${READY_TIMEOUT_MS} ms`,
    ).toBeLessThan(deadline);
    await new Promise((r) => setTimeout(r, 1000));
  }
  expect(
    data.status,
    `scene ended as "${data.status}" (error: ${data.error ?? "none"})`,
  ).toBe("ready");

  // The viewer mounts once ready.
  await expect(page.locator("canvas")).toBeVisible({ timeout: 30_000 });
  return { sceneId: post.sceneId, scene: data as unknown as Record<string, unknown> };
}

test("AC1: uploading through the UI hits the REAL backend (201 + persisted record + stored original)", async ({
  page,
}) => {
  await page.goto("/");
  await page.setInputFiles('input[type="file"]', PHOTO);

  const [postRes] = await Promise.all([
    page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/scenes" &&
        r.request().method() === "POST",
    ),
    page.click("button.btn-primary"),
  ]);

  expect(postRes.status()).toBe(201);
  const body = await postRes.json();
  expect(body.status).toBe("processing");
  expect(body.sceneId).toMatch(UUID_RE);

  // Real-backend proof independent of HTTP: the record and the uploaded
  // original exist under backend/ on disk, byte-identical to the upload.
  const db = JSON.parse(fs.readFileSync(BACKEND_DB, "utf8")) as {
    scenes: Record<string, { sceneId: string }>;
  };
  expect(
    db.scenes[body.sceneId],
    "scene record must be persisted in backend/data/scenes.json",
  ).toBeDefined();
  const storedOriginal = path.join(BACKEND_STORAGE, body.sceneId, "original.jpg");
  expect(
    fs.existsSync(storedOriginal),
    `backend must store the uploaded original at ${storedOriginal}`,
  ).toBe(true);
  const storedBytes = fs.readFileSync(storedOriginal);
  expect(
    md5(storedBytes),
    "stored original must be byte-identical to the uploaded file",
  ).toBe(md5(fs.readFileSync(PHOTO)));

  console.log(
    `AC1 evidence: POST /api/scenes -> 201 ${JSON.stringify(body)}; backend persisted ${storedOriginal} (${storedBytes.length} bytes, md5 matches upload)`,
  );
});

test("AC2: polling reaches ready; image/depth URLs are real, fetchable, and carry the actual upload", async ({
  page,
  request,
}) => {
  const { sceneId, scene } = await uploadToReady(page, request);

  // Exact STS.md response shape + backend URL construction.
  expect(scene.sceneId).toBe(sceneId);
  expect(scene.imageUrl).toBe(`/api/files/${sceneId}/original.jpg`);
  expect(scene.depthMapUrl).toBe(`/api/files/${sceneId}/depth.png`);

  // Both URLs resolve through the frontend proxy to real image bytes.
  const imgRes = await request.get(scene.imageUrl as string);
  expect(imgRes.ok()).toBeTruthy();
  expect(imgRes.headers()["content-type"]).toContain("image/jpeg");
  const imgBytes = await imgRes.body();
  expect(
    md5(imgBytes),
    "served original must be the uploaded photo byte-for-byte",
  ).toBe(md5(fs.readFileSync(PHOTO)));

  const depthRes = await request.get(scene.depthMapUrl as string);
  expect(depthRes.ok()).toBeTruthy();
  expect(depthRes.headers()["content-type"]).toContain("image/png");
  const depthBytes = await depthRes.body();
  const { w, h } = pngSize(depthBytes);
  // ai-service resizes to the original's size (512x512) — the mock map was 256x256.
  expect(`${w}x${h}`, "depth map must match the original image size").toBe("512x512");
  expect(
    md5(depthBytes),
    "depth map must NOT be the mock asset",
  ).not.toBe(md5(fs.readFileSync(MOCK_DEPTH)));

  console.log(
    `AC2 evidence: GET /api/scenes/${sceneId} -> ready; ${scene.imageUrl} (${imgBytes.length} B, md5 == uploaded photo), ${scene.depthMapUrl} (${w}x${h}, ${depthBytes.length} B, distinct from mock)`,
  );
});

test("AC3: the real depth map renders as real 3D content on the canvas", async ({
  page,
  request,
}) => {
  const { sceneId } = await uploadToReady(page, request);
  // Give the depth mesh time to fetch the depth map and apply displacement.
  await page.waitForTimeout(2_000);

  const stats = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    if (!canvas) return null;
    // preserveDrawingBuffer is enabled on the Canvas, so drawImage reads real pixels.
    const off = document.createElement("canvas");
    off.width = 128;
    off.height = 128;
    const ctx = off.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(canvas, 0, 0, off.width, off.height);
    const { data } = ctx.getImageData(0, 0, off.width, off.height);
    const colors = new Set<string>();
    let sumLum = 0;
    for (let i = 0; i < data.length; i += 4) {
      colors.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
      sumLum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    }
    return { distinct: colors.size, meanLum: sumLum / (data.length / 4) };
  });

  expect(stats, "canvas must exist and be readable").not.toBeNull();
  // A real textured, lit 3D scene has hundreds of distinct colors at this
  // resolution; a blank/failed canvas would have ~1.
  expect(stats!.distinct).toBeGreaterThan(50);
  expect(stats!.meanLum).toBeGreaterThan(5); // not pitch black
  expect(stats!.meanLum).toBeLessThan(250); // not blown out

  ensureEvidenceDir();
  await page.screenshot({ path: path.join(EVIDENCE, "AC3-scene-ready.png") });

  // The persisted depth map is a real inference output: real PNG at the
  // original's size, unique per scene (not a copy of the mock asset).
  const depthPath = path.join(BACKEND_STORAGE, sceneId, "depth.png");
  const depth = fs.readFileSync(depthPath);
  const { w, h } = pngSize(depth);
  expect(`${w}x${h}`).toBe("512x512");
  expect(md5(depth)).not.toBe(md5(fs.readFileSync(MOCK_DEPTH)));

  console.log(
    `AC3 evidence: canvas pixel survey -> ${stats!.distinct} distinct colors, mean luminance ${stats!.meanLum.toFixed(1)}; backend depth map ${depthPath} (${w}x${h}, ${depth.length} B)`,
  );
});

test("AC3b: a failed scene texture degrades gracefully (error boundary keeps the viewer alive)", async ({
  page,
  request,
}) => {
  const pageErrors: string[] = [];
  const consoleMsgs: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("console", (msg) => consoleMsgs.push(msg.text()));

  // Force the scene image to fail; the depth map still loads.
  await page.route(/\/api\/files\/[^/]+\/original\.jpg$/, (route) =>
    route.fulfill({ status: 404, contentType: "text/plain", body: "not found" }),
  );

  await uploadToReady(page, request);
  // Let the failing texture load surface (and the boundary react).
  await page.waitForTimeout(3_000);

  ensureEvidenceDir();
  await page.screenshot({ path: path.join(EVIDENCE, "AC3b-error-boundary.png") });

  // The viewer survives: canvas still attached, HUD intact.
  await expect(page.locator("canvas")).toBeAttached();
  await expect(page.getByText("PhotoScene", { exact: true }).first()).toBeVisible();

  // Positive proof the boundary caught the failure and logged it (its
  // fallback plane replaces the terrain; see the evidence screenshot).
  const boundaryLog = consoleMsgs.find((m) =>
    m.includes("SceneErrorBoundary: scene content failed to render"),
  );
  expect(boundaryLog, "SceneErrorBoundary must log the caught error").toBeDefined();

  // three.js's image loader also throws inside the <img> error callback
  // (outside the React tree), so exactly this one known pageerror is
  // expected; no other uncaught errors are allowed.
  const known = /Could not load \/api\/files\//;
  const unknown = pageErrors.filter((m) => !known.test(m));
  expect(unknown, `unexpected page errors: ${unknown.join("; ")}`).toHaveLength(0);
  expect(
    pageErrors.some((m) => known.test(m)),
    "the forced 404 must actually surface",
  ).toBe(true);
  console.log(
    `AC3b evidence: boundary caught the failure (console log present); pageerrors=${JSON.stringify(pageErrors)}`,
  );
});

test("AC4: WASD moves the camera with correct signs and mouse look rotates it", async ({
  page,
  request,
}) => {
  await uploadToReady(page, request);
  await page.waitForTimeout(1_000);

  const cam0 = await getCamState(page);
  expect(cam0, "camera must be exposed via window.__photoSceneCamera").not.toBeNull();

  // Try to engage pointer lock (headless may or may not grant it; WASD
  // movement is lock-independent because key listeners attach to window).
  await page.locator("canvas").click({ position: { x: 640, y: 400 } });
  await page.waitForTimeout(300);
  const locked = await page.evaluate(() => document.pointerLockElement !== null);
  console.log(`AC4 note: pointer lock granted in headless = ${locked}`);

  // World-space forward = negative Z column of camera.matrixWorld.
  const forward = [-cam0!.elements[8], -cam0!.elements[9], -cam0!.elements[10]];

  ensureEvidenceDir();
  await page.screenshot({ path: path.join(EVIDENCE, "AC4-before.png") });

  // Walk forward.
  await page.keyboard.down("w");
  await page.waitForTimeout(700);
  await page.keyboard.up("w");
  await page.waitForTimeout(200);
  const cam1 = await getCamState(page);
  await page.screenshot({ path: path.join(EVIDENCE, "AC4-after-forward.png") });

  // Walk backward — verifies sign correctness (the original bug inverted motion).
  await page.keyboard.down("s");
  await page.waitForTimeout(700);
  await page.keyboard.up("s");
  await page.waitForTimeout(200);
  const cam2 = await getCamState(page);

  const d1 =
    (cam1!.x - cam0!.x) * forward[0] +
    (cam1!.y - cam0!.y) * forward[1] +
    (cam1!.z - cam0!.z) * forward[2];
  const d2 =
    (cam2!.x - cam1!.x) * forward[0] +
    (cam2!.y - cam1!.y) * forward[1] +
    (cam2!.z - cam1!.z) * forward[2];

  console.log(
    `AC4 evidence: cam before=(${cam0!.x.toFixed(2)},${cam0!.y.toFixed(2)},${cam0!.z.toFixed(2)}) after W=(${cam1!.x.toFixed(2)},${cam1!.y.toFixed(2)},${cam1!.z.toFixed(2)}) after S=(${cam2!.x.toFixed(2)},${cam2!.y.toFixed(2)},${cam2!.z.toFixed(2)}); forward-displacement W=${d1.toFixed(2)} S=${d2.toFixed(2)}`,
  );

  expect(d1, "W must move along the view direction").toBeGreaterThan(0.3);
  expect(d2, "S must move against the view direction").toBeLessThan(-0.3);

  // Mouse look: under pointer lock, synthetic mouse deltas must yaw the
  // camera (PointerLockControls consumes movementX/Y). Done last so both
  // displacement assertions above use the un-rotated forward vector.
  if (locked) {
    const look0 = await getCamState(page);
    for (let i = 1; i <= 5; i++) {
      await page.mouse.move(640 + i * 40, 400);
      await page.waitForTimeout(50);
    }
    await page.waitForTimeout(200);
    const look1 = await getCamState(page);
    const yawRad = angleBetween(look0!.elements, look1!.elements);
    await page.screenshot({ path: path.join(EVIDENCE, "AC4-after-look.png") });
    console.log(
      `AC4 evidence: mouse look rotated the camera by ${(yawRad * 180) / Math.PI.toFixed(1)} deg`,
    );
    expect(yawRad, "mouse look must rotate the camera").toBeGreaterThan(0.02);
  } else {
    console.log(
      "AC4 note: pointer lock not granted — mouse-look assertion skipped (WASD still proven)",
    );
  }

  // Still inside the arena bounds (±9.5).
  expect(Math.abs(cam2!.x)).toBeLessThanOrEqual(9.6);
  expect(Math.abs(cam2!.z)).toBeLessThanOrEqual(9.6);
});