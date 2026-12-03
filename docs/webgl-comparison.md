# HTML versus WebGL backend

WebGL substantially improves dense, frequently recolored grids and reduces window/drawing presentation work. The dense automata fixture rises from about **19 to 60 browser updates per second at 4K**. Ordinary desktop scenes already reach the test's 60 Hz scheduling ceiling in HTML. Small pointer updates still cost more CPU to submit through WebGL.

The implementation remains on **codex/webgl-renderer**, with WebGL selected by default on that branch. HTML remains selectable through **View → Renderer**. The original checkout, its port 5180 server and media edits were preserved. Try [Computer](http://127.0.0.1:5184/computer.html?renderer=webgl2) or [the playground](http://127.0.0.1:5184/?renderer=webgl2).

## Final-build results

The isolated repeat uses **ee15bfb62a2fca0b1e6ea42bd3b9320f6c75bc07**, with both backends from the same production bundle: five paired five-second rounds for each condition below. Framebuffer **3840 × 2160**, viewport **1920 × 1080 CSS pixels**, DPR 2, **200 × 51 cells**, IBM Plex Mono Light 16px. The complete default treatment uses Original bloom, fisheye, RGB texture, scanlines and vignette.

Renderer CPU measures Buffer.draw: HTML row updates versus cell packing/upload/pass submission. It excludes subsequent browser paint and hardware GPU execution. Values are the median of five round medians; p95 is the median of five round p95 values. Positive percentage changes mean WebGL costs more.

| Workload | HTML median / p95, ms | WebGL median / p95, ms | Median / p95 change | Observed updates/s: HTML / WebGL |
| --- | ---: | ---: | ---: | ---: |
| Pointer over desktop | 0.10 / 0.20 | 0.30 / 0.70 | +200% / +250% | 59.9 / 59.8 |
| Animated 3D axes | 0.40 / 0.70 | 0.50 / 0.60 | +25% / −14% | 60.0 / 60.0 |
| Window movement/resizing | 1.30 / 1.90 | 0.60 / 0.70 | −54% / −63% | 60.0 / 60.0 |
| Drawing pan/zoom | 1.00 / 1.20 | 0.50 / 0.60 | −50% / −50% | 60.0 / 60.0 |
| Crowded automata | 10.10 / 12.10 | 1.00 / 1.20 | −90% / −90% | 19.4 / 60.0 |

The simple 4K scene meets the **observed 60 Hz scheduling target**. These are headless-browser callback/update measurements, not physical display FPS or input-to-photon latency.

The broader **820-case matrix** covers 1080p, 4K, six display treatments, Terminal output/scrolling, deterministic Photo Booth, selected narrow/italic fonts, the historical viewport, and the starting HTML revision. Its [complete tables](webgl-benchmark-tables.md) include every condition and p95 percentage change. For example, 4K default shuffle renderer CPU is 0.70 → 0.60 ms, Terminal 0.20 → 0.50 ms, and Photo Booth 0.30 → 0.50 ms; their typical round p95 values are 0.90 → 0.70, 0.30 → 0.60 and 0.80 → 0.60 ms respectively.

## Whole-browser CPU and responsiveness

HTML's drawing function can return before layout and painting happen. A short draw timer alone therefore misses part of its cost. The final repeat's CDP main-thread measurements provide a broader view:

| Workload, 4K default | HTML main-thread ms/update | WebGL main-thread ms/update | Change |
| --- | ---: | ---: | ---: |
| Pointer | 1.42 | 2.50 | +76% |
| Axes | 5.48 | 4.89 | −11% |
| Window | 6.61 | 4.72 | −29% |
| Drawing | 8.71 | 5.70 | −35% |

These are medians of five **period-mean TaskDuration/frame values**, including harness overhead. They are not per-frame p95 values. Automata's model step is measured separately: in the primary 4K default run its median is about 8 ms in either backend. Rendering plus forced layout falls from 28.8 to 4.3 ms. The CPU simulation remains shared.

Pointer timing in the final repeat:

| Metric | HTML median / p95, ms | WebGL median / p95, ms |
| --- | ---: | ---: |
| Input handler | 0.10 / 0.20 | 0.20 / 0.40 |
| Latest event to following draw completion | 16.30 / 18.00 | 13.50 / 17.70 |
| rAF interval | 16.70 / 16.70 | 16.70 / 16.70 |

No intervals exceeded 25 ms in this pointer repeat. The independent cursor overlay remains outside the filtered stage. Event timing samples the latest consumed/coalesced pointer event through the real browser event path; it does not measure physical cursor presentation. The similar p95 values do not establish a perceptual latency winner.

**Small-update overhead remains a tradeoff.** The primary 4K pointer case had renderer p95 0.80 versus 0.20 ms, exceeding the proposed 0.5 ms regression threshold. The isolated repeat gives 0.70 versus 0.20 ms, exactly 0.5 ms at this timer's precision. WebGL packs cells and submits its full display passes even for a tiny highlight change; HTML changes a few row spans and leaves later processing to the browser. The fixed submission cost is not amortized by these sparse updates. This is an explained regression, not a universal speedup or an unqualified pass of every performance goal.

## Original and soft glow

Both saved presets retain their distinct appearance and controls. Original uses brightness-weighted extraction before downsampling; soft glow blurs the entire source. The same source resolution, physical spread and sharp colors are retained. Soft glow at 100% still intentionally washes light panels more strongly.

Separate asynchronous GPU queries on the 4K axes scene, full default treatment:

| GPU pass | Original median / p95, ms | Soft median / p95, ms |
| --- | ---: | ---: |
| Glyphs/backgrounds | 0.91 / 1.28 | 0.95 / 1.30 |
| Fisheye | 0.88 / 1.13 | 0.90 / 1.59 |
| Extraction | 0.97 / 1.21 | 0.97 / 1.57 |
| Blur X | 1.48 / 1.86 | 1.51 / 2.16 |
| Blur Y | 2.02 / 2.54 | 2.06 / 2.93 |
| Output | 2.72 / 3.57 | 2.86 / 3.60 |

Queries run in a separate diagnostic phase after warm-up and can perturb scheduling. These values are not added to CPU submission time or presented as end-to-end frame time. SVG's hardware GPU duration was not instrumented, so no SVG-versus-WebGL hardware-time ranking is claimed. Complete bloom-only and fisheye-only results are in the tables. The measurements do not justify selecting soft glow for speed.

Separate browser traces show where HTML work disappears:

| Trace workload/backend | Paint work/update, ms | Raster-task work/update, ms | Layout work/update, ms |
| --- | ---: | ---: | ---: |
| Pointer / HTML | 0.17 | 0.97 | 0.14 |
| Pointer / WebGL | 0 | 0 | 0 |
| Axes / HTML | 0.94 | 1.36 | 0.45 |
| Axes / WebGL | 0 | 0 | 0 |

These are summed event thread-wall durations divided by observed frames. Categories can overlap or run on different threads; do not add them as frame time. Zero means no matching trace events were recorded, not zero GPU cost. The selected GPUTask trace event was absent in both backends; hardware query timings above are the separate GPU evidence.

## Visual comparison

Frozen 1001 × 777 CSS viewport, DPR 2, identical font/settings/scene time and clock:

| Treatment | HTML | WebGL |
| --- | --- | --- |
| Off | ![HTML off](images/webgl/off-html.png) | ![WebGL off](images/webgl/off-webgl2.png) |
| Original | ![HTML Original](images/webgl/original-html.png) | ![WebGL Original](images/webgl/original-webgl2.png) |
| Soft | ![HTML soft](images/webgl/soft-html.png) | ![WebGL soft](images/webgl/soft-webgl2.png) |

Window geometry, layering, text content, baseline placement and shadows match the reference scenes. Minor rasterizer/glow-edge differences remain. Mean absolute RGB channel differences are **1.29, 1.86 and 1.27 out of 255** for off, Original and soft. These diagnostics are not a blanket perceptual similarity score.

Enlarged details are exact screenshot crops scaled 2× with nearest-neighbor sampling:

| Detail | HTML | WebGL |
| --- | --- | --- |
| Plex | ![Plex HTML](images/webgl/font-ibm-plex-mono-html-detail.png) | ![Plex WebGL](images/webgl/font-ibm-plex-mono-webgl2-detail.png) |
| Victor Mono Italic | ![Victor HTML](images/webgl/font-victor-mono-italic-html-detail.png) | ![Victor WebGL](images/webgl/font-victor-mono-italic-webgl2-detail.png) |
| Turret Road | ![Road HTML](images/webgl/font-turret-road-html-detail.png) | ![Road WebGL](images/webgl/font-turret-road-webgl2-detail.png) |
| VT323 | ![VT323 HTML](images/webgl/font-vt323-html-detail.png) | ![VT323 WebGL](images/webgl/font-vt323-webgl2-detail.png) |
| Shadow / Original | ![HTML shadow](images/webgl/original-html-detail.png) | ![WebGL shadow](images/webgl/original-webgl2-detail.png) |
| Shadow / soft | ![HTML soft detail](images/webgl/soft-html-detail.png) | ![WebGL soft detail](images/webgl/soft-webgl2-detail.png) |

The checked M/g/@ samples have identical measured coverage/centers in Chrome for Plex, Victor and VT323. Turret Road's fractional positions differ by up to 0.29 physical pixels horizontally and 0.19 vertically, with coverage ratios 0.969–1.026. Browser tests permit subpixel variation while enforcing cell geometry and baseline tolerances. All offered font faces/weights also complete actual glyph drawing without GL errors.

The forced RGBA8 glow path was checked numerically and visually on the final production build: [Original](images/webgl/rgba8-original.png), [soft](images/webgl/rgba8-soft.png), [metadata](images/webgl/rgba8-comparison.json). It remains close on this reference scene; lower glow precision is a fallback tradeoff. The unsupported-float framebuffer test verifies automatic retry. Native Safari's RGBA8 appearance was not separately qualified.

## Uploads, memory and lifecycle

The default grid has 10,200 cells: **163,200 bytes per full cell-table upload**. Typical primary 4K default upload averages are about 93 bytes/update for pointer highlights, 18.3 KB for axes, 88.7 KB for shuffle, 84.3 KB for windows, 161.0 KB for drawing, 1.6 KB for Terminal, 34.8 KB for Photo Booth, and 163.2 KB for dense automata. Decimal KB is used here. A full table at 60 updates/s is about 9.8 MB/s.

The 25%-changed-cell / 32-span full-upload thresholds are retained. The measured transfer volume is small; this study does not establish different thresholds as faster. Steady samples commit **zero new atlases**. Dedicated tests confirm unchanged frames upload no cells and submit no new drawing. Atlas miss/reallocation and raw byte/call counters are retained in the records.

Estimated tracked GPU allocation is about **4.28 MiB with effects off** and **99.20 MiB for default 4K effects**. This covers the tracked atlas, cell texture and named render targets, not the browser/compositor's total GPU footprint. The 256 MiB renderer budget and texture limits trigger explicit HTML fallback rather than changing character resolution. Color glyphs can add a lazily allocated RGBA atlas.

Fresh-context startup in the primary run (the Chrome process is already running):

| Metric | HTML median / p95, ms | WebGL median / p95, ms |
| --- | ---: | ---: |
| Renderer ready | 187.12 / 211.22 | 216.85 / 230.40 |
| Initial atlas CPU | — | 13.70 / 15.70 |

Final-build warm diagnostics measure five genuine transitions into each backend: median **15.4 ms to HTML and 20.7 ms to WebGL**. Selected warm font changes take medians of **9.9–10.4 ms in HTML and 6.9–7.6 ms in WebGL**. These are API-completion times, not physical presentation latency. The test document survives every switch. [All lifecycle samples](webgl-lifecycle-diagnostics.json) preserve the actual values.

The late lifecycle checks reproduced multiple waiting font atlases during IME composition and premature initial readiness after a font failure. The fixes promptly release superseded preparations, skip stale atlas construction, and wait for fallback readiness. Tests now retain only the active atlas plus the newest pending preparation. Context loss/restoration, unavailable WebGL, shader failure/retry, RGBA8 retry, allocation limits, hidden hosts, disposal and direct clickable cells are covered. [Full qualification scope](webgl-verification.md) lists application interactions and browser limits.

## Method and provenance

Measured December 3, 2026, on **Apple M1 Max / 64 GiB RAM / macOS 26.5.1 / installed headless Chrome 158.0.8127.89 / ANGLE Metal Apple M1 Max**, Node 22.12.0. Software rendering was not used. The primary matrix uses 1920 × 1080 at DPR 1 and 2, plus 1676 × 907 at DPR 2 for historical context. The default font is Plex 16px/300. Iosevka and Victor Mono Italic have separate dense-shuffle cases; their different logical cell counts are recorded per sample.

- **Primary matrix: fad758ba86a6fccf4b7eee25148885118d0c430e**, 820 cases, both backends from that same production build. This includes 40 starting-versus-retained HTML cases. The starting source is aa2289c8157cde6fbce7cf75c0fc0563af59a65e, independently archived/built on port 5187. Typical retained-HTML renderer medians match; the largest typical p95 difference in the tested reference cases is 0.1 ms.
- **Final repeat: ee15bfb62a2fca0b1e6ea42bd3b9320f6c75bc07**, 50 cases from the final production build, both backends matched. The late changes affect font-preparation cancellation and failure readiness. Every file under src/webgl and renderer is identical to the primary revision. The complete 820-case matrix was not repeated after that cold-path cleanup; the affected lifecycle checks and five representative 4K conditions were repeated instead. The raw datasets are not relabeled as the newer revision.
- Each primary condition/backend gets 120 initial warm-up frames and 12 settling frames on subsequent paired rounds. Reference/font/historical diagnostic cases use 120 warm-up frames per case. Five-second samples follow, with five paired rounds and seeded balanced backend order. GPU queries, traces, startup and captures run separately. No tests or captures run concurrently with timing.
- Pointer input uses real browser events. Window/drawing motion and Terminal output/scrolling are deterministic model workloads; they do not measure every gesture or typing latency. Photo Booth uses its generated portrait with an explicit frame clock, not a camera permission or live-device test. Crowded Day & Night automata are reset periodically to retain density and advance one generation per sampled update.
- Outliers and every round are retained. Both datasets pass backend/counter consistency audits, with zero recorded page errors. Queries never block ordinary rendering. Source, bundle and harness hashes, settings, grids and per-case renderer diagnostics are saved.

Primary JS/CSS bundle SHA256: 3b371d86353fc026e97facd24e1fb0fd69ab9dabfa6c3bc6c3b9d6b387ba73f3. Final repeat: 604b13679e38957154f18c582a347680646bc96cd37cab3eee427255bf55c1af. Harness: 28115cf8c506ca31057679d3cf7c465b518c46d9d0f5e6fb5fbb7a2ae6c22501.

## Recommendation

**Keep WebGL enabled on this experimental branch and use it for dense automata, window manipulation and drawing trials. Keep HTML available.** The measured gains justify the backend experiment, especially for many styled cells. A general claim that bloom/fisheye now makes every interaction faster is unsupported: sparse pointer submission costs more, and both backends already schedule the simple 4K scene near 60 Hz.

The branch is ready for practical trials. I would keep it separate from the HTML branch until native headed-browser pointer behavior, especially Safari, has more real-use qualification. Native Safari received a visual/sign-in check; Playwright WebKit received automated renderer/input/resource checks. They are distinct evidence. No main-branch merge is part of this experiment.

## Reproduce and inspect

From the separate WebGL worktree:

```sh
npm run dev -- --port 5184
npm run build
npx vite preview --host 127.0.0.1 --port 5186 --strictPort
```

Run timing alone, with an independently served aa2289c HTML build on port 5187 for the reference phase:

```sh
WEBGL_URL=http://127.0.0.1:5186 node tests/benchmark-webgl.mjs
node tests/analyze-webgl.mjs
```

The focused final repeat:

```sh
WEBGL_BENCH_OUTPUT=docs/webgl-final-check WEBGL_BENCH_PHASE=timing WEBGL_BENCH_WORKLOADS=pointer,axes,window,drawing,automata WEBGL_BENCH_PRESETS=default WEBGL_BENCH_DPRS=2 node tests/benchmark-webgl.mjs
node tests/analyze-webgl.mjs docs/webgl-final-check
```

Visuals and warm interaction diagnostics run afterward:

```sh
WEBGL_URL=http://127.0.0.1:5186 node tests/capture-webgl.mjs
python3 tests/webgl-report-images.py
WEBGL_URL=http://127.0.0.1:5186 node tests/diagnose-webgl.mjs
```

The crop helper uses ffmpeg only for report images. WEBGL_CAPTURE_RGBA8=1 enables the forced precision check; use a separate WEBGL_CAPTURE_OUTPUT directory. Tests remain scoped; [qualification commands](webgl-verification.md) are separate from benchmark commands.

- [Primary tables](webgl-benchmark-tables.md), [readable records](webgl-benchmark.json), [summary](webgl-benchmark.summary.json), [all compressed raw samples](webgl-benchmark.raw.json.gz)
- [Final-repeat tables](webgl-final-check-tables.md), [records](webgl-final-check.json), [summary](webgl-final-check.summary.json), [raw samples](webgl-final-check.raw.json.gz)
- [Warm lifecycle diagnostics](webgl-lifecycle-diagnostics.json), [capture metadata](images/webgl/comparison.json)
- [Renderer architecture and APIs](webgl-renderer.md), [verification and browser scope](webgl-verification.md)
