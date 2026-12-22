# Computed Dock magnification

December 2, 2026. This replaces the instantaneous compact/expanded artwork switch with reversible size interpolation on Computer and Playroom.

Names remain underneath the icons, centered at a fixed baseline. The icon and its caption share a click target. Horizontal centers, captions and paging capacity stay fixed during hover, so growing one app never moves another app away from the pointer. Windows still extend behind the Dock.

![A large Code icon above its permanent caption](images/dock-magnification.png)

## One source for every size

Each of the 42 apps retains its previous large artwork, byte for byte. The separately drawn small variants are removed. The creative-app catalog also stores its large source directly; it no longer builds the large version from a small one.

`computer/icon-raster.js` samples those source characters at the requested scale and fractional position. Resting icons use half scale, hovered icons full scale, and intermediate frames use the current interpolated scale. Area overlap controls edge coverage. When several source characters shrink into one cell, identifying marks receive preference over repeated frame punctuation. At full scale and integer alignment, every original character keeps its position. Launcher, desktop folders and Playroom previews derive their compact artwork from these same sources.

Only parsed source cells are cached. There is no authored size ladder, sprite sheet, pre-generated sequence of size variants, detached icon DOM, CSS icon scaling or WebGL/canvas text output. Coverage blends the existing theme foreground and background, quantized to 1/64 to bound style variety.

![All large sources alongside their computed half-size versions](images/dock-icon-sources.png)

The output remains a character grid: the number and identity of occupied cells change discretely. Fractional placement and coverage make those changes gradual; this does not turn the artwork into a continuously scalable bitmap.

## Timing and input

- Entry takes up to 220 ms, exit up to 160 ms, with cubic deceleration.
- Reversals start at the current size, with duration scaled to the remaining distance.
- Animation Off applies the target size immediately. The system Reduced Motion preference does not affect the app; see [the current motion policy](../DESIGN.md#motion-policy), which supersedes the older verification below.
- A stationary pointer is re-evaluated after layout changes and overlays. Blur clears hover; hidden pages reset Dock motion. Paging discards old motion.
- Continuous frame scheduling ends when interpolation settles. Existing clock updates and other active apps retain their own schedules.

The Dock grows upward as needed. Its frame and hit rectangles occupy whole cells; icon sampling retains fractional position/size inside them. Launch feedback, running/minimized indicators, context menus and captions keep their previous roles.

## Reproduce

```sh
npm test -- tests/computer.test.js --grep Dock
npm run test:production -- tests/dock.browser.spec.js
# In another terminal:
npm exec vite preview -- --host 127.0.0.1 --port 5183 --strictPort
node tests/capture-dock-motion.mjs
node tests/benchmark-dock.mjs
```

`DOCK_URL` selects a different preview origin. `DOCK_OUTPUT` and `DOCK_LABEL` identify benchmark files. Capture fixtures use fresh contexts, controlled time and the current display effects; they do not overwrite user preferences.

## Verification and cost

The committed implementation passes 80 unit tests and the three-entry production build in an isolated checkout. The browser matrix scheduled 378 cases: 361 passed initially, 14 were intentionally skipped, and three WebKit menu cases failed. Each of those three subsequently passed three clean repeats; all three also passed against both the previous and current production builds. Thus all 364 runnable cases completed successfully, with the initial menu intermittence retained here rather than described as a clean aggregate run. No new menu implementation change was inferred from those results.

Eighteen additional Dock checks passed against the current production build across installed Chrome, Playwright WebKit and Firefox. They cover both routes, intermediate sizes, reversal, clicks during motion, stable captions, Animation Off/Reduced Motion, stationary-pointer layout changes, blur and narrow paging beneath fisheye. The current three production menu checks are separate from those eighteen. Engine coverage does not qualify native Safari or physical touch hardware.

The capture harness produced 31 original production images: five phases at six layout/theme combinations, plus the full 42-icon source/compact comparison. Representative desktop, tablet, narrow/high-DPR, Playroom and theme states were inspected. The source detector returned `[]`. Its live-page scan flagged the existing RGB LED bulb pattern twice as a radial halo; that requested display texture was retained. These scans do not substitute for rendered/interaction review.

Installed headless Chrome on an Apple M1 Max, 1440×960, fresh production contexts; six warmup hovers followed by eighteen rapid transitions and an exit:

| Display effects | Before median / p95 | After median / p95 | Before / after sampled frames | Settled line writes |
| --- | --- | --- | --- | --- |
| Off | 1.6 / 1.7 ms | 2.0 / 2.3 ms | 21 / 120 | 0 / 0 |
| Default on | 1.6 / 1.7 ms | 2.0 / 2.4 ms | 21 / 119 | 0 / 0 |

These timings include CPU character composition, DOM/semantics updates and forced layout. They exclude painting/presentation, the display filter's GPU cost and native input latency. The new version intentionally renders more frames to interpolate the hover. Its median sampled frame costs about 0.4 ms more in this fixture; this is not an FPS or 4K performance claim. After settling, Dock motion is inactive and the normal clock wakeup remains; no line writes occurred during the measured settled second. [Raw measurements and source revisions](dock-benchmark.json).
