/**
 * Script #1 — LIVE rendered-contrast audit (WCAG 1.4.3 text, 1.4.11 non-text).
 *
 * Adapted from shopApp's proven CDP audit (workflow/tasks/shopapp-hackathon-001/
 * scratch/contrast-check.mjs) to run on Playwright's bundled Chromium so it needs
 * no separately launched browser. Colors are read from getComputedStyle on the
 * LIVE page; alpha colors are composited source-over onto the real stacked
 * background before the ratio is computed (no hand math).
 *
 * Usage:
 *   node scripts/check-contrast-live.mjs [BASE_URL] [OUT_JSON] [--no-scene] [--gate]
 *
 *   BASE_URL   default http://localhost:3000
 *   OUT_JSON   default e2e/evidence/contrast-live-latest.json
 *   --no-scene skip the upload -> scene-state audit (upload page only)
 *   --gate     exit 1 if any active (non-disabled) pairing fails its WCAG
 *              threshold (4.5 normal text, 3.0 large text / borders)
 *
 * Audits two states:
 *   1. upload page ("/") — dropzone border, headings, body copy, button
 *   2. scene state (after uploading public/mock/photo.jpg) — HUD chips,
 *      status text, spinner border
 */

import { chromium } from "@playwright/test";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.argv[2] && !process.argv[2].startsWith("--")
  ? process.argv[2]
  : process.env.BASE_URL || "http://localhost:3000";
const OUT = process.argv[3] && !process.argv[3].startsWith("--")
  ? process.argv[3]
  : path.join(scriptDir, "..", "e2e", "evidence", "contrast-live-latest.json");
const WITH_SCENE = !process.argv.includes("--no-scene");
const GATE = process.argv.includes("--gate");
const MOCK_PHOTO = path.join(scriptDir, "..", "public", "mock", "photo.jpg");

/* ---------------- in-page: audit (serialized into the browser; must be
   self-contained — no closure over Node scope) ---------------- */
const auditFn = () => {
  // Canvas-based color parser: handles rgb(), rgba(), color(srgb ...), oklab(),
  // color-mix() computed serializations that regex parsing would choke on.
  const cv = document.createElement("canvas");
  cv.width = 1; cv.height = 1;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  const parse = (css) => {
    if (!css || css === "transparent" || css === "currentcolor") return css === "transparent" ? { r: 0, g: 0, b: 0, a: 0 } : null;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "rgb(255, 0, 255)";
    ctx.fillStyle = css;
    if (ctx.fillStyle === "rgb(255, 0, 255)") return null; // invalid → sentinel unchanged
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
  };
  const over = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  });
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const ratio = (a, b) => {
    const l1 = lum(a), l2 = lum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const WHITE = { r: 255, g: 255, b: 255, a: 1 };
  const fmt = (c) => `rgb(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)})`;
  function bgStack(el) {
    const layers = [];
    let n = el;
    while (n && n.nodeType === 1) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c && c.a > 0) layers.push(c);
      n = n.parentElement;
    }
    let out = WHITE;
    for (let i = layers.length - 1; i >= 0; i--) out = over(layers[i], out);
    return out;
  }
  const rows = [];
  const push = (el, kind, text, cssColor) => {
    const cs = getComputedStyle(el);
    const disabled =
      el.disabled === true ||
      parseFloat(cs.opacity) < 0.999 ||
      el.getAttribute("aria-disabled") === "true";
    // WCAG 1.4.3: large text (>=24px, or >=18.66px bold) only needs 3.0.
    const px = parseFloat(cs.fontSize);
    const bold = parseInt(cs.fontWeight, 10) >= 700 || cs.fontWeight === "bold";
    const large = px >= 24 || (px >= 18.66 && bold);
    const required = large ? 3.0 : 4.5;
    const fgRaw = parse(cssColor);
    if (!fgRaw) {
      rows.push({ kind, text: text.slice(0, 48), error: "unparsed:" + String(cssColor).slice(0, 60), disabled, required });
      return;
    }
    const bg = bgStack(el);
    const fg = fgRaw.a < 1 ? over(fgRaw, bg) : fgRaw;
    rows.push({
      kind,
      text: text.slice(0, 48),
      fg: fmt(fgRaw),
      bg: fmt(bg),
      ratio: Math.round(ratio(fg, bg) * 100) / 100,
      required,
      disabled,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      cls: String(el.className || "").slice(0, 70),
    });
  };
  for (const el of document.querySelectorAll("body *")) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    const text = [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent.trim())
      .filter(Boolean)
      .join(" ");
    if (text) push(el, "text", text, cs.color);
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const ph = el.getAttribute("placeholder");
      if (ph) push(el, "placeholder", ph, getComputedStyle(el, "::placeholder").color);
    }
    // WCAG 1.4.11 non-text contrast: visible borders (>=1px) vs the
    // composited background behind them. Threshold 3.0.
    const bw = parseFloat(cs.borderTopWidth);
    if (bw >= 1 && cs.borderTopStyle !== "none" && cs.borderTopStyle !== "hidden") {
      const bc = parse(cs.borderTopColor);
      if (bc) {
        const bg = bgStack(el);
        const fg = bc.a < 1 ? over(bc, bg) : bc;
        rows.push({
          kind: "border",
          text: `[${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}]`,
          fg: fmt(fg),
          bg: fmt(bg),
          ratio: Math.round(ratio(fg, bg) * 100) / 100,
          required: 3.0,
          disabled: false,
          cls: String(el.className || "").slice(0, 70),
        });
      }
    }
  }
  const bcs = getComputedStyle(document.body);
  return {
    url: location.href,
    scheme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
    body: { bg: bcs.backgroundColor, color: bcs.color },
    rows,
  };
};

