# Display effects

Implemented 2026-12-01 for the graphics playground (`/`) and Computer (`/computer.html`). Playroom now runs as an app inside Computer; its old page redirects to that same display. The original `/classic.html` example keeps its original renderer.

Open **View > Display effects**. Computer also exposes the menu in **Settings > Display effects**; the playground has the same button in its **Display settings** window. Menus, switches and numeric choices are drawn in the shared character grid.

| Effect | Controls | Default |
| --- | --- | --- |
| LED texture | Enabled, strength, RGB triad pitch | On, 12%, 5 framebuffer pixels |
| Scan lines | Enabled, strength, band pitch | On, 8%, 8 framebuffer pixels |
| Bloom | Enabled, strength, spread, brightness threshold | On, 100%, 8 framebuffer pixels, 25% threshold |
| Vignette | Enabled, strength | On, 30% |
| Fisheye | Enabled, strength | On, 8% |

The LED, scanline, vignette and fisheye defaults reproduce the user's active Chrome Playroom configuration, read before changing the implementation on December 1, 2026 (1676×963 CSS pixels, DPR 2). Bloom now uses the user's December 2 settings from `/computer.html?app=playroom`: enabled, 100% strength, 8 physical pixels, 25% threshold (1676×907 CSS pixels, DPR 2). These defaults apply to fresh sessions, omitted project fields and Reset display effects in both interfaces. Explicit saved project/session settings remain authoritative; older display records gain missing bloom fields without resetting other choices.

The master **Display effects enabled** switch bypasses all five without losing their individual settings. **Reset display effects** restores the table above; it does not change typography, theme, world zoom, authored cells or open documents. Strengths and pitches are validated. Presets are available up to 65% for the masks and 35% for fisheye. Stronger settings are visual experiments.

## Bloom controls

Open **View > Display effects > Bloom**, or use the same submenu in Settings / Display settings.

- **Enabled** turns the glow on or off without changing the other effects.
- **Method:** SVG reference (default), SVG soft glow, SVG bitmap input, SVG vector input, Cell glow (coarse), Cell glow (glyph detail), GPU Gaussian, GPU Dual Kawase or GPU mipmap. The two SVG inputs use cached 4 × 8 glyph coverage and final cell colors, then supply a small PNG or live SVG paths to the existing filter for blur/addition, without a visible overlay. Cell glow estimates emitted light from the final cells and cached font coverage; it never captures the HTML image. These two modes require WebGL2 floating-point targets and additive CSS blending. The bitmap/vector SVG inputs need no WebGL or native HTML capture. The three native GPU methods require HTML capture. Unsupported implementations keep SVG running and report the fallback in this menu.
- **Glow resolution:** Half or Quarter for native HTML-capture GPU modes. Cell glow instead uses one light sample per cell (coarse) or a 4 × 8 coverage mask per cell (glyph detail), selected through Method. Only the glow is reduced; source text stays in its original HTML at full display resolution.
- **Strength:** 0–150%. Higher values add more light; the original glyph image remains underneath.
- **Spread (framebuffer px):** 1–16 physical pixels in the menu. Larger values make a wider halo. The renderer divides this by DPR; character size and canvas zoom do not change its physical scale.
- **Brightness threshold:** 0–100%. Only light above this linear-light brightness level contributes to the glow. Pixel methods test source pixels; Cell glow tests foreground/background colors separately before weighting them by cached coverage. Lower thresholds include more midtones. At 100%, no pixels contribute. SVG soft glow deliberately omits threshold extraction and disables this control.

The defaults are 100% strength, 8px spread and 25% threshold. Strong settings can wash out contrast, as with other display experiments. Bloom settings persist with each interface's normal preferences/project. The controls, like the rest of the interface, remain characters in the shared stage.

![Bloom controls in the shared character menus](images/bloom-controls.png)

This control screenshot predates the latest default values and method selector. See [the bitmap/vector SVG comparison](svg-input-bloom.md), [the cell-derived comparison](cell-bloom.md) and [the pixel-method comparison](bloom-methods.md) for measurements, and [interaction performance](display-performance.md) for the earlier passive-pointer optimization.

On small grids, open View through **»** when it does not fit in the top bar. Overlapping cascades open with a click/tap and show **< Back** in their header, so an automatically opened submenu cannot cover the next control. Adjacent wide-screen cascades still open on hover. **Arrow Left** returns to the parent; **Arrow Right** opens a selected branch.

Bloom extracts a luminance-based mask from the already-warped source in linear RGB, multiplies it by the original source coverage, blurs the colored result, then adds that light to the original image in display sRGB. The final blend keeps the original DOM colors out of an 8-bit linear round trip, avoiding banded dark shadows. This is a practical display-space glow composite, rather than a claim of full HDR/photometric rendering. Source-alpha multiplication preserves antialiased glyph edges. Spread specifies the Gaussian standard deviation; most of the halo lies within about three times that value. The existing LED, scanline and vignette overlays follow the filtered image. The detached cursor remains outside the filter.

