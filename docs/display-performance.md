# Bloom, fisheye and pointer performance

Follow-up: [five implemented Bloom methods and the 120-case comparison](bloom-methods.md). The original SVG remains the default; native GPU filters reduced blur-pass cost at quarter resolution but did not demonstrate an overall interaction improvement after HTML capture was included.

Measured December 2, 2026 on an Apple M1 Max with installed Chrome and the production bundle. The live source settings were read from the user's Chrome tab at `/computer.html?app=playroom`: **Bloom on, 100% strength, 8 framebuffer pixels, 25% threshold**. These are now the shared defaults. Other effects and explicit saved preferences are preserved.

## What the effects cost

The fixture matched the live viewport: **1676×907 CSS pixels at DPR 2**, or **3352×1814 framebuffer pixels**. LED, scanlines and vignette remained enabled at their captured values. Each static-Playroom run sent three pointer events on each of 72 animation-frame callbacks, after 12 warmup callbacks. The four effect combinations ran twice in forward/reverse order. A separate animated-axis workload used the same combinations. No agent tests or captures ran concurrently.

The table averages the two static runs from before the pointer optimization. Raster work is the sum of traced `RasterTask` wall durations divided by 72 update steps; tasks may overlap across threads. It is **not additional frame latency or hardware GPU time**.

| Enabled filters | Raster-task work per update | Relative to neither |
| --- | ---: | ---: |
| Neither | 0.22 ms | 1.0× |
| Bloom | 1.51 ms | 6.8× |
| Fisheye | 1.62 ms | 7.3× |
| Both | 1.57 ms | 7.1× |

Both filters increase rendering work. The combined result is not the sum of two isolated costs because they share a filter graph and rendering setup. These ratios do **not** mean the entire computer runs seven times slower. Baseline main-thread task work was about 4.4–4.7 ms per update across the four cases.

Observed rAF median/p95 remained approximately **16.7/16.8 ms** before and after optimization. This fixture did not reproduce a large callback-rate drop. It also did not measure physical cursor latency or displayed FPS; headless scheduling does not establish how responsive the user's foreground window feels. The browser reported Metal/Apple M1 Max with GPU compositing and rasterization enabled, but no usable `GPUTask` durations were emitted in this trace configuration. Hardware GPU completion time remains unmeasured.

The earlier [Bloom benchmark](bloom-validation.md) measured CPU composition/layout and scheduling. It explicitly excluded asynchronous raster/compositing/GPU work, so its similar on/off CPU values did not establish that the full-screen effects were free. Chrome's [Performance reference](https://developer.chrome.com/docs/devtools/performance/reference/) describes inspecting raster and GPU activity separately from main-thread work.

## Implemented improvement

Crossing a cell previously rebuilt the entire desktop model and all app surfaces merely to move the target highlight. A passive move now restores the old cell and highlights the new one in the **same Buffer**, then updates its dirty HTML lines. The original SVG effects still process the output; no visible layer, geometry approximation, reduced resolution, reduced visual quality or new renderer is introduced.

| Filters | Main-thread task work/update before | After |
| --- | ---: | ---: |
| Neither | 4.71 ms | 3.31 ms |
| Bloom | 4.50 ms | 3.23 ms |
| Fisheye | 4.40 ms | 3.08 ms |
| Both | 4.45 ms | 3.08 ms |

In the both-on static fixture, this is **about 31% less main-thread task work**. About 44 of 72 updates used the pointer-only path; full compositions fell from 72 to about 28. Raster work remained about 1.5 ms/update, so this reduces CPU contention rather than removing the filter cost. These are averages of two traced runs, not universal frame-time or latency guarantees.

Moving between controls, opening menus, text editing, gestures, live canvases, visible tooltips, Dock motion, window transitions, scheduled animation and scene changes retain full composition. An unchanged discrete button may use the small update because its hover appearance is already correct. Theme/font/grid changes invalidate the saved source-cell colors. Animated-axis cases deliberately retain full composition; no speedup is claimed for that workload.

Seven focused production Chrome checks cover the new defaults and older profiles, actual glow/bypass pixels, passive-versus-full pixel equality with fisheye on/off, cursor states, canvas fallback, theme/grid invalidation and rapid menu switching. Seven focused unit cases cover defaults, bounds/reset and pointer restoration/eligibility. Only failed unit cases were rerun after correction; no full application suite or cross-engine matrix was run. The SVG algorithm itself is unchanged.

## Remaining options

- **Switch Bloom or fisheye off** to remove that filter stage; the master switch removes both. Pausing an animated scene also reduces redraw frequency.
- **Try a smaller Bloom spread** if its appearance is acceptable. Blur cost depends on the engine and radius; it is not a guaranteed proportional saving. Reducing a nonzero strength mainly changes brightness. Strength zero, radius zero or threshold 100% bypasses Bloom entirely.
- **Use fewer physical display pixels** when appropriate. Full-screen filtering scales with the filtered area; enlarging character size reduces character work but leaves the full-screen filter area unchanged.
- A more invasive renderer change could separate cached static content from frequently changing content, but interaction ownership, overlap, shadows and whole-screen CRT appearance would need a separate design and validation pass. That architecture change is not implemented here.

## Reproduce

Run `npm run build`, start one isolated Vite preview on port 5183, then run:

```sh
node tests/benchmark-display-interaction.mjs
```

`DISPLAY_PERF_URL` selects another production origin; `DISPLAY_PERF_OUTPUT` changes the JSON destination. [Raw before/after results](display-interaction-benchmark.json) retain both static and animated cases, environment, trace/task summaries and lens/filter-build counters. The benchmark uses isolated synthetic workspaces and does not read the user's documents or change the user's browser preferences.
