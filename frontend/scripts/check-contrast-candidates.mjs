// WCAG contrast gate for PhotoScene palette candidates (task photoscene-frontend-001, AC5).
// Pure computation, no dependencies, no browser: real sRGB relative luminance + WCAG 2.x
// contrast ratios (same math as the shopApp live-audit reference, applied pre-commit).
//
// Usage: node scripts/check-contrast-candidates.mjs
//
// Two groups:
//   baseline   — pairings that exist in the CURRENT source (pre-fix). Informational:
//                records the real "before" ratios quoted in IMPLEMENTATION.md.
//   candidates — proposed NEW colors. These GATE: exit code 1 if any candidate FAILs,
//                so a hex value is proven to pass BEFORE it is applied to globals.css.
//                Entries with group:"any" form a slot: the slot passes iff >=1 member passes
//                (used where several candidate hexes compete for one role).
//
// Thresholds (WCAG 2.1): 4.5 normal text (1.4.3 AA), 3.0 large text (>=24px, or >=18.66px
// bold) and non-text UI component boundaries (1.4.11 AA). No pairing below uses large text:
// the smallest UI text here is 12-14px, buttons are 14px/600 (< 18.66px bold).
//
// Alpha handling: rgba foregrounds/backgrounds are composited (source-over) onto the
// stated backdrop before ratio computation — exactly how the browser renders them.

/* ------------------------------ WCAG math ------------------------------ */

const lin = (v) => {
  v /= 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};
