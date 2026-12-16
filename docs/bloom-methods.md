# Pixel Bloom methods and measured comparison

**Archived research.** The experimental methods in this report have been removed. The current app supports only **Original SVG** and **SVG soft glow**. Reproduction commands and implementation descriptions below apply to [revision 8f6ff34](https://github.com/include-steve-kx/buffer.js/tree/8f6ff34), not the current checkout. See [current display controls](display-effects.md).

Latest comparison: [bitmap and vector light inputs inside SVG](svg-input-bloom.md) measures both new inputs against Original SVG and the existing cell overlays in the same production run. Earlier results below retain their original conditions.

Implemented and measured December 2, 2026. **Keep SVG reference as the default.** The GPU modes work and their quarter-resolution filters are cheaper than their half-resolution filters, but the complete native HTML-capture path used more main-thread time than SVG in this experiment. No measured interaction improvement justifies automatically switching existing users.

Later extension: [cell-derived Bloom](cell-bloom.md) adds coarse and glyph-detail light maps from cell data, with no native HTML capture. It compares the complete path against both SVG methods in a separate production run. The measurements below remain the earlier pixel-method experiment.

Follow-up: [Original SVG versus Soft Glow](svg-bloom-comparison.md) adds 84 controlled paired cases, actual theme-color/text measurements and an alpha experiment explaining their different halo brightness. It finds no consistent SVG speed winner.

Open **View → Display effects → Bloom → Method** in either Computer (including Playroom) or the graphics playground. **Glow resolution → Half / Quarter** applies to GPU modes. The sharp source always keeps full physical resolution. The original defaults remain enabled / strength 100% / spread 8 framebuffer pixels / threshold 25% / SVG reference.

![Bloom methods in the existing character menus](images/bloom-methods/menu.png)

## Implemented methods

| Method | Pixel pipeline | Difference from the reference |
| --- | --- | --- |
| SVG reference | Linear-light bright mask, alpha-preserving color extraction, Gaussian blur, display-space additive composite | Original method; browser manages intermediate surfaces |
| SVG soft glow | Gaussian blur and additive composite | Two Bloom primitives rather than four; no threshold, so dark surfaces brighten too |
| GPU Gaussian | Native HTML snapshot, physical lens/base pass, reduced bright pass, two separable paired-sample blur passes, full-size composite | Explicit half/quarter glow buffers; closest kernel to the reference |
| GPU Dual Kawase | Same snapshot/base/bright pass, five-sample down filters and eight-sample up filters, composite | Approximate Gaussian spread, efficient wide glow |
| GPU mipmap | Same capture and pyramid, blending each retained scale into its upsampled child | More local detail plus a broad glow; fixed 65% coarse-scale blend |

All text, windows, menus, icons and authored artwork still originate in the same row-batched HTML tree. The GPU modes use the browser's `GPUQueue.drawElementImageToTexture` API from a drawable canvas `paint` event. They do not rebuild text, serialize SVG, use a glyph atlas, inspect character-grid values or read scene pixels back to JavaScript. The same HTML presentation moves into the drawable canvas while selected and returns to its original stage position on bypass/fallback/disposal. Accessibility and input helpers remain in the stage.

The colored bright pass thresholds linear luminance **before** reducing its 4 × 4 stratified samples, retaining contributions from thin bright glyphs. Linear premultiplied glow uses RGBA16F targets; a full-size RGBA8 base preserves original display colors. The final practical sRGB glow addition matches the reference's intent, rather than claiming a full HDR/photometric pipeline. LED, scanline and vignette overlays stay after filtering; the detached cursor stays outside it. The lens uses the same encoded displacement map as picking, with no extra geometry transform.

Native capture is capability-tested, not assumed from browser name or WebGPU presence. It worked in the installed Chrome 158.0.8127.89 without additional launch flags. Unsupported capture, missing adapters, texture-size limits, initialization errors and device loss restore SVG reference and show **SVG fallback active** in the Bloom menu. Select another method or toggle Bloom off/on to retry. This is an experimental browser-dependent alternative, not a cross-browser replacement for SVG.

## Complete interaction workload

Hardware: **Apple M1 Max**, installed headless Chrome **158.0.8127.89**, Metal/ANGLE, production bundle. Viewport 1676 × 907 CSS pixels at DPR 2: **3352 × 1814 physical pixels**. Ten variants × three workloads × lens off/on × two forward/reverse rounds = **120 cases**, each with 12 warmup callback steps and 48 measured pointer updates. Browser errors: **0**. Other display controls retained the captured defaults. No concurrent tests or screenshots ran during timing.

The next table is **main-thread task milliseconds per requested pointer update**, averaged across the two rounds with the default 8% fisheye enabled. It includes app interaction/composition, layout, native capture submission and surrounding browser main-thread work. It is **not** total frame time, hardware GPU duration or measured input latency.

| Method | Static Playroom + pointer | Animated axes + pointer | Window dragging |
| --- | ---: | ---: | ---: |
| Bloom off, fisheye on | 1.86 | 6.15 | 8.07 |
| **SVG reference** | **1.92** | **6.19** | **7.92** |
| SVG soft glow | 2.10 | 6.32 | 8.19 |
| Native capture/base only, diagnostic | 3.12 | 7.55 | 9.05 |
| GPU Gaussian, half | 3.39 | 7.36 | 8.82 |
| GPU Gaussian, quarter | 3.27 | 7.47 | 8.74 |
| GPU Dual Kawase, half | 3.40 | 7.18 | 8.95 |
| GPU Dual Kawase, quarter | 3.44 | 7.23 | 8.97 |
| GPU mipmap, half | 3.37 | 7.14 | 8.87 |
| GPU mipmap, quarter | 3.46 | 6.87 | 8.97 |

The capture-only diagnostic disables the glow passes while retaining the native snapshot, full-size warp and final presentation. Its cost is close to the complete GPU methods. In the static lens-on cases, native capture's **CPU enqueue call alone** averaged about **0.81–0.94 ms/capture**; filter command encoding/submission averaged **0.09–0.11 ms/frame**. Those CPU numbers exclude the asynchronously executed capture and GPU work. The bridge, rather than the choice among blur kernels, dominates the added CPU cost.

With fisheye **off**, main-thread results were:

| Method | Static pointer | Animated axes | Window dragging |
| --- | ---: | ---: | ---: |
| Bloom off | 2.72 | 6.23 | 8.21 |
| SVG reference | 1.93 | 6.03 | 7.90 |
| SVG soft glow | 1.90 | 5.62 | 8.06 |
| Capture/base only | 3.38 | 6.99 | 8.90 |
| GPU Gaussian, half / quarter | 3.42 / 3.42 | 6.68 / 6.71 | 8.82 / 8.81 |
| GPU Dual Kawase, half / quarter | 3.45 / 3.49 | 6.69 / 6.81 | 8.91 / 8.71 |
| GPU mipmap, half / quarter | 3.31 / 3.18 | 6.96 / 7.02 | 8.96 / 8.66 |

Turning off Bloom/fisheye does not guarantee less *main-thread* time in this browser: removing the filter changes the browser's layer/paint path, and the app's clock, scheduling and animation phase also vary. Small differences and the ordering among GPU CPU results are not robust winners. The raw records retain frame counts and changed HTML lines because requested updates do not necessarily change visible content.

CDP raster-task work tells a different part of the story. For static pointer motion, reference SVG averaged **1.72 ms/update** with the lens off, and **1.60 ms/update** with it on. Soft SVG averaged **1.80 / 1.63 ms/update**. Bloom off but lens on still cost **1.55 ms/update** in raster tasks; both off reduced that to **0.18 ms/update**. GPU modes reported approximately zero events under that trace name because their work runs through another capture/render path. **Zero RasterTask events does not mean zero rasterization or zero cost.** Summed task durations from parallel threads must not be added to CPU timings as if they were serial frame latency.

All 120 cases had callback-interval p95 at or below **16.8 ms**, with no intervals over 25 ms. That establishes no callback scheduling regression in this workload; headless rAF cadence cannot prove physical display FPS, input-to-photon latency or that rapid real pointer movement feels identical. Native Safari, Firefox GPU capture, other hardware, thermals and sustained 4K video sources were not qualified by this experiment.

## GPU passes, measured separately

WebGPU timestamp queries, 20 draws per variant with the first four discarded. No interaction trace or screenshot ran concurrently. Values cover full-size warp + bright/blur/composite passes, **excluding native HTML capture and the browser's final compositing**. Native capture is queued before the first timestamp. Quantized timestamps have roughly 0.066 ms granularity here. SVG cannot be compared directly with these pass-only measurements.

| Native method | Lens off median / p95 ms | Lens on median / p95 ms |
| --- | ---: | ---: |
| Capture/base diagnostic: timed base + presentation only | 0.59 / 0.59 | 0.59 / 0.72 |
| Gaussian, half | 2.29 / 3.15 | 2.36 / 3.21 |
| Gaussian, quarter | 1.31 / 2.10 | 1.44 / 1.44 |
| Dual Kawase, half | 1.84 / 2.56 | 1.97 / 2.88 |
| Dual Kawase, quarter | 1.31 / 2.10 | 1.38 / 1.38 |
| Mipmap, half | 1.84 / 2.69 | 1.97 / 2.82 |
| Mipmap, quarter | 1.25 / 1.31 | 1.31 / 1.44 |

At the default 8px spread with lens on, quarter resolution reduced the median GPU pass span by **39% Gaussian, 30% Dual Kawase and 33% mipmap**. It did not consistently reduce main-thread work because source capture and the full-size base remain unchanged. At this relatively small radius, extra pyramid passes also limit the advantage of Kawase over a separable Gaussian.

## Visual comparison and recommended use

Same paused axes scene, IBM Plex Mono Light, 1001 × 777 at DPR 2, the default effect settings and quarter-resolution GPU glow. These images were captured after the timing process, then visually inspected. The exact layer sizes, glyph outlines, text and visible marker locations remain aligned. Kernels are not pixel-identical: quarter resolution softens small halos, and the multiscale method concentrates some light closer to the source. The reference Gaussian is the visual comparison, not an assertion that every alternative reproduces it exactly.

| Method | Capture | Recommendation |
| --- | --- | --- |
| SVG reference | [Image](images/bloom-methods/svg.png) | Keep as the default: portable and lower measured main-thread work |
| SVG soft glow | [Image](images/bloom-methods/svg-glow.png) | An intentional washed-light aesthetic; no consistent speed benefit here, lower text contrast at strength 100% |
| GPU Gaussian | [Image](images/bloom-methods/gpu-gaussian.png) | Try Quarter for a familiar halo while comparing native capture on your browser |
| GPU Dual Kawase | [Image](images/bloom-methods/gpu-dual.png) | Alternative wide pixel glow; do not assume its blur-only efficiency fixes interaction |
| GPU mipmap | [Image](images/bloom-methods/gpu-mipmap.png) | Lowest pass span in this sample at Quarter; broader/multiscale appearance |

For minimum display-filter workload, turn Bloom and fisheye off. Reducing nonzero strength changes the look, not the buffer size or pass count. If keeping GPU Bloom, use Quarter before reducing strength. The current measurement does not support replacing SVG automatically.

The next useful optimization would target capture frequency and dirty presentation layers, rather than another blur kernel: keep transient pointer/highlight changes from forcing full native capture, or use browser-native damage tracking when available. That needs a separately benchmarked visual/interaction design because excluding highlights from Bloom changes their treatment. It is a proposal, not implemented behavior in this revision.

## Correctness and lifecycle checks

Nine scoped unit cases passed for defaults/validation, paired Gaussian normalization against an independent discrete kernel, physical pyramid extents, capability gating and menu choices. Nineteen distinct Chrome production cases passed across the initial run and focused reruns after fixes. Two WebKit cases checked the new SVG graph and unsupported-capture fallback against the same final production bundle.

Coverage includes real white/colored halos at both GPU resolutions for every method, preserved dark regions, unmodified sharp source pixels, physical dimensions at DPR 2 and 1.5, rendered fisheye fiducials, existing pointer patches/menus, settings persistence on both interfaces, font/resize changes, zero-sized SVG hosts, master bypass, DOM identity/restoration, no idle paint loop, target reuse, device loss and canceled delayed initialization. A pending-lens public-promise regression found during integration was fixed without restarting lens work. Fallback status also survives later control changes and resize. No unrelated test suites were run.

## Reproduce

Build once, run the preview in one terminal, then run the benchmark alone in another:

```sh
npm run build
npm exec vite -- preview --host 127.0.0.1 --port 5183 --strictPort
```

```sh
npm run benchmark:bloom-methods
# After timing finishes, optional frozen-scene captures:
node tests/capture-bloom-methods.mjs
```

`BLOOM_PERF_URL`, `BLOOM_PERF_OUTPUT`, `BLOOM_PERF_STEPS` and `BLOOM_PERF_ROUNDS` customize the script. The checked-in run used the defaults (48 steps, two rounds). It uses an isolated browser profile and synthetic app windows; it does not open user files or change the regular browser's saved preferences. Source: [benchmark script](https://github.com/include-steve-kx/buffer.js/blob/8f6ff34/tests/benchmark-bloom-methods.mjs). Complete results, including all lens-off cases, frame counts, traces, CPU capture counters, setup costs and timestamp samples: [raw JSON](bloom-methods-benchmark.json).

## Primary implementation references

These sources informed the independent implementation; browser-specific performance claims above come from the local run.

- [Chrome: HTML in Canvas with WebGPU](https://developer.chrome.com/docs/web-platform/html-in-canvas/webgpu) and [WICG proposal](https://github.com/WICG/html-in-canvas): native DOM snapshotting and drawable-canvas paint scheduling.
- [Arm: post-processing optimization](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/post-processing-effects-on-mobile-optimization-and-alternatives): down/up filtering and reducing intermediate resolution.
- [RasterGrid: efficient Gaussian blur](https://www.rastergrid.com/blog/2010/09/efficient-gaussian-blur-with-linear-sampling/): pairing neighboring samples with bilinear filtering.
- [pmndrs MipmapBlurPass](https://github.com/pmndrs/postprocessing/blob/main/src/passes/MipmapBlurPass.js) and [KawaseBlurPass](https://github.com/pmndrs/postprocessing/blob/main/src/passes/KawaseBlurPass.js): distinct multiscale and Kawase approaches.
- [Froyok: custom Bloom](https://www.froyok.fr/blog/2021-12-ue4-custom-bloom/): visual implications of reconstruction and blur distributions.
