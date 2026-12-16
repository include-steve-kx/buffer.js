# WebGL renderer

WebGL2 is the default Computer renderer on `main`, merged from `codex/webgl-renderer` (original HTML baseline `aa2289c8157cde6fbce7cf75c0fc0563af59a65e`). Run `npm run dev -- --port 5184` and open `/`; `/computer.html` remains a compatible entry. The standalone playground and classic demo have been removed. Old Playroom URLs resolve to Computer; Playroom remains available inside the desktop.

## Selection and API compatibility

```js
const screen = new TerminalScreen(stage, { renderer: 'webgl2' });
await screen.rendererReady;
screen.buffer.set(12, 6, '@', '#c9cbd0', '#10167d');
screen.buffer.b[7][12].c = 'X';
screen.buffer.draw();
await screen.setRenderer('html');
console.log(screen.rendererInfo);
```

The explicit constructor option wins, followed by `?renderer=html|webgl2`, the shared `buffer-renderer-v1` local preference, and this branch's WebGL default. View → Renderer switches and saves that preference. A query parameter chooses the mode again on reload. Fallback never replaces the requested preference. Unknown explicit renderer names reject.

`setRenderer` prepares the new presentation before committing it. Fonts, cells, windows, selections, cameras, documents and undo histories are shared. Superseded switches return `null`. `rendererInfo` reports requested/effective renderer, readiness, fallback reason, and diagnostics. Only the active backend paints; WebGL has no HTML character rows, CSS display masks or SVG filters.

The original `Buffer(width, height, htmlContainer)` remains HTML by default. CPU-only window buffers allocate no GPU context. `buffer.setRenderer(adapter)` opts into an adapter implementing `present(buffer, dirtyRows)` and optionally `invalidate()`. The adapter consumes dirty rows after successful presentation; the host owns its disposal. Detach with `setRenderer(null)`. Existing explicit HTML calls and console output retain their meaning. There is no per-cell DOM element contract in either modern backend.

## Cells, glyphs and coordinates

Apps, layers, software 3D and shadows compose the same final `Pixel` values. GPU records contain four uints per cell: glyph ID, foreground RGBA8, background RGBA8, and style-run length. Final-value comparison prevents clear/recompose cycles from uploading unchanged cells. Contiguous changed spans use `texSubImage2D`; more than 25% changed cells or 32 spans chooses a full upload. The threshold constants are explicit and covered by independent cell-table tests.

Ordered instanced quads draw each style-run background before its glyphs, preserving sibling paint order and overhang. A padded R8 texture-array atlas stores monochrome coverage, independent of colors. Color-font glyphs allocate a separate RGBA atlas only when encountered. All interface glyphs are prewarmed; other codepoints are added on demand. Baseline, bearings, font fallback, selected genuine weight, size and DPR come from the actual loaded font. Canvas 2D prepares atlas assets, never visible text.

The current top-left X/right, Y/down coordinates, fractional font pitch, centered margins and taller menu cell remain unchanged. DPR changes raster resolution; character size and world zoom retain separate meanings. Canvas CSS dimensions match the measured stage. A cached DOM baseline measurement aligns text; Chromium glyph origins follow that engine's vertical snapping without snapping cell rectangles. The original quantized fisheye map drives both GPU sampling and CPU hit testing. There is no GPU picking readback.

The model still stores one Unicode codepoint per cell. This is not a new grapheme, shaping or double-width terminal implementation. WebGL antialiasing can differ from browser HTML text; the font/weight and cell geometry remain the same.

## Display pipeline

Source drawing → existing fisheye mapping → bright extraction/soft input → separable Gaussian blur → display-space glow addition → RGB bulbs/scanlines/vignette. Highlights and window shadows remain where the original composition puts them; the independent vintage cursor stays outside the filtered stage.