/* ---------------- run ---------------- */
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

const results = { base: BASE, timestamp: new Date().toISOString(), upload: null, scene: null, sceneError: null };

try {
  await page.goto(`${BASE}/`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(800); // hydration settle
  results.upload = await page.evaluate(auditFn);

  if (WITH_SCENE) {
    try {
      await page.locator('input[type="file"]').setInputFiles(MOCK_PHOTO);
      await page.locator("button.btn-primary").first().click();
      await page.waitForSelector("canvas", { timeout: 20000 });
      // Mock API returns "ready" on first poll (1s interval); give texture
      // load + depth-map fetch + displacement a settle window, then audit.
      await page.waitForTimeout(3000);
      results.scene = await page.evaluate(auditFn);
    } catch (e) {
      results.sceneError = String(e && e.message ? e.message : e).slice(0, 300);
    }
  }
} finally {
  await browser.close();
}

mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(results, null, 1));

/* ---------------- summarize (same shape as shopApp's) ---------------- */
const summarize = (name, snap) => {
  if (!snap?.rows) return `${name}: NO DATA`;
  const errs = snap.rows.filter((r) => r.error);
  const active = snap.rows.filter((r) => !r.error && !r.disabled);
  const disabled = snap.rows.filter((r) => !r.error && r.disabled);
  const min = active.reduce((m, r) => (r.ratio < m.ratio ? r : m), { ratio: Infinity, text: "" });
  const failsReq = active.filter((r) => r.ratio < r.required);
  const fails45 = active.filter((r) => r.required === 4.5 && r.ratio < 4.5);
  const fails30 = active.filter((r) => r.ratio < 3.0);
  const fmtRow = (r) => `${r.ratio}/${r.required} ${r.kind} "${r.text.slice(0, 30)}" ${r.fg}->${r.bg}${r.cls ? ` .${String(r.cls).split(" ")[0]}` : ""}`;
  return [
    `${name} [scheme=${snap.scheme}] body bg=${snap.body.bg} color=${snap.body.color}`,
    `  rows=${snap.rows.length} active=${active.length} disabled(excluded)=${disabled.length} parseErrors=${errs.length}`,
    `  minRatio(active)=${min.ratio} ("${String(min.text).slice(0, 40)}")`,
    `  belowRequired: ${failsReq.length}${failsReq.length ? " ->\n    " + failsReq.map(fmtRow).join("\n    ") : ""}`,
    `  below4.5(text): ${fails45.length}${fails45.length ? " -> " + fails45.map((r) => `${r.ratio} "${r.text.slice(0, 30)}"`).join(" | ") : ""}`,
    `  below3.0(any): ${fails30.length}${fails30.length ? " -> " + fails30.map((r) => `${r.ratio} ${r.kind} "${r.text.slice(0, 30)}"`).join(" | ") : ""}`,
    ...(errs.length ? [`  ERRORS: ${errs.map((r) => r.error).join(" | ")}`] : []),
    ...(disabled.length ? [`  disabled: ${disabled.map((r) => `${r.ratio ?? "n/a"} "${r.text.slice(0, 20)}"`).join(" | ")}`] : []),
  ].join("\n");
};

const lines = [
  `LIVE CONTRAST AUDIT  base=${BASE}`,
  summarize("upload", results.upload),
  ...(results.scene ? [summarize("scene", results.scene)] : []),
  ...(results.sceneError ? [`scene: ERROR ${results.sceneError}`] : []),
  `full results -> ${OUT}`,
];
console.log(lines.join("\n"));

const allActive = [...(results.upload?.rows || []), ...(results.scene?.rows || [])]
  .filter((r) => !r.error && !r.disabled);
const gateFails = allActive.filter((r) => r.ratio < r.required);
if (GATE) {
  if (gateFails.length) {
    console.error(`GATE FAILED: ${gateFails.length} pairing(s) below WCAG threshold`);
    process.exit(1);
  }
  console.log("GATE PASSED: every active pairing meets its WCAG threshold");
}
process.exit(0);