const luminance = ({ r, g, b }) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrastRatio = (c1, c2) => {
  const l1 = luminance(c1);
  const l2 = luminance(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};
// source-over composite of fg (with alpha) onto opaque bg
const over = (fg, bg) => ({
  r: fg.r * fg.a + bg.r * (1 - fg.a),
  g: fg.g * fg.a + bg.g * (1 - fg.a),
  b: fg.b * fg.a + bg.b * (1 - fg.a),
  a: 1,
});
const hex = (h) => {
  const m = h.replace("#", "");
  const full = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
  return { r: parseInt(full.slice(0, 2), 16), g: parseInt(full.slice(2, 4), 16), b: parseInt(full.slice(4, 6), 16), a: 1 };
};
const rgba = (r, g, b, a) => ({ r, g, b, a });
const WHITE = { r: 255, g: 255, b: 255, a: 1 };
const fmt = (c) => `rgb(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)})`;

/* ------------------------------ pairings ------------------------------ */

const BG = "#0b0e12"; // app background (.bg-surface-dark / --background) — everywhere below

// Composite a semi-transparent layer stack over an opaque base (bottom-up list order:
// each entry paints OVER the accumulation so far). Returns final opaque color.
const composite = (base, layers) => layers.reduce((acc, l) => over(l, acc), base);

const BASELINE = [
  { id: "btn-primary text (CONFIRMED DEFECT)", fg: hex("#F5F3F7"), bg: hex("#C44D6B"), threshold: 4.5, note: ".btn-primary 14px/600" },
  { id: "layout/upload body text", fg: hex("#1C1A22"), bg: hex(BG), threshold: 4.5, note: "text-text-primary on bg-surface-dark" },
  { id: "UploadForm muted text /50", fg: rgba(28, 26, 34, 0.5), bg: hex(BG), threshold: 4.5, note: "text-text-primary/50 composited on bg" },
  { id: "Remove button text", fg: hex("#C44D6B"), bg: hex(BG), threshold: 4.5, note: "text-accent 12px" },
  { id: "SceneStatus 'Processing' text", fg: hex("#2E4A8C"), bg: hex(BG), threshold: 4.5, note: "text-primary" },
  { id: "spinner top border (UI)", fg: hex("#2E4A8C"), bg: hex(BG), threshold: 3.0, note: "WCAG 1.4.11 non-text" },
  { id: "HUD top chip text (WORST CASE: bright 3D behind)", fg: rgba(255, 255, 255, 0.8), bg: composite(WHITE, [rgba(0, 0, 0, 0.4)]), threshold: 4.5, note: "text-white/80 on bg-black/40 over white scene" },
  { id: ".scene-hud text (WORST CASE: bright 3D behind)", fg: rgba(255, 255, 255, 0.9), bg: composite(WHITE, [rgba(0, 0, 0, 0.6)]), threshold: 4.5, note: "rgba(255,255,255,.9) on rgba(0,0,0,.6) — expected to PASS, kept as-is" },
  { id: "dropzone default border (UI)", fg: rgba(46, 74, 140, 0.4), bg: hex(BG), threshold: 3.0, note: "rgba(46,74,140,.4) dashed 2px" },
  { id: "dropzone-active border (UI)", fg: hex("#C44D6B"), bg: composite(hex(BG), [rgba(196, 77, 107, 0.1)]), threshold: 3.0, note: "border over rgba(196,77,107,.1) fill" },
];

const CANDIDATES = [
  { id: "text-on-dark #F5F3F7", fg: hex("#F5F3F7"), bg: hex(BG), threshold: 4.5, note: "--color-text-on-dark" },
  { id: "text-on-dark @0.7", fg: rgba(245, 243, 247, 0.7), bg: hex(BG), threshold: 4.5, note: "muted variant /70" },
  { id: "text-on-dark @0.6", fg: rgba(245, 243, 247, 0.6), bg: hex(BG), threshold: 4.5, note: "muted variant /60" },
  { id: "text-on-dark @0.5", fg: rgba(245, 243, 247, 0.5), bg: hex(BG), threshold: 4.5, note: "muted variant /50 (lowest allowed)" },
  { id: "accent-on-dark #E8829B", fg: hex("#E8829B"), bg: hex(BG), threshold: 4.5, note: "--color-accent-on-dark (Remove button)" },
  { id: "primary-on-dark #7C9FE8 (text)", fg: hex("#7C9FE8"), bg: hex(BG), threshold: 4.5, note: "--color-primary-on-dark (Processing text)" },
  { id: "primary-on-dark #7C9FE8 (spinner UI)", fg: hex("#7C9FE8"), bg: hex(BG), threshold: 3.0, note: "spinner border-top (1.4.11)" },
  { id: "btn-primary bg", fg: hex("#F5F3F7"), bg: hex("#6E2638"), threshold: 4.5, note: "text on --color-accent-dark" },
  { id: "btn-primary hover bg", fg: hex("#F5F3F7"), bg: hex("#4E1A28"), threshold: 4.5, note: "text on hover #4E1A28" },
  { id: "HUD top chip text (worst case)", fg: hex("#FFFFFF"), bg: composite(WHITE, [rgba(0, 0, 0, 0.7)]), threshold: 4.5, note: "text-white on bg-black/70 over white scene" },
  // danger/error text: several competing candidates for one slot — slot passes iff >=1 passes
  { id: "status-error text [slot:any]", fg: hex("#E8829B"), bg: hex(BG), threshold: 4.5, group: "any", note: "candidate A (= accent-on-dark)" },
  { id: "status-error text [slot:any]", fg: hex("#F16A7E"), bg: hex(BG), threshold: 4.5, group: "any", note: "candidate B" },
  { id: "status-error text [slot:any]", fg: hex("#FF6B6B"), bg: hex(BG), threshold: 4.5, group: "any", note: "candidate C" },
  { id: "status-error text [slot:any]", fg: hex("#FF7A85"), bg: hex(BG), threshold: 4.5, group: "any", note: "candidate D" },
  // dropzone default border: competing alphas of primary-on-dark — ONE slot, passes iff >=1 passes
  { id: "dropzone border @0.5", slot: "dropzone-border", fg: rgba(124, 159, 232, 0.5), bg: hex(BG), threshold: 3.0, group: "any", note: "rgba(124,159,232,.5)" },
  { id: "dropzone border @0.65", slot: "dropzone-border", fg: rgba(124, 159, 232, 0.65), bg: hex(BG), threshold: 3.0, group: "any", note: "rgba(124,159,232,.65)" },
  { id: "dropzone border @0.8", slot: "dropzone-border", fg: rgba(124, 159, 232, 0.8), bg: hex(BG), threshold: 3.0, group: "any", note: "rgba(124,159,232,.8)" },
];

/* ------------------------------ run ------------------------------ */

const run = (rows) =>
  rows.map((row) => {
    // Composite any alpha'd foreground onto its (possibly already composited) backdrop
    // before computing the ratio — luminance() ignores alpha, and the browser blends.
    const fgEffective = row.fg.a < 1 ? over(row.fg, row.bg) : row.fg;
    const ratio = contrastRatio(fgEffective, row.bg);
    const pass = ratio >= row.threshold;
    return { ...row, ratio: Math.round(ratio * 100) / 100, pass };
  });

const printTable = (title, results) => {
  console.log(`\n== ${title} ==`);
  console.log("ratio  thr  verdict  pairing");
  for (const r of results) {
    const fg = r.fg.a < 1 ? `${fmt(r.fg)}@${r.fg.a}` : fmt(r.fg);
    console.log(
      `${String(r.ratio).padStart(5)}  ${r.threshold.toFixed(1)}  ${r.pass ? "PASS  " : "FAIL  "}  ${r.id}: ${fg} on ${fmt(r.bg)}${r.note ? `  [${r.note}]` : ""}`
    );
  }
};

const baseline = run(BASELINE);
const candidates = run(CANDIDATES);
printTable("BASELINE (current source, pre-fix — informational)", baseline);
printTable("CANDIDATES (proposed fixes — gate)", candidates);

// "any" slots: slot passes iff >=1 member passes; individual FAIL lines within a passing
// slot are informational competition, not gate failures.
const slotKey = (r) => r.slot ?? r.id;
const slots = new Map();
for (const r of candidates) {
  if (r.group !== "any") continue;
  if (!slots.has(slotKey(r))) slots.set(slotKey(r), []);
  slots.get(slotKey(r)).push(r);
}
const slotPass = new Map();
for (const [k, members] of slots) slotPass.set(k, members.some((m) => m.pass));

const gateFailures = candidates.filter((r) => {
  if (r.group === "any") return !slotPass.get(slotKey(r));
  return !r.pass;
});
// de-dupe any-slot members for reporting (one line per failing slot)
const seen = new Set();
const gateFailureRows = gateFailures.filter((r) => (seen.has(slotKey(r)) ? false : (seen.add(slotKey(r)), true)));

console.log("\n== SUMMARY ==");
for (const [k, v] of slotPass) console.log(`slot "${k}" -> ${v ? "PASS (>=1 candidate passes)" : "FAIL (no candidate passes)"}`);
const baseFails = baseline.filter((r) => !r.pass);
console.log(`baseline: ${baseline.length} pairings, ${baseFails.length} below threshold (expected — these are the defects being fixed)`);
console.log(`candidates: ${candidates.length} checked, ${gateFailureRows.length} gate failures`);
if (gateFailureRows.length) {
  console.log("GATE FAILED:");
  for (const r of gateFailureRows) console.log(`  - ${r.id}: ${r.ratio} < ${r.threshold}`);
  process.exit(1);
}
console.log("GATE PASSED: all candidate colors meet their WCAG thresholds — safe to apply.");
process.exit(0);