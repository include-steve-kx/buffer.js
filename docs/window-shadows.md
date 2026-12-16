# Multiplying character shadows

December 2, 2026. Windows, menus and panels on all three routes cast semi-transparent multiplying shadows in the shared HTML character buffer. The current revision surrounds every edge and fades with distance, superseding the earlier uniform bottom/right silhouette.

Each shadow preserves the underlying glyph and attenuates foreground/background RGB according to its distance from the visible window. The strongest opacity is 30%, falling smoothly to zero over two cell heights, with X corrected using the measured character-cell aspect. Animated windows use their actual strip silhouette. Independent shadows multiply in Z order; corners and neighboring strips do not shade a cell repeatedly for the same object. Opaque window content covers earlier shadows, and shadow cells remain click-through.

![Text preserved under an all-around gradient shadow](images/refined-desktop.png)

## Current implementation

`src/shadows.js` supplies `shadowColor`, `shadowSpan`, `shadowFalloff`, `castWindowShadow` and `castShadowStrips`. `TextUI.box` shares them with Computer's stable/animated windows. A numeric `compositeWindow` shadow argument selects maximum opacity; a legacy truthy color argument enables the default neutral shadow.

Cell colors live in JavaScript memory. Hex transforms use a bounded 4,096-entry cache; other authored CSS colors use flattened [relative sRGB expressions](https://www.w3.org/TR/css-color-5/#relative-sRGB) that preserve alpha. There are no computed-style queries, scene readbacks or DOM reads in the shadow implementation. Exposed halo cells are sampled once per object. Color changes can split existing style runs; no per-cell shadow elements are added. Unchanged final lines retain zero DOM writes.

Playground annotations avoid the enlarged tool/panel halos so their theme highlights remain readable. The broader halo adds work compared with the old offset. See the [current feature and performance report](desktop-refinement.md) for its measurements, Draw overlays, Dock captions, dated menu bar and Search.

## Earlier offset-shadow comparison

The following table and `shadow-benchmark.json` record the earlier uniform bottom/right revision, not the current all-around halo.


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

Current unit fixtures compare animated halos against an independent dense distance-to-silhouette oracle. They check all four edges, monotonic distance falloff, symmetry, clipping, glyph/alpha preservation, overlap and single reads per affected cell. Browser checks verify notebook content through shadows, click-through, Z order and actual authored CSS-color rendering across all routes.

Current results, the independent visual/correctness reviews and capture reproduction are in the [desktop-refinement report](desktop-refinement.md#verification-and-reproduction). The historical offset revision's 72 unit / 328 browser checks remain recorded in the publication history. Native Safari, physical touch/camera and input-to-photon latency are not established by these engine tests.
