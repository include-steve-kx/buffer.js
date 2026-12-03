# Bitmap and vector cell-light inputs inside SVG

**Archived research.** The experimental methods in this report have been removed. The current app supports only **Original SVG** and **SVG soft glow**. Reproduction commands and implementation descriptions below apply to [revision 8f6ff34](https://github.com/include-steve-kx/buffer.js/tree/8f6ff34), not the current checkout. See [current display controls](display-effects.md).

Implemented and measured December 2, 2026. **Both methods work, look close to Original SVG in frozen scenes, and are slower in this experiment. Keep Original SVG as the default.** Feeding known cell light into the same filter removes the visible WebGL overlay, but adds image-delivery or SVG-path rasterization costs. One SVG filter still uses intermediate images; it does not imply one cheap rendering operation.

Try **View → Display effects → Bloom → Method → SVG bitmap input / SVG vector input** in [Computer / Playroom](http://127.0.0.1:5180/computer.html?app=playroom) or the graphics playground. Existing Strength, physical Spread and Brightness threshold apply. Half/Quarter remains specific to native HTML-capture GPU modes; these two inputs use fixed 4 × 8 coverage per cell. Defaults and saved method choices remain authoritative.

![New choices in the shared character menu](images/svg-input-bloom/menu.png)

## Rendering and update behavior

```text
HTML source → existing SVG fisheye ──────────────────────────┐
                                                            ├→ SVG add → display masks → screen
cached cell emission → feImage → matching fisheye → SVG blur ┘
```

All visible characters, controls, windows and selections remain the original HTML. Both methods bypass the original bright-mask/color-extraction primitives and provide their own already-extracted colored light through `feImage`. SVG handles blur and additive composition. No extra visible canvas, duplicate character DOM, HTML capture or page-pixel readback is used.

Both reuse final cell foreground/background colors after highlights/shadows and the existing font coverage cache. Emission is thresholded before coverage weighting. Each 4 × 8 tile is encoded as straight sRGB plus alpha for image input, then SVG blurs in linear RGB and adds light in sRGB, matching the reference's pipeline. At the benchmark size the input is **699 × 346** samples, compared with **3352 × 1814** physical output pixels. The existing coarse overlay uses one light sample per cell. This comparison holds detailed coverage constant for the two new input formats; it does not test every possible input resolution.

| Input | Implementation | Update and cleanup |
| --- | --- | --- |
| SVG bitmap input (`svg-bitmap`) | Write known RGBA values into a detached small 2D canvas; export PNG with `toBlob`; preload the image and set `feImage.href` | Request `willReadFrequently:true` for the CPU-produced map. One export is in flight; newer changes coalesce. Epochs discard stale font/geometry/threshold results, retained blob URLs are revoked, and pending callbacks cannot modify a disposed display. The last committed image remains until a newer one is ready, so glow can trail moving HTML. |
| SVG vector input (`svg-cells`) | Group horizontal RGBA runs into reusable paths per changed light-map scanline, referenced from hidden SVG definitions | Reuse path elements and change only affected paths. Alternate **two** reference IDs to refresh WebKit's cached `feImage`, avoiding an unbounded list of IDs. Generate paths in final coordinates to avoid transformed-reference differences between engines. |

Only actual changed HTML rows are inspected. Identical emitted pixels cause no export/path update. There is no independent animation loop. Font/DPR/geometry/theme/threshold changes invalidate the affected data; cell/coverage/color caches remain bounded. Fields above four million samples and vector sources above 100,000 color paths visibly fall back to Original SVG. Bitmap export/load failure also restores SVG and reports **SVG fallback active**. Master bypass, mode switches and disposal remove the input sources and callbacks.

The original SVG source branch, displacement lookup, pointer transforms, masks and detached cursor remain in place. Glow and sharp HTML share the same lens map; the brightness analysis never includes masks. Two additional methods extend the validated catalog to nine without changing Original SVG's default graph.

## Complete production performance

**Apple M1 Max, Chrome 158.0.8127.89, Metal/ANGLE.** One production page, 1676 × 907 CSS pixels at DPR 2 (**3352 × 1814 physical**). Six variants × three workloads × lens off/on × three alternating forward/reverse rounds = **108 final cases**, with 12 warmup callbacks and 40 timed pointer updates per case. Default LED/scanline/vignette remain enabled; Bloom strength 1, spread 8 physical pixels, threshold .25. Browser errors: **0**. No concurrent checks or captures ran during timing. Source parent: `f30cc24`; final built asset names and SHA-256 values are in the raw record.

Values below are **mean main-thread task milliseconds per requested update**, averaged across the three rounds. They include app work, layout/style and browser main-thread tasks, including final bitmap publication drain. They are **not** complete frame time, hardware GPU duration or physical input latency. Animation phases and app-frame counts can vary; all individual samples remain available.

Default **8% fisheye enabled**:

| Method | Static Playroom + pointer | Animated axes + pointer | Window dragging |
| --- | ---: | ---: | ---: |
| Bloom off | 2.17 | 5.93 | 9.09 |
| Original SVG | 2.20 | 5.59 | 8.80 |
| Cell glow (coarse) | 3.40 | 7.54 | 9.09 |
| Cell glow (glyph detail) | 2.50 | 7.46 | 8.75 |
| SVG bitmap input | 5.29 | 9.71 | 14.03 |
| SVG vector input | 6.34 | 11.26 | 38.22 |

**Fisheye disabled**:

| Method | Static Playroom + pointer | Animated axes + pointer | Window dragging |
| --- | ---: | ---: | ---: |
| Bloom off | 2.72 | 6.54 | 8.41 |
| Original SVG | 2.08 | 6.30 | 9.12 |
| Cell glow (coarse) | 3.58 | 6.29 | 9.35 |
| Cell glow (glyph detail) | 3.18 | 6.52 | 8.89 |
| SVG bitmap input | 5.80 | 9.58 | 13.97 |
| SVG vector input | 6.62 | 9.68 | 38.47 |

Bitmap input costs roughly **1.6–2.4× Original SVG's main-thread work** with the default lens. Vector input costs roughly **2.0–4.3×**, especially during dragging. The small ordering differences among Original SVG and existing cell overlays in individual workloads are not robust new speed claims; the new inputs' much larger costs are consistent across rounds.

A smaller input also does not force SVG's blur/intermediate surfaces to remain that small. The browser resamples/rasterizes the input into its filter coordinate system. The existing cell overlays keep their blur buffers explicitly small, whereas the new paths trade the separate overlay for image loading or vector rasterization inside SVG. The exact internal surface sizes and GPU time of browser-managed SVG were not measured.

### Preparation versus browser work

Mean CPU milliseconds per requested update with fisheye on. Encode CPU includes writing/export submission, **not** asynchronously executed PNG work. Publish CPU includes path generation/DOM writes for vector input or href publication for bitmap. These are diagnostic portions of the whole CPU result above, not extra costs to add to it.

| Input | Workload | Cell-map CPU | Export-submit CPU | Publish/path CPU | Path writes/update |
| --- | --- | ---: | ---: | ---: | ---: |
| SVG bitmap input | static pointer | 0.29 | 0.08 | 0.05 | 0 |
| SVG bitmap input | animated axes | 0.90 | 0.08 | 0.04 | 0 |
| SVG bitmap input | window drag | 3.67 | 0.04 | 0.02 | 0 |
| SVG vector input | static pointer | 0.27 | 0.00 | 0.78 | 8 |
| SVG vector input | animated axes | 1.12 | 0.00 | 1.34 | 105 |
| SVG vector input | window drag | 3.80 | 0.00 | 13.45 | 3,525 |

Across all timed new-input cases, **one previously unseen glyph was rasterized**; all other glyph coverage was reused. There were **zero field reallocations and zero page-pixel reads**. Glyph coverage and rare CSS-color parsing still have their documented small analysis reads outside scene capture. Dragging changes many cells: the detailed field requires more CPU preparation, and vector input changes thousands of path descriptions per update. The SVG engine then has to rasterize those paths as an input image. Tiny cached glyph data alone does not eliminate that work.

### Publication delay and scheduling

Bitmap export is asynchronous. Averaging only enqueue CPU would hide a stale glow image. The table measures elapsed time from a prepared light-map update to its `href` publication, combining the three lens-on rounds. It includes encoding/loading/queueing, **ends before browser presentation**, and is not input-to-photon latency. Export wall time overlaps other work and must not be added to CPU time.

| Input | Workload | Publication median / p95 ms | Worst ms | Committed images / light updates |
| --- | --- | ---: | ---: | ---: |
| SVG bitmap input | static pointer | 20.5 / 87.0 | 158.6 | 114 / 117 |
| SVG bitmap input | animated axes | 19.2 / 95.5 | 260.9 | 108 / 123 |
| SVG bitmap input | window drag | 25.7 / 158.2 | 618.0 | 58 / 102 |
| SVG vector input | static pointer | 0.7 / 1.5 | 1.8 | 117 / 117 |
| SVG vector input | animated axes | 1.3 / 2.3 | 2.9 | 122 / 122 |
| SVG vector input | window drag | 16.5 / 19.5 | 21.7 | 102 / 102 |

Coalescing preserves the newest state instead of allowing an unbounded export queue, but skips intermediate glow images. Identical lighting does not count as a light update; counts also include final drain and may cross a warmup boundary. Vector publication is synchronous and has no PNG queue, but its publication time excludes the browser's subsequent source-image rasterization and filter work.

Callback intervals from the full final run, combining all workloads and both lens states:

| Method | Callback median / p95 ms | Gaps over 25 ms |
| --- | ---: | ---: |
| Bloom off | 16.7 / 16.8 | 7 / 702 |
| Original SVG | 16.7 / 50.0 | 106 / 702 |
| Cell glow (coarse) | 16.7 / 16.8 | 18 / 702 |
| Cell glow (glyph detail) | 16.7 / 16.8 | 16 / 702 |
| SVG bitmap input | 16.7 / 66.6 | 156 / 702 |
| SVG vector input | 33.4 / 133.3 | 495 / 702 |

There were long stalls in this run, **including Original SVG**. None were discarded. This prevents attributing every stall solely to a new method or claiming precise real-display FPS. New vector input had many more long gaps; bitmap input had significant publication tails. Headless Chrome, OS scheduling, shared graphics resources and method-order effects limit interpretation. The large whole-path CPU regressions remain visible; small differences between baseline methods should not be generalized from this run. Hardware GPU execution, native Safari, Firefox, sustained camera sources and physical pointer/display latency were not qualified.

## Bitmap backing investigation

The initial implementation used an ordinary 2D canvas request. Its first 108-case run showed large intermittent bitmap CPU/export spikes. A separate **eight-case**, reversed-order probe compared that request with `willReadFrequently:true` on static pointer movement and window dragging. The hint substantially reduced main-thread cost in that probe, so the shipped version requests it and all primary tables above were measured again on the final build.

This is evidence that canvas backing/readback policy matters, not proof that a particular GPU transfer caused every stall. The hint does not promise a specific browser backend. Async export/publication tails still occur. Archived evidence: [initial run](svg-input-bloom-initial-benchmark.json), [focused canvas probe](svg-input-canvas-probe.json), [reproducible probe script](https://github.com/include-steve-kx/buffer.js/blob/8f6ff34/tests/benchmark-svg-input-canvas.mjs). Do not mix their numbers into the final comparison.

## Frozen visual comparison

Same paused axes at 3.2 seconds, fixed clock, Plex Mono Light 16px, 1001 × 777 CSS pixels, DPR 2, default lens/masks and Bloom. The final five desktops, both new color/text fixtures, existing overlays and method menu were visually inspected after timing. Layout, labels and source glyph positions remain aligned. Both new methods look close to Original SVG, and avoid the rectangular streaks of the coarse overlay. Their small differences are most visible near punctuation, bright blocks and dark text on bright panels.

| Method | Frozen desktop | Identical color/text fixture | Appearance |
| --- | --- | --- | --- |
| Original SVG | [Image](images/svg-input-bloom/desktop-svg.png) | [Image](images/svg-input-bloom/swatches-svg.png) | Reference |
| SVG bitmap input | [Image](images/svg-input-bloom/desktop-svg-bitmap.png) | [Image](images/svg-input-bloom/swatches-svg-bitmap.png) | Close to reference when settled; PNG/coverage approximation and delayed publication during motion |
| SVG vector input | [Image](images/svg-input-bloom/desktop-svg-cells.png) | [Image](images/svg-input-bloom/swatches-svg-cells.png) | Close to reference; SVG rasterization of tile edges differs slightly from bitmap interpolation |
| Cell glow (coarse) | [Image](images/svg-input-bloom/desktop-cell-glow.png) | [Image](images/svg-input-bloom/swatches-cell-glow.png) | Broader rectangular halos and uneven local intensity |
| Cell glow (glyph detail) | [Image](images/svg-input-bloom/desktop-cell-detail.png) | [Image](images/svg-input-bloom/swatches-cell-detail.png) | Close to reference; explicit low-resolution blur |

The fixture disables lens/masks and uses identical text, punctuation, white blocks and nine background colors. At sampled points away from glyphs, all thresholded methods preserve theme blue **[16,22,125]**, gray **[128,128,128]**, dark green **[7,19,12]**, black **[0,0,0]** and purple **[45,33,107]**. Both new methods preserve colored halos and thin punctuation.

Final display RGB error against Original SVG (0–255 channel units):

| Alternative | Whole-image mean absolute error | Error in union of visible glow | Added RGB versus reference |
| --- | ---: | ---: | ---: |
| SVG bitmap input | 0.34 | 1.58 | 1.036× |
| SVG vector input | 0.32 | 1.49 | 1.034× |
| Cell glow (coarse) | 1.51 | 5.53 | 1.086× |
| Cell glow (glyph detail) | 0.35 | 1.57 | 1.039× |

Whole-image error includes unchanged pixels; the glow mask differs by method. Added RGB is not physical light energy, and these are not perceptual scores. On the light-panel fixture, dark-stroke/background ratios were **8.11 Original SVG**, **7.61 bitmap**, **7.61 vector**, **7.51 glyph-detail overlay**, **6.73 coarse overlay**, versus **9.24 Bloom off**. These are raster diagnostics, not accessibility qualification.

Coverage-weighted endpoint emission approximates antialiased text; it is not identical to thresholding every browser-painted pixel. The new inputs also quantize to RGBA8. Subpixel font phase, overhangs and colored emoji remain approximate. Both input formats use the same detailed cell model; the small error advantage of vector input on this one fixture is not a universal visual-quality claim.

## Recommendation and controls

Keep **Original SVG**. These two new methods are useful selectable experiments, not performance replacements. Bitmap input is generally less CPU-heavy than vector input but can visibly lag behind HTML. Vector input avoids image encoding but becomes costly when many cells move. The existing glyph-detail overlay is closer to the reference than coarse and remains substantially cheaper than either new SVG input in these measurements, without establishing a universal advantage over Original SVG.

For lower display workload, disable Bloom and fisheye as needed. Lowering nonzero strength changes appearance without reducing field size or filter count. A coarse input, raw-image transport or incremental browser-native source could be future experiments; none is claimed implemented or faster by this comparison.

```js
// Computer, including Playroom; normal persistent preference API.
await bufferComputer.setSetting('display', { bloomMethod: 'svg-bitmap' });
await bufferComputer.setSetting('display', { bloomMethod: 'svg-cells' });
// Graphics playground.
await bufferDesktop.setDisplayEffects({ bloomMethod: 'svg-bitmap' });
```

`screen.display.activeMethod` reports the actual backend. `screen.display.svgInput?.stats` exposes changed cells/components, cache misses, CPU preparation/export/publication, committed images, coalescing, bytes and path updates. `whenReady()` waits for the requested input version or cancellation, rather than waiting indefinitely for an animated scene to become idle; it is not a presentation fence.

## Focused verification and reproduction

Four scoped unit cases passed: emission/alpha encoding, vector run geometry, both method validations and the existing default/catalog case. Twelve distinct scoped Chrome production cases passed, covering seven new-input cases and five directly affected SVG/cell/pointer cases. Two scoped WebKit cases verified colored halos and repeated live input updates. The bitmap backing fix rebuilt once and reran only its affected Chrome pixel/export cases and WebKit halo case against the final preview. No unrelated suites ran.

Checks include both interfaces' menu persistence, original SVG default/bypass, real colored output, source DOM preservation, glyph caching/idling, final cell highlights/backgrounds, fonts, lens/picking, odd viewport resize at DPR 2/1.5, delayed-export coalescing and threshold cancellation, bounded URLs/IDs, mode switching, failure fallback and cleanup. The WebKit referenced-image stale-cache bug was reproduced in a minimal fixture and addressed with explicit bounded-reference refresh. Engine tests are not physical-device qualification.

Build once, then run an isolated preview:

```sh
npm run build
npm exec vite -- preview --host 127.0.0.1 --port 5183 --strictPort
```

Run timing alone, then captures separately:

```sh
npm run benchmark:svg-input-bloom
node tests/capture-svg-input-bloom.mjs
```

`SVG_INPUT_PERF_URL`, `SVG_INPUT_PERF_OUTPUT`, `SVG_INPUT_PERF_STEPS` and `SVG_INPUT_PERF_ROUNDS` customize the main benchmark. It uses an isolated browser profile and synthetic app windows, without reading user files or changing the regular browser's preferences. Complete final data: [108-case benchmark](svg-input-bloom-benchmark.json), [visual measurements](svg-input-bloom-visuals.json). Sources: [renderer](https://github.com/include-steve-kx/buffer.js/blob/8f6ff34/src/svg-cell-bloom.js), [encoding/path helpers](https://github.com/include-steve-kx/buffer.js/blob/8f6ff34/src/svg-emission.js), [benchmark](https://github.com/include-steve-kx/buffer.js/blob/8f6ff34/tests/benchmark-svg-input-bloom.mjs), [capture](https://github.com/include-steve-kx/buffer.js/blob/8f6ff34/tests/capture-svg-input-bloom.mjs). Earlier reports: [cell overlays](cell-bloom.md), [pixel methods](bloom-methods.md).

Primary references: [SVG feImage input and resampling](https://www.w3.org/TR/filter-effects-1/#feImageElement), [SVG filter intermediates](https://www.w3.org/TR/filter-effects-1/#FilterPrimitivesOverview), [canvas Blob export](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob). Browser-specific performance and compatibility findings above come from local measurements.
