# Cell-derived Bloom: implementation, visuals and performance

**Archived research.** The experimental methods in this report have been removed. The current app supports only **Original SVG** and **SVG soft glow**. Reproduction commands and implementation descriptions below apply to [revision 8f6ff34](https://github.com/include-steve-kx/buffer.js/tree/8f6ff34), not the current checkout. See [current display controls](display-effects.md).

Latest comparison: [bitmap and vector light inputs inside SVG](svg-input-bloom.md) measures both new inputs against Original SVG and the existing cell overlays in the same production run. Earlier results below retain their original conditions.

Implemented and measured December 2, 2026. **Original SVG remains the default.** The new cell-derived methods work without capturing the HTML image, and glyph detail looks close to Original SVG. They did **not** improve complete interaction performance on this Mac. With the default fisheye enabled, their measured main-thread cost was approximately **6–16% higher** than Original SVG across these workloads. The smaller light map is useful, but its cost is only part of the display pipeline.

Open **View → Display effects → Bloom → Method** in [Computer / Playroom](http://127.0.0.1:5180/computer.html?app=playroom) or the graphics playground. Select **Cell glow (coarse)** or **Cell glow (glyph detail)**. Strength, physical Spread and Brightness threshold apply to both. The existing Half/Quarter control applies only to the native HTML-capture GPU methods; cell methods have their own fixed coverage resolution. Nothing automatically changes a saved method.

![New methods in the existing shared-grid menu](images/cell-bloom/menu.png)

## What was implemented

Sharp text, windows, menus and selection still use the original row-batched HTML. One empty, pointer-transparent WebGL2 canvas draws **only the added light**. There is no DOM snapshot, full-screen pixel readback, duplicate character DOM or sharp-text WebGL renderer in this path.

| Method | Source of light | Glow-map detail | Main visual tradeoff |
| --- | --- | --- | --- |
| Original SVG | Browser-rasterized source image, bright extraction and blur | Browser-managed pixel surfaces | Reference appearance |
| SVG soft glow | Browser-rasterized source image, blur without bright extraction | Browser-managed pixel surfaces | More light, including dark surfaces; reduced panel contrast |
| Cell glow (coarse) | Final cell colors and cached whole-glyph coverage | One light value per cell | Broad rectangular halos and position-dependent local intensity |
| Cell glow (glyph detail) | Same cell colors, with a cached spatial coverage mask | 4 × 8 light samples per cell | Much closer glyph/halo shape; still an approximation |

For coverage `a`, foreground `F`, background `B`, and brightness extraction `E`:

```text
cell light = a × E(F over B) + (1 − a) × E(B)
```

`E` evaluates linear-light luminance, applies the same ramped cutoff as the reference, and stores premultiplied colored light plus glow alpha. The coverage weighting happens **after** extraction. For example, 10% white glyph coverage on black still contributes 10% white light when the cutoff is 25%; it does not become a 10%-gray cell that fails the cutoff. Glyph pixels are analyzed once and cached, rather than revisited for every cell on every frame. Detail retains where that coverage is within the glyph.

The final visible Buffer supplies characters, foregrounds and backgrounds after highlights, layered drawing and multiplying shadows. Color pairs are cached per threshold/theme. Only HTML rows that actually changed are inspected; changed X spans are uploaded, with bulk uploads for large edits. A two-character edit in the focused check uploaded **four bytes of glyph IDs**, with no new glyph rasterization. Stationary unchanged scenes issue no new glow draws/uploads and have no independent animation loop.

Font coverage profiles include family, weight, size, physical DPR, cell pitch and baseline; a bounded LRU retains six profiles. Unique glyphs are rasterized lazily into detached analysis canvases, with a 4096-glyph cap per profile. Font loading invalidates coverage. Changing the font, size, weight, DPR, theme, threshold or viewport rebuilds only the affected data. Rare CSS color expressions use a cached 1 × 1 color analysis surface, never page sampling.

Emission is generated into a small field, blurred in two separable, paired-sample Gaussian passes in RGBA16F, then converted and additively blended over the original HTML. Spread remains in physical framebuffer pixels. At the benchmark geometry, coarse used **175 × 44 = 7,700** light samples and detail **699 × 346 = 241,854**, versus **6,080,528** physical screen pixels. That is about **790× / 25× fewer field samples**, not a claim of equivalent speedup. Browser-managed SVG surface sizes were not measured.

Fisheye keeps its existing SVG pass on the HTML. The glow source uses the same displacement lookup before blurring, so the glow follows the bent image. LED/scanline/vignette stay after both. Picking, window interaction and the detached cursor retain their existing transforms.

WebGL2, floating-point render targets and additive CSS blending are capability-tested. Missing support, excessive texture sizes, initialization failure, exhausted glyph capacity or context loss restore Original SVG and show **SVG fallback active**. Mode switching, master bypass and disposal release textures/programs/targets and restore stage state. This does not depend on experimental HTML-in-canvas capture support.

## Complete interaction performance

**Apple M1 Max · Chrome 158.0.8127.89 · Metal/ANGLE · production bundle.** Viewport 1676 × 907 CSS pixels, DPR 2, physical output 3352 × 1814. Five variants × three workloads × lens off/on × three alternating forward/reverse rounds = **90 cases**, each with 12 warmup callbacks and 40 timed pointer updates. No concurrent tests or captures. Browser errors: **0**. Source base `78a8dff`; built asset names and SHA-256 values are recorded in the raw data.

All methods used strength 100%, spread 8 physical pixels, threshold 25% (soft SVG intentionally has no threshold). The original LED, scanline and vignette settings stayed enabled. Timed workloads used the actual app's passive-pointer patch path, animated axes and captured window dragging. Startup notifications expired before timing.

The following values are **mean main-thread task milliseconds per requested update**, averaged over the three rounds. They include app work, layout/style and surrounding browser main-thread tasks. **They are not complete frame time, hardware GPU time or input latency.**

With the default **8% fisheye on**:

| Method | Static Playroom + pointer | Animated axes + pointer | Window dragging |
| --- | ---: | ---: | ---: |
| Bloom off | 2.12 | 6.18 | 8.33 |
| Original SVG | 1.95 | 6.16 | 8.12 |
| SVG soft glow | 2.05 | 6.30 | 8.13 |
| Cell glow (coarse) | 2.21 | 6.60 | 8.59 |
| Cell glow (glyph detail) | 2.27 | 6.85 | 8.58 |

With **fisheye off**:

| Method | Static Playroom + pointer | Animated axes + pointer | Window dragging |
| --- | ---: | ---: | ---: |
| Bloom off | 3.03 | 5.88 | 7.94 |
| Original SVG | 1.99 | 5.99 | 8.20 |
| SVG soft glow | 2.01 | 5.99 | 8.06 |
| Cell glow (coarse) | 3.21 | 6.39 | 8.36 |
| Cell glow (glyph detail) | 2.99 | 6.32 | 8.23 |

Original SVG and soft glow remain close; the small differences do not establish a universal winner. Coarse and detail also do not have a consistent CPU ordering. The most visible regression in this measurement is static pointer movement with no lens: cell methods use roughly 3.0–3.2 ms/update versus about 2.0 ms for SVG. Removing a filter changes the browser's layer/painting path, so even Bloom Off can have higher main-thread cost while doing much less raster work.

The callback-interval p95 was **at most 16.8 ms** across all cases, with **zero intervals above 25 ms**. This headless scheduling result does not establish display FPS or prove that physical pointer motion feels identical. Three rounds and a single machine are limited evidence; animation phase, browser caching, thermal state and OS scheduling can move results. Raw records retain individual rounds, callback intervals, actual app frames and changed HTML lines.

## Why the small light map did not make the whole app faster

The cell model itself stayed inexpensive after warmup. The table separates CPU preparation from GL command submission; these figures are per requested update, averaged over both lens states and all three rounds.

| Cell method | Workload | Model/upload CPU ms | Draw submission CPU ms | Uploaded bytes/update |
| --- | --- | ---: | ---: | ---: |
| Cell glow (coarse) | static pointer | 0.085 | 0.061 | 76 |
| Cell glow (coarse) | animated axes | 0.092 | 0.044 | 2,385 |
| Cell glow (coarse) | window drag | 0.210 | 0.033 | 198,781 |
| Cell glow (glyph detail) | static pointer | 0.075 | 0.064 | 76 |
| Cell glow (glyph detail) | animated axes | 0.090 | 0.037 | 2,855 |
| Cell glow (glyph detail) | window drag | 0.215 | 0.034 | 198,781 |

Across all timed cell cases there were **zero page-pixel reads, zero new glyph rasterizations and zero render-target rebuilds**. The first cold build is separate: the frozen desktop analyzed 68 glyphs in about 14.3 ms of model preparation, including initial cell/color setup. This is not a steady per-frame cost; font changes can incur another build.

Nevertheless, HTML must still be painted. The new path also maintains a GL context, uploads changed data, submits passes and blends another layer over the display. The data show that avoiding full-image Bloom analysis does not remove enough surrounding work to win overall here. The trace does not attribute every remaining cost to a particular browser internal, so layer/compositing overhead is an explanation consistent with the measurements, not an isolated causal timing.

For example, **summed RasterTask work per requested update** with fisheye **off** was:

| Method | Static pointer | Animated axes | Window dragging |
| --- | ---: | ---: | ---: |
| Bloom off | 0.20 | 0.26 | 0.45 |
| Original SVG | 1.77 | 1.17 | 1.20 |
| SVG soft glow | 1.73 | 1.16 | 1.18 |
| Cell glow (coarse) | 0.14 | 0.24 | 0.40 |
| Cell glow (glyph detail) | 0.13 | 0.24 | 0.40 |

This is about **66–93% less traced raster work** for the new modes versus Original SVG across these cases. Some work has moved into GL/compositing; the complete CPU result still got worse or stayed similar. With fisheye on, all methods retain roughly **1.2–1.8 ms/update** of traced raster work in these workloads. The lens still filters the HTML display. Parallel task totals are workload indicators; never add them to main-thread or GPU measurements as serial frame latency.

Optional WebGL disjoint timer queries measured only the new glow draws, with no concurrent trace or interaction. Twenty draws, first four discarded, 16 retained samples per case; no disjoint condition. **These exclude HTML rasterization, CPU preparation and browser blending and are not directly comparable to SVG.**

| Cell method | Lens off GPU median / p95 ms | Lens on GPU median / p95 ms |
| --- | ---: | ---: |
| Cell glow (coarse) | 0.26 / 0.30 | 0.23 / 0.31 |
| Cell glow (glyph detail) | 0.23 / 3.49 | 0.23 / 2.70 |

Detail had occasional GPU-span outliers despite a similar median. This short isolated query run is diagnostic, not proof that a larger map is equally cheap in sustained use.

## Visual comparison

Same paused 3D axes at 3.2 seconds, fixed clock, Plex Mono Light 16px, 1001 × 777 CSS pixels at DPR 2. Default lens/masks and Bloom values. All four frozen captures were inspected after timing; the text/labels, window layout and sharp source remain aligned.

| Method | Frozen desktop | Color/text fixture | Observed result |
| --- | --- | --- | --- |
| Original SVG | [Image](images/cell-bloom/desktop-svg.png) | [Image](images/cell-bloom/swatches-svg.png) | Reference halo; preserves dark backgrounds |
| SVG soft glow | [Image](images/cell-bloom/desktop-svg-glow.png) | [Image](images/cell-bloom/swatches-svg-glow.png) | Much brighter blue/purple/gray surfaces, pale text on light panels |
| Cell glow (coarse) | [Image](images/cell-bloom/desktop-cell-glow.png) | [Image](images/cell-bloom/swatches-cell-glow.png) | Similar overall brightness but rectangular/streaked light; intensity varies with position in the coarse field |
| Cell glow (glyph detail) | [Image](images/cell-bloom/desktop-cell-detail.png) | [Image](images/cell-bloom/swatches-cell-detail.png) | Closest new variant to SVG; punctuation and highlights remain visible, with some local halo differences |

The nine-swatch fixture disables lens/masks and uses identical white text, punctuation, dark panel text, solid colors and white blocks. Away from glyphs, Original SVG and both new methods preserved theme blue **[16,22,125]**, gray **[128,128,128]**, dark green **[7,19,12]** and purple **[45,33,107]** at the sampled points. Soft glow changed them to **[29,44,250]**, **[255,255,255]**, **[20,41,25]** and **[91,67,213]**, respectively.

Measured light-panel dark-stroke/background ratios were **9.24 with Bloom off**, **8.11 Original SVG**, **1.81 soft glow**, **6.73 coarse**, and **7.51 glyph detail**. These are raster diagnostics in this fixture, not an accessibility audit. Bright panels contribute light in all thresholded modes; glyph detail retains substantially more dark-text contrast than soft glow.

Final RGB error versus Original SVG, on the same fixture (units are 0–255 channel values):

| Alternative | Whole-image mean absolute RGB error | Error within union of visible glow | Added display RGB versus reference |
| --- | ---: | ---: | ---: |
| SVG soft glow | 25.38 | 44.83 | 4.74× |
| Cell glow (coarse) | 1.52 | 5.54 | 1.09× |
| Cell glow (glyph detail) | 0.35 | 1.58 | 1.04× |

The whole-image score includes unaffected pixels, and the glow mask differs by method. These are non-perceptual fixture measurements, not a universal visual-quality ranking. Local differences matter: one white-block halo on black measured 85 in Original SVG, 150 in soft glow, 12 in coarse and 88 in detail. Coarse preserves average emission better than local shape; its lower resolution is visible even when total added light is similar.

Coverage masks also approximate browser text painting. Antialiased foreground/background mixtures are represented by coverage-weighted endpoint emission, rather than thresholding every antialiased pixel. Baseline/metrics are shared, but subpixel raster phase, glyph overhangs and colored emoji are not exact. Detailed masks reduce spatial error, not these model limitations. This is a display approximation suitable for experimentation, not a pixel-identical SVG replacement.

## Recommendation

Keep **Original SVG** as the default on this Mac. Try **Cell glow (glyph detail)** for the closest appearance among the new methods; it demonstrates the proposed data-driven emission path but is not currently a performance recommendation. Coarse is useful for a deliberately blockier glow. Soft SVG remains a brighter aesthetic with no consistent interaction advantage here.

For lower display workload, disabling Bloom removes its glow passes, and disabling fisheye removes the remaining full-screen warp. Reducing a nonzero strength changes appearance without reducing pass count or resolution. The next optimization should target measured layer damage/compositing or pointer-triggered updates rather than assume another blur kernel will fix responsiveness. Any proposal to exclude cursor-target highlights from Bloom changes the visual contract and needs a separate comparison; it was not done here.

## Scoped validation

The final production bundle passed the focused new cell cases and directly affected SVG lifecycle, native-backend cancellation/fallback and pointer-patch checks. Additional scoped checks covered CSS-color changes and simulated cell-context loss. WebKit checked colored cell halos and unsupported-graphics SVG fallback. Unit checks covered emission-before-coverage math, transparent colors, area integration at fractional extents, Gaussian normalization, method validation/menu defaults and legacy direct Pixel mutation. No unrelated suites were run.

Coverage includes both interfaces, real colored halos, punctuation/baseline/cache reuse, final highlighted/shadowed backgrounds, partial glyph-ID uploads, CSS variables without changed HTML rows, font/weight/resize/fractional DPR, unchanged picking, mode switching, master bypass, static idling and resource cleanup. Engine WebKit is not native Safari/device qualification; Firefox and other hardware were not tested in this change.

## Reproduce and APIs

Build once and start an isolated preview:

```sh
npm run build
npm exec vite -- preview --host 127.0.0.1 --port 5183 --strictPort
```

Then, with no concurrent captures or checks:

```sh
npm run benchmark:cell-bloom
# Only after timing finishes:
node tests/capture-cell-bloom.mjs
```

`CELL_PERF_URL`, `CELL_PERF_OUTPUT`, `CELL_PERF_STEPS` and `CELL_PERF_ROUNDS` customize the benchmark. Defaults are port 5183, 40 updates and three rounds. It uses a temporary browser profile, simulated pointer input and synthetic app windows; it does not read user documents or change the regular browser's saved preferences.

```js
// Computer / its Playroom app; persists through the normal preference API.
await bufferComputer.setSetting('display', { bloomMethod: 'cell-detail' });
// Graphics playground.
await bufferDesktop.setDisplayEffects({ bloomMethod: 'cell-glow' });
```

`screen.display.activeMethod` reports the actual backend (including fallback), and `screen.display.cellBloom?.stats` exposes cumulative frames, inspected/changed cells, upload bytes, glyph cache misses, CPU preparation/submission and target builds. `screenPixelReads` is zero in the implemented path; glyph/color-analysis reads are described separately above.

Source: [emission math](https://github.com/include-steve-kx/buffer.js/blob/8f6ff34/src/cell-emission.js), [glyph/color caches](https://github.com/include-steve-kx/buffer.js/blob/8f6ff34/src/cell-glyphs.js), [cell renderer](https://github.com/include-steve-kx/buffer.js/blob/8f6ff34/src/cell-bloom.js), [shaders](https://github.com/include-steve-kx/buffer.js/blob/8f6ff34/src/cell-bloom-shaders.js), [benchmark](https://github.com/include-steve-kx/buffer.js/blob/8f6ff34/tests/benchmark-cell-bloom.mjs), [visual capture](https://github.com/include-steve-kx/buffer.js/blob/8f6ff34/tests/capture-cell-bloom.mjs). Complete evidence: [90-case performance JSON](cell-bloom-benchmark.json), [visual measurements JSON](cell-bloom-visuals.json). Earlier experiments: [pixel methods](bloom-methods.md), [Original SVG vs soft glow](svg-bloom-comparison.md).

Primary technical references: [floating-point WebGL render targets](https://developer.mozilla.org/en-US/docs/Web/API/EXT_color_buffer_float), [additive CSS blending](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/mix-blend-mode), [SVG filter semantics](https://www.w3.org/TR/filter-effects-1/), [FreeType font-cache model](https://freetype.org/freetype2/docs/reference/ft2-cache_subsystem.html). Measurements above are local results, not performance claims from these references.