The saved `svg` and `svg-glow` IDs retain their existing controls and appearance distinction. In WebGL they select shaders, not SVG input bridges. Original thresholds linear-light luminance before downsampling. Soft glow ignores threshold. The sharp source retains display-space colors; premultiplied glow is filtered in linear light and converted for addition once. The removed cell/input methods are not restored.

Blur uses full resolution at spread ≤4 physical pixels and half resolution above 4. Cached normalized Gaussian weights pair neighboring taps for linear texture filtering. RGBA16F glow is preferred; unsupported float framebuffers retry RGBA8. The source and lens stay full resolution. Effects off draws directly to the canvas; unused targets are released. No automatic character-resolution reduction changes the workload.

## Recovery and resource ownership

There is one WebGL context per stage. Texture/viewport limits and a 256 MiB estimated allocation ceiling guard GPU resources; browser/driver allocations are not a portable total VRAM measurement. Atlas capacity is bounded. Unsupported or over-budget content falls back to HTML with its CPU model intact and an in-stage explanation.

Context loss temporarily suspends GPU presentation. Restoration creates new programs, atlases, cells and framebuffers from the current model. Lost-context handles are abandoned rather than deleted after restoration; atlas epochs prevent pending font requests from committing stale handles. If recovery has not completed within 1.5 seconds, HTML takes over. A later explicit WebGL selection retries. Failed constructor initialization also releases its context. Disposal releases resources, listeners and the owned context. Font requests are versioned, preserve IME composition and discard superseded preparations. Zero-size hosts do not draw.

Invisible native inputs, accessibility controls and the detached cursor remain DOM elements. They provide IME, clipboard, passwords and keyboard/screen-reader behavior; they do not duplicate the visible character image.

## Verification and measurements

`npm test -- tests/renderer.test.js` covers the adapter, final-value packing, partial/full updates, normalized kernels and stale font resources. `BUFFER_TEST_URL=http://127.0.0.1:5184 npm run test:browser -- tests/webgl.browser.spec.js` checks actual pixels, every font face, both interfaces, switching, lens picking, context loss, allocation fallback, hidden hosts and disposal. Set the URL explicitly to avoid testing the protected port 5180 checkout. Legacy SVG/DOM structural tests explicitly choose HTML; functional interaction tests continue to exercise the new default.

`node tests/capture-webgl.mjs` creates paired frozen views and typography sheets. `node tests/benchmark-webgl.mjs` runs the production comparison at `WEBGL_URL` (default port 5186), with separate CPU, rAF, input and GPU measurements. Defaults are five paired rounds, five seconds and seeded balanced backend order. Each primary condition/backend receives 120 warm-up frames initially and 12 settling frames on repeated rounds; warm-up is excluded from timed CPU/CDP measurements. Startup, font construction, selected narrow/italic-font stress cases, GPU queries and traces run separately. `WEBGL_BENCH_PHASE=timing|baseline|diagnostics|fonts`, `WEBGL_BENCH_WORKLOADS`, `WEBGL_BENCH_PRESETS` and `WEBGL_BENCH_DPRS` support focused reruns. Raw samples are compressed separately from readable summaries; `node tests/analyze-webgl.mjs` summarizes them without discarding outliers. Short harness checks are not qualification results. [Browser qualification](webgl-verification.md) records the exact scope and native Safari limits.

The architecture takes inspiration from the local ASCII shader lab's atlas lifecycle, upload batching and asynchronous timer queries, and [xterm.js's glyph renderer](https://github.com/xtermjs/xterm.js/blob/master/addons/addon-webgl/src/GlyphRenderer.ts). It follows [WebGL resource and batching guidance](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices). It does not import the lab's coordinates, automatic glyph selection, Three.js dependency or separate HTML controls.

[Measured comparison and recommendation](webgl-comparison.md) includes the 820-case primary matrix, 50-case final-build repeat, paired views, GPU/CPU costs and raw data. Pending font resources are released when superseded even while IME delays commit; the startup promise also waits for an effective fallback presentation.
