# Visual Design — PhotoScene

## Palette (golden-angle derived, same method as warehouse-3d)
Base hue: deep indigo/blue (210°) — evokes depth, night sky, camera/lens
association. Accent derived via the golden angle (137.5°) rotation:
210° + 137.5° = 347.5° (a warm rose/coral) — complementary-feeling but
not a harsh clash, fitting a "photo becomes a world" product.

- Primary (indigo): #2E4A8C — hsl(210°, 55%, 36%)
- Primary dark: #16244A — hsl(210°, 55%, 18%)
- Accent (rose/coral, 347.5° via golden angle): #C44D6B — hsl(347.5°,
  50%, 52%)
- Accent dark: #6E2638 — hsl(347.5°, 50%, 26%)
- Light surface/text-on-dark: #F5F3F7 — hsl(260°, 15%, 96%)
- Dark text/text-on-light: #1C1A22 — hsl(260°, 15%, 11%)

## WCAG requirement (same lesson as ShopApp's contrast bug)
Before using any color pair for text-on-background, compute the real
contrast ratio — do not assume primary/accent backgrounds can safely
carry light text without checking. Per ShopApp's finding: mid-saturation
accent colors often fail AA for light-on-color pairings; prefer dark
text on light/mid backgrounds, light text only on the darkest variants.
Verify, don't assume — same standard as every other claim in this
project.

## Tone
Cinematic, a little moody (dark background, the uploaded photo as the
visual centerpiece) rather than bright/playful — this is a "step into a
photograph" product, not a shopping app.