In the reference mode, fisheye and bloom share one SVG filter. Lens primitives explicitly retain sRGB map sampling; bloom primitives use linear RGB. Changing bloom strength, spread or threshold updates attributes in place without encoding another lens image or rebuilding glyph DOM. SVG soft glow reduces the Bloom graph from four primitives to blur/add, at the cost of including dark surfaces. Disabling bloom removes its blur path; disabling the master removes the complete filter. Strength 0, spread 0 through the API, or threshold 100% also remove the thresholded bloom path.

The GPU alternatives mount the same HTML presentation inside a drawable canvas, snapshot it with `GPUQueue.drawElementImageToTexture` during the browser's `paint` event, and filter its pixels with WebGPU. No glyph atlas, per-cell brightness calculation, duplicate text tree, serialization or JavaScript image readback is used. A full-resolution warp/base and final composite surround a half- or quarter-resolution bright pass and blur. Gaussian uses paired bilinear samples in two separable passes; Dual Kawase uses down/up filters; mipmap blends several spatial scales. The latter kernels approximate the requested spread and differ visually from the reference Gaussian. Static HTML does not schedule continuous paints. Resource limits, initialization errors and device loss restore the original DOM/SVG path. See [implementation and measured tradeoffs](bloom-methods.md).

For slower hardware, turning bloom off removes its filtering cost. Lowering a nonzero strength changes its appearance, and does not guarantee a cheaper blur. The new benchmark keeps the other four effects fixed and compares bloom off/default/wide glow: `node tests/benchmark-bloom.mjs` against a production preview on port 5183. It records CPU/DOM/layout separately from observed animation-callback intervals; those intervals do not establish GPU time or physical display FPS.

Primary references: [SVG color matrices](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/feColorMatrix), [SVG compositing](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/feComposite), and [filter color spaces](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/color-interpolation-filters). These describe the filter operations used here; performance remains browser dependent.

[Bloom verification, original renders and measured costs](bloom-validation.md).

## What remains HTML

December 2 follow-up: the user authorized replacing old per-page preferences with the newly inspected Playroom profile. Automatic session restore now applies that profile once, preserving documents and later preference changes; explicit project import is unaffected. See [defaults and navigation](desktop-navigation.md). This supersedes the earlier saved-preference behavior described above for that one migration.

Characters, windows, menus, tooltips, selection marks and every app remain row-batched HTML text inside `#stage`. The row spans now live in `.terminal-ink` inside a `.terminal-presentation` group. Hidden text/accessibility helpers remain siblings within stage. The detached vintage pointer remains outside the presentation group, including when it is mounted inside stage for fullscreen.

Three empty overlay spans paint repeating red/green/blue bulb triads, scan lines and vignette with CSS gradients. Each triad contains three rounded emitters and dark gaps; its pitch describes the complete RGB group. The overlay group multiplies the underlying image's channels, so light scene regions reveal the colored structure and black regions remain black. The RGB primaries are deliberate display components, rather than new theme ink or accent colors. They replace the original monochrome dot texture.

The spans have `pointer-events: none`, contain no UI text and add no elements per bulb or stripe. LED and scan pitch are specified in **physical framebuffer pixels**: CSS background sizes divide that pitch by the current device-pixel ratio. Resize/resolution listeners and a lightweight scheduler check keep them current when moving between displays or changing browser zoom. Typography continues using its existing independent character-size control.

In SVG modes, fisheye uses a hidden, zero-size filter on the presentation group. A detached 129×129 canvas encodes a small static RG displacement map as PNG only when viewport geometry or lens strength requires it. That encoder never enters the DOM and does not draw frames. Native GPU Bloom modes sample the same map in their pixel warp pass. Cell glow retains SVG for the HTML lens and samples that map when building its small emission field, before blurring it. Picking remains unchanged. New maps are preloaded and versioned before activation; canceled requests cannot replace newer settings. Ordinary text animation and changes to the other effects reuse the existing map. No scene pixels are read back during animation.

SVG bitmap/vector inputs keep blur and addition inside the same presentation filter. Bitmap input exports a small detached canvas as PNG, preloads it and updates `feImage`; one export stays in flight while newer updates coalesce, and outdated font/geometry/threshold results are discarded. Vector input updates reusable hidden SVG paths and alternates two IDs to refresh referenced images in WebKit. Both use bounded caches, keep unchanged scenes idle, and share the existing lens/picking. See [the measured comparison](svg-input-bloom.md).

Cell glow adds one empty WebGL canvas over the HTML presentation, before the masks. It contains only colored blurred light, with additive blending; it does not replace or duplicate text. Only changed rows are inspected and changed spans uploaded. Glyph coverage is analyzed once per unique glyph/font profile, including size, weight and DPR; steady interaction does not sample page pixels. Its coarse mode deliberately trades glyph shape for a smaller light map; glyph detail improves spatial shape but remains an approximation of browser text antialiasing. See [implementation and measured results](cell-bloom.md).

