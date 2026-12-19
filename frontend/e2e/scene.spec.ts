/**
 * End-to-end acceptance tests for PhotoScene (AC1–AC4), run against the
 * production build on :3100 (see playwright.config.ts).
 *
 * Evidence screenshots are written to e2e/evidence/ and committed.
 */

import { test, expect, type Page } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

const PHOTO = path.join(__dirname, "..", "public", "mock", "photo.jpg");
const EVIDENCE = path.join(__dirname, "evidence");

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
 * Full happy path: upload a photo, let the mock API report "ready",
 * and wait until the 3D canvas is mounted.
 */
async function uploadToReady(page: Page) {
  await page.goto("/");
  await page.setInputFiles('input[type="file"]', PHOTO);

  // Register the GET watcher BEFORE clicking so a fast first poll is not missed.
  const getPromise = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname.startsWith("/api/scenes/") &&
      r.request().method() === "GET",
  );
  await page.click("button.btn-primary");
  const postRes = await page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/scenes" &&
      r.request().method() === "POST",
  );
  expect(postRes.status(), "POST /api/scenes must return 201").toBe(201);

  const getRes = await getPromise;
  const data = await getRes.json();
  expect(getRes.status()).toBe(200);
  expect(data.status).toBe("ready");

  await expect(page.locator("canvas")).toBeVisible({ timeout: 30_000 });
}

test("AC1: POST /api/scenes returns 201 with a scene id and processing status", async ({ page }) => {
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
  expect(body.sceneId).toMatch(/^test-scene-\d+$/);
  console.log(`AC1 evidence: POST /api/scenes -> ${postRes.status()} ${JSON.stringify(body)}`);
});

test("AC2: polling reaches ready and image/depth assets resolve as images", async ({ page, request }) => {
  await page.goto("/");
  await page.setInputFiles('input[type="file"]', PHOTO);

  const getPromise = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname.startsWith("/api/scenes/") &&
      r.request().method() === "GET",
  );
  await page.click("button.btn-primary");
  const postRes = await page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/scenes" &&
      r.request().method() === "POST",
  );
  const postBody = await postRes.json();

  const getRes = await getPromise;
  const idFromUrl = new URL(getRes.url()).pathname.split("/").pop();
  expect(idFromUrl).toBe(postBody.sceneId);

  const data = await getRes.json();
  expect(getRes.status()).toBe(200);
  expect(data.status).toBe("ready");
  expect(data.imageUrl).toBe("/mock/photo.jpg");
  expect(data.depthMapUrl).toBe("/mock/depth.png");

  // The URLs actually resolve to image bytes.
  const imgRes = await request.get(data.imageUrl);
  expect(imgRes.ok()).toBeTruthy();
  expect(imgRes.headers()["content-type"]).toContain("image/");
  const depthRes = await request.get(data.depthMapUrl);
  expect(depthRes.ok()).toBeTruthy();
  expect(depthRes.headers()["content-type"]).toContain("image/");
  console.log(
    `AC2 evidence: GET /api/scenes/${idFromUrl} -> ready; ${data.imageUrl} (${imgRes.headers()["content-type"]}), ${data.depthMapUrl} (${depthRes.headers()["content-type"]})`,
  );

  // The viewer mounts once ready.
  await expect(page.locator("canvas")).toBeVisible();
});

test("AC3: the depth-displaced scene renders real 3D content on the canvas", async ({ page }) => {
  await uploadToReady(page);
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
  console.log(
    `AC3 evidence: canvas pixel survey -> ${stats!.distinct} distinct colors, mean luminance ${stats!.meanLum.toFixed(1)}`,
  );

  ensureEvidenceDir();
  await page.screenshot({ path: path.join(EVIDENCE, "AC3-scene-ready.png") });
});

test("AC3b: a failed scene texture degrades gracefully (error boundary keeps the viewer alive)", async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleMsgs: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("console", (msg) => consoleMsgs.push(msg.text()));

  // Force the scene image to fail; the depth map still loads.
  await page.route("**/mock/photo.jpg", (route) =>
    route.fulfill({ status: 404, contentType: "text/plain", body: "not found" }),
  );

  await page.goto("/");
  await page.setInputFiles('input[type="file"]', PHOTO);
  await page.click("button.btn-primary");

  await expect(page.locator("canvas")).toBeVisible({ timeout: 30_000 });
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
  const known = /Could not load \/mock\/photo\.jpg/;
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

test("AC4: WASD keys move the camera through the scene with correct signs", async ({ page }) => {
  await uploadToReady(page);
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
  const e = cam0!.elements;
  const forward = [-e[8], -e[9], -e[10]];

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

  // Still inside the arena bounds (±9.5).
  expect(Math.abs(cam2!.x)).toBeLessThanOrEqual(9.6);
  expect(Math.abs(cam2!.z)).toBeLessThanOrEqual(9.6);
});