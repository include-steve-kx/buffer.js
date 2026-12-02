# Multiplying character shadows

December 2, 2026. Windows, menus and panels on the playground, Computer and Playroom now cast semi-transparent shadows in the shared character buffer. This supersedes the earlier opaque ink silhouettes. The offset remains one cell right/down; the output remains HTML text.

Each shadow preserves the underlying glyph and multiplies both its foreground and background RGB channels by **0.7**. One shadow is 30% darkening; two leave approximately 49% of the original channel values. Independent window shadows stack in Z order, while an opaque window covers earlier shadows beneath its own image. The bottom-right corner is shaded once per object. Shadows do not create hit regions, so clicks reach the underlying control/window. Dock and menus retain their existing composition order.

![Text preserved below a window shadow](images/shadows.png)

## Implementation and cost

`src/shadows.js` supplies `shadowColor`, `shadowSpan` and `castWindowShadow`. `TextUI.box` uses them for shared panels, and Computer uses the same helpers for stable and transitioning windows. The existing `compositeWindow` shadow argument accepts a numeric opacity; a legacy truthy color argument enables the default neutral shadow.

Cell values already reside in JavaScript memory. A shadowed cell needs one model lookup and two color-cache lookups, followed by its existing Buffer write. Hex colors are converted numerically on a cache miss; a bounded 4,096-entry cache reuses the resulting strings. Other authored CSS colors use [relative sRGB expressions](https://www.w3.org/TR/css-color-5/#relative-sRGB), preserving alpha and flattening repeated expressions. Chrome's relative-color alpha serialization can differ by one 8-bit step; the browser fixture permits that quantization. There are no computed-style queries, scene readbacks or DOM reads in the shadow implementation.

The previous generic panel and animated-window paths filled a complete offset rectangle/strip image, most of which their own opaque body immediately covered. The new paths shade only the exposed silhouette. Stable rectangles touch roughly `width + height - 1` cells; bent animation strips subtract the current image's coverage before shading. A cell under several independent shadows is processed in each affected layer. This keeps correct occlusion without a separate whole-screen accumulation pass.

Color differences can split existing HTML style runs at shadow edges; no extra element is allocated per shadow or cell. Unchanged final lines still produce no DOM writes. The measured six-window wide fixture ended with 262 spans versus 261 before, and unchanged static renders wrote zero lines in both versions.

## Measured comparison

Production builds in installed headless Chrome on the Apple M1 Max, with fresh browser contexts. Twelve warmups and 100 samples per fixture. Values include character composition, DOM update and forced layout; they exclude paint/presentation, physical input latency and asynchronous program execution. Display effects and idle/motion are disabled in these fixtures only. The narrower viewport runs on the same computer, not mobile hardware.

| Viewport / character size | Fixture | Before median / p95 ms | After median / p95 ms |
| --- | --- | ---: | ---: |
| 1440 × 960 / 16px | One static window | 1.3 / 1.6 | 1.2 / 1.5 |
| 1440 × 960 / 16px | One Genie window | 1.7 / 2.5 | 1.6 / 2.3 |
| 1440 × 960 / 16px | Six static windows | 3.4 / 3.8 | 3.1 / 3.5 |
| 1440 × 960 / 16px | Six Genie windows | 3.9 / 5.4 | 3.6 / 5.0 |
| 390 × 844 / 24px | One static window | 0.3 / 0.5 | 0.3 / 0.6 |
| 390 × 844 / 24px | One Genie window | 0.5 / 0.9 | 0.4 / 0.8 |
| 390 × 844 / 24px | Six static windows | 0.9 / 1.2 | 0.8 / 1.2 |
| 390 × 844 / 24px | Six Genie windows | 1.1 / 1.7 | 1.0 / 1.6 |

These separate runs show little cost in the tested scenes; differences near 0.1ms are close to the timer resolution and should not be treated as a universal speedup. More windows, distinct authored colors and shadow overlaps can increase work. [Raw results and browser environment](shadow-benchmark.json).

Reproduce with a production preview on port 5183, then run `node tests/benchmark-shadows.mjs`. `SHADOW_URL`, `SHADOW_LABEL` and `SHADOW_OUTPUT` select the server, result label and output file. The recorded baseline used source `c2eeb12`; the same harness was run against both builds. `tests/capture-shadows.mjs` generates the theme/size matrix; set `SHADOW_URL` to the production server to capture that build.

## Verification

Unit checks compare animated shadows with a shifted-silhouette reference over three transition styles and five visibility values. They verify exact exposed-cell lookup counts, clipping, glyph preservation, overlapping attenuation, alpha, short hex colors and the single corner. Browser checks verify underlying notebook text, Z ordering, click-through and actual CSS-color rendering across all three routes.

Completed checks: **72 unit tests**, the production build and **328 browser checks** passed, with **14 intentional browser-specific skips**. After removing the new color fixture's development-source import, that final fixture also passed against the production build in Chrome, WebKit and Firefox (three additional checks). All ten original captures were opened and inspected; no page errors or material visual defect were found. The single mechanical detector pass returned `[]`. Native Safari, physical touch/camera and display latency were not qualified.

Ten original captures cover all five themes, default display effects, desktop/tablet/narrow sizes, Playroom at fractional DPR and the playground. Capture fixtures disable idle and motion; five palette-inspection fixtures additionally bypass display effects. No default is changed by these fixtures. Full local artifacts remain under ignored `.impeccable/review/shadows/`; the selected screenshot's [provenance](images/SOURCES.md) is checked in. Historical DESIGN/token snapshots remain unchanged; PRODUCT and the surface brief record the superseding shadow behavior.
