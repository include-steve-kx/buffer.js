# Original SVG versus SVG soft glow

Measured December 2, 2026 (America/New_York), on the unchanged renderer at `5dfcac4`. **Performance is effectively tied in this study.** Across 84 focused timing runs (42 pairs), Soft Glow had a median change of +0.35% in main-thread time and +0.97% in raster-task work. Halving the declared SVG primitives did not produce a reliable speedup. Original remains the better default for preserving dark theme surfaces and panel text.

## Focused performance comparison

**84 cases**, three paired rounds, on Apple M1 Max / installed headless Chrome 158.0.8127.89 / Metal. Viewport 1676 × 907 at DPR 2: **3352 × 1814 physical pixels**. This reuses the unchanged production build from the earlier comparison.

To reduce app noise, the desktop controller was disposed and its actual `TerminalScreen` / `Buffer` HTML renderer used directly, with IBM Plex Mono Light 16px. The grid was 174 × 43 cells. No clock, app animation, synthetic pointer handlers, LED, scanlines or vignette participated in these timings. Sparse highlights modified at most two cells per draw; full character changes replaced every character with alternating deterministic content. This isolates the shared HTML/filter workload; it is not an end-to-end desktop or input-latency benchmark.

Each case had twelve warmup steps and forty measured draws. The methods received identical source updates: sparse runs wrote **77 HTML lines**, dense runs **1720**, with **40 draw calls** and **zero filter rebuilds** in every case. Order alternated by paired round. Browser errors: **0**. Timing and screenshots were separate phases.

The table shows the median of three per-case averages at the default **8px spread / 100% strength / 25% Original threshold**. Main-thread task time and summed raster-task wall work are separate metrics; do not add them together as serial frame time.

| Controlled workload | Fisheye | Main thread: Original / Soft, ms per draw | Raster-task work: Original / Soft, ms per draw |
| --- | --- | ---: | ---: |
| Sparse highlight | Off | **1.22 / 1.18** | **1.02 / 1.00** |
| Sparse highlight | On, 8% | **1.14 / 1.16** | **0.98 / 0.96** |
| Every character changes | Off | **2.33 / 2.37** | **0.84 / 0.85** |
| Every character changes | On, 8% | **2.37 / 2.34** | **0.87 / 0.85** |

Across all 42 paired conditions/rounds, Soft's median relative change was **+0.35% main-thread time** and **+0.97% raster work**. Soft used less main-thread time in **18 of 42** pairs and less raster work in **19 of 42**. Small wins switched direction between conditions and rounds. These results support **no consistent speed winner**, not a claim that the methods are exactly equal or statistically equivalent.

The prior real-desktop comparison reported 1.92 versus 2.10 ms/update for static pointer motion with fisheye. The controlled results show why that small difference should not be interpreted as a durable algorithm ranking: source composition, app work and timing variation matter. The earlier raw data remains unchanged.

All focused cases had callback-interval p95 ≤ **16.8 ms**, with no intervals above 25 ms. This is scheduling evidence, not physical display FPS, hardware GPU duration or measured cursor latency. SVG GPU execution was not instrumented separately. Native Safari and Firefox were not rerun for this additional performance study.

### Spread, strength and fisheye

Raster-task medians at 100% strength, shown as **Original / Soft**, in ms/draw:

| Workload | Fisheye | Spread 2px | Spread 8px | Spread 16px |
| --- | --- | ---: | ---: | ---: |
| Sparse highlight | Off | 1.00 / 0.98 | 1.02 / 1.00 | 0.94 / 0.95 |
| Sparse highlight | On | 0.99 / 0.96 | 0.98 / 0.96 | 1.00 / 1.01 |
| Every character changes | Off | 0.86 / 0.86 | 0.84 / 0.85 | 0.89 / 0.87 |
| Every character changes | On | 0.85 / 0.85 | 0.87 / 0.85 | 0.86 / 0.87 |