The masks sit **after** the warp, so their bulb/band spacing stays anchored to the physical screen. They also treat menus, windows and selection marks as part of the simulated display. The cursor stays crisp and unwarped. Its fixed 16px image moves with `translate3d` on a small composited layer; pointer events no longer write layout-driving left/top values before the grid's bounds read. This applies to the normal and fullscreen mount and preserves each status icon's hotspot.

## Fisheye and interaction

This is a bounded lens which fades to zero at the outer rectangle. It magnifies the middle and bends interior lines while retaining access to edge menus and Dock controls. It is not a photographic lens-calibration model. The underlying centered whole-cell layout and its authored coordinates are unchanged.

`buildLensMap` stores both displacement channels in RG8. Pointer conversion bilinearly samples those same quantized texels, rather than using a separate approximate analytical formula. The renderer compensates the SVG byte 128 neutral bias so it does not intentionally translate the grid. Browser filtering/interpolation can still move a rasterized glyph edge by a small fraction of a cell; rendered-marker tests check the actual output in all three engines, not only numerical round-trips.

`TerminalScreen.point()` converts the displayed pointer to source grid coordinates. `client()` numerically solves the reverse direction for controls and tests, using a damped two-dimensional solve that handles narrow/tall viewports. `relative()` provides unbounded source coordinates for captured drags. Painting, cell highlights, window dragging/resizing, selection, world panning, pinch and anchored zoom use this common coordinate system. Changing the lens cancels an active gesture and recomputes hover from the last physical pointer position. Character-size and viewport changes recalculate layout and picking together.

Setting lens strength to zero or switching off fisheye removes its warp and restores the identity transform; an active Bloom method may retain its own filter/backend. The master bypass hides all masks and releases both SVG and GPU presentation. Resizing discards a stale lens before preparing the new one; disposal cancels pending loads, releases resources, removes presentation layers and detaches input/resolution listeners. If map creation fails, the lens stays flat and the app reports the problem; the three CSS effects remain usable.

## API

The app-level functions persist changes and refresh interaction state:

```js
await bufferDesktop.setDisplayEffects({
  fisheye: true,
  fisheyeStrength: 0.18,
  ledPitch: 6,
});

await bufferComputer.setSetting("display", {
  scanlines: true,
  scanlineStrength: 0.18,
  vignetteStrength: 0.3,
});

await bufferComputer.setSetting("display", { enabled: false });

await bufferComputer.setSetting("display", {
  enabled: true, bloom: true,
  bloomStrength: 0.5, bloomRadius: 4, bloomThreshold: 0.25,
});
```

The core exports `DisplaySurface`, `displayDefaults` and `displaySettings`. A `TerminalScreen` owns `screen.display`; `configure(partial)` applies validated presentation settings, and `screen.display.ready` tracks the latest pending lens/backend update. `activeMethod` reports the actual method, including SVG fallback. For example, `{ bloomMethod: 'gpu-dual', bloomScale: 0.25 }` selects quarter-resolution Dual Kawase. The public app APIs should be preferred when changing a running desktop so its saved settings stay synchronized. Playroom runs inside Computer's shared session; playground project files include their display configuration and remain compatible with older projects that omit it.

## Browser behavior and performance

CSS/SVG rendering runs through the browser's painting/compositing pipeline. Hardware acceleration and filtering costs are browser dependent. The fisheye filter covers the complete display and can cost substantially more than the three simple masks, especially at 4K. The user's new default enables a weak 8% lens; turning it off preserves the remaining effects. Cursor layout work was reduced, but an HTML pointer still depends on main-thread event delivery and browser compositing. This is not a promise of zero input-to-photon delay.

`tests/display.test.js` validates settings and map bounds, neutral edges, 1,815 fractional-coordinate round-trips and monotonicity. `tests/display.browser.spec.js` verifies all three routes' shared display integration through the two app entrypoints, saved settings, menu input, painting, panning/zooming, window dragging, stationary hover, map reuse/races, invalid imports, cleanup, rendered fiducials at HD/4K, physical dot/band repeats at DPR 1/2, vignette darkening, and Chromium fullscreen/live resolution changes. Chrome, WebKit and Firefox are engine tests, not physical-device or native Safari qualification. Final results are recorded in [display validation](display-validation.md).

Current menu, RGB and cursor results: [follow-up validation](menu-display-validation.md), including before/after pointer measurements. The original [display validation](display-validation.md) records the first implementation and its earlier defaults.

Primary technical references: [CSS gradients](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/gradient), [multiply blending](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/blend-mode), [transform/compositing guidance](https://web.dev/articles/animations-guide), [SVG displacement](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/feDisplacementMap), and the [Filter Effects specification](https://www.w3.org/TR/filter-effects/#FilterProperty), which defines pixel filtering and the fact that it does not change browser hit testing.