Neither method won consistently at wider spreads. These CPU/raster traces do not establish that hardware blur time is independent of spread; browsers choose internal blur algorithms, surfaces and scheduling.

The additional sparse 8px cases at **25% strength** also showed no consistent cost reduction. A nonzero strength only changes the final addition coefficient; the filter still exists and performs its blur. Strength zero bypasses Bloom in both modes. Original threshold 100% also bypasses Bloom; Soft ignores threshold. Fisheye adds the same two SVG primitives to both, so switching Bloom methods does not remove its work.

Why two primitives are not necessarily twice as fast as four: a declared SVG primitive is not a guaranteed GPU pass. The browser determines its execution plan. [Skia's color-filter implementation](https://skia.googlesource.com/skia/+/refs/heads/main/src/effects/imagefilters/SkColorFilterImageFilter.cpp) explicitly composes filter operations; this illustrates why node counting alone is insufficient, but does not prove which exact operations Chrome fused in these runs. Both methods retain Gaussian filtering and display composition over the same requested output region.

## What each method does

| Property | Original SVG (`svg`) | SVG soft glow (`svg-glow`) |
| --- | --- | --- |
| Glow source | Brightness-weighted image; pixels below threshold contribute nothing | Entire source image |
| Bloom primitives | Color matrix, coverage mask, Gaussian blur, add: **4** | Gaussian blur, add: **2** |
| With fisheye | 6 total primitives | 4 total primitives |
| Threshold | Adjustable; default 25% linear luminance | Ignored; control disabled |
| Dark blue/purple surfaces | Their own pixels contribute no glow at the default threshold | Background light is added across the surface |
| Dark text in light panels | Better preserved, although high strength can still wash it out | Strongly washed out at equal 100% strength |
| Halo at equal strength/spread | More restrained | Often much brighter, even on opaque black |
| Source/picking | Same browser-rasterized HTML and lens coordinates | Same |
| GPU capture or cell lighting | Neither | Neither |

Both ask the browser to blur pixels with the same Gaussian standard deviation, expressed in physical framebuffer pixels. They add the glow to the unchanged sharp base in display sRGB. They differ in what enters the blur and in its alpha—not just the number of SVG nodes.

For Original, the source's linear luminance `Y` controls its glow weight:

```text
weight = clamp((Y - threshold) / (1 - threshold), 0, 1)
```

At the 25% threshold, the current blue background has `Y ≈ 0.0216`, purple `≈ 0.0271` and middle gray `≈ 0.2159`: all contribute zero. The blue theme's light foreground has `Y ≈ 0.5968`, so its weight is about **0.462**. White contributes fully. Pure red and blue are also below the default luminance threshold; pure green is above it. Nearby bright text can still cast glow into these darker areas.

**Threshold zero does not turn Original into Soft Glow.** Its weight becomes `Y`, so dim colors still contribute less light. Soft Glow applies no such weighting.

## A second difference: opaque black versus transparency

The alpha experiment used exactly the same white rectangle and visually black stage. Only the filtered source background changed: transparent black versus opaque black. Both methods used strength 100%, physical spread 8px and threshold 25%, with other display effects off.

At three physical pixels outside the white block:

| Filtered source background | Original | Soft Glow |
| --- | --- | --- |
| Transparent, with black behind the filter | `(85,85,85)` | `(85,85,85)` |
| Opaque black inside the filter | `(85,85,85)` | **`(156,156,156)`** |

All six sampled offsets matched exactly between the transparent-source methods. Original also stayed identical when the source background became opaque. Soft Glow changed substantially.

Why: Original's extraction gives dark pixels zero glow alpha. A blurred white source therefore carries reduced coverage. Soft Glow retains the opaque background's alpha while blurring linear RGB. Converting that partly bright, opaque result to sRGB gives a brighter halo than converting the alpha-masked result. This follows the premultiplied-alpha and color-space behavior of the [Filter Effects operations](https://www.w3.org/TR/filter-effects-1/#FilterPrimitivesOverview).

For an ideal white-on-black example, let `p` be the blurred white coverage. The Original display-space contribution is approximately `p`; the opaque Soft Glow contribution is `sRGB(p)`. At `p = 0.25`, those are approximately **0.25 versus 0.54**. Exact browser pixels also include finite filtering and intermediate quantization.

The rectangle's input shape and Gaussian spread did not change. The stronger faint halo can *look* wider without a larger spread setting. This is why equal strength/spread is not a matched-appearance comparison, even for a monochrome terminal with an opaque black background.

## Actual theme colors and text contrast

Same opaque HTML swatches, font and source content; spread 8 physical pixels, no fisheye/LED/scanlines/vignette. Samples are far inside each uniform surface, away from bright text and edges.

| Source surface | Bloom off | Original 100%, threshold 25% | Original 100%, threshold 0% | Soft 100% | Soft 25% |
| --- | --- | --- | --- | --- | --- |
| Theme blue | `#10167D` | `#10167D` | `#101680` | **`#1D2CFA`** | `#131B9C` |
| Theme purple | `#2D216B` | `#2D216B` | `#2D216E` | **`#5B43D5`** | `#392986` |
| Middle gray | `#808080` | `#808080` | `#9C9C9C` | **`#FFFFFF`** | `#A0A0A0` |
| Dark green | `#07130C` | `#07130C` | `#07130C` | `#142919` | `#0A180F` |

The light panel's rendered dark-stroke-to-background luminance ratio was **9.24** with Bloom off, **8.11** with Original, **1.81** with Soft 100%, and **8.32** with Soft 25%. This is an image-sample comparison using the darkest rasterized stroke and a uniform panel pixel, not a formal accessibility qualification. Original at threshold zero fell to **5.71**, showing that its threshold also protects readability.

| Original, strength 100% | Soft Glow, strength 100% | Soft Glow, strength 25% |
| --- | --- | --- |
| ![Original SVG swatches](images/svg-bloom/original.png) | ![Soft Glow swatches](images/svg-bloom/soft.png) | ![Quarter-strength Soft Glow swatches](images/svg-bloom/soft-quarter-strength.png) |

Also available: [Bloom off](images/svg-bloom/off.png) and [Original with zero threshold](images/svg-bloom/original-zero-threshold.png). Lowering Soft strength restores contrast, but does not match Original across backgrounds, bright blocks and antialiased glyphs simultaneously.

## Recommendation

- Use **Original SVG** for the normal desktop: dark themed surfaces, bright selected text and readable panels. The default 25% threshold is materially useful.
- Use **Soft Glow** for an intentionally hazier presentation. Try **15–25% strength and 4–8px spread** first. The 25% image demonstrates improved panel readability, not an exact match to Original or a performance gain.
- Choose between them for appearance. This study does not justify switching to Soft Glow for responsiveness. To remove Bloom filtering, turn it off or set strength to zero; lowering a nonzero strength retains its work.

No application behavior, settings or defaults changed during this comparison. Only the reproducible diagnostic script and evidence were added.

## Reproduce and inspect

Start an existing production preview on port 5183, then run alone:

```sh
node tests/benchmark-svg-bloom.mjs
```

The script runs timing first, screenshots afterward, then the four-way alpha experiment. `SVG_BLOOM_PHASE=performance`, `visual` or `alpha` selects one phase; `SVG_BLOOM_URL` changes the preview URL. Profiles are isolated from the user's browser and files. Do not run tests or captures concurrently with timing.

- [Complete focused performance records](svg-bloom-comparison.json)
- [Rendered color, text and alpha samples](svg-bloom-pixels.json)
- [Diagnostic script](../tests/benchmark-svg-bloom.mjs)
- [Earlier five-method comparison](bloom-methods.md)
