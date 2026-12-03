# WebGL backend verification

The production bundle for source revision `23d49c002c1097347b130ff5bc62b0b4338e5095` is the qualification build. The original checkout remains at `aa2289c8157cde6fbce7cf75c0fc0563af59a65e`; its media edits and port 5180 server are separate from this worktree.

## Final production checks

The build completed successfully. The renderer-specific production checks passed with one browser worker:

| Browser | Cases | Coverage |
| --- | ---: | --- |
| Installed Chrome | 14 | Both interfaces, one active presentation, direct mutation and actual pixel values, unchanged/sparse uploads, backend swaps, every offered font face/weight, fisheye picking, context restoration, unavailable WebGL, rapid typography changes, zero-sized hosts, RGBA8 retry, allocation fallback, clickable cells, pending IME/font resources, delayed HTML preparation and Retina typography |
| Playwright WebKit | 4 | Every offered font face/weight, context restoration, delayed HTML preparation and Retina typography |
| Firefox | 3 | Both interfaces, delayed HTML preparation and Retina typography |

The independent glyph image check compares captured M/g/@ coverage and centers against the HTML renderer. It allows less than one physical pixel of horizontal rasterizer variation and less than 0.6 pixels vertically, with coverage ratios from 0.85 to 1.15. It does not relax cell geometry, glyph presence, font family or weight requirements. Chrome's frozen Plex, Victor Mono Italic and VT323 samples have identical measured coverage and centers; fractional Turret Road positions differ slightly.

Five focused unit checks also passed: adapter/direct Pixel invalidation, style-run order and final-value equality, fragmented/full uploads, normalized Gaussian kernels, and release of superseded/disposed typography preparations. The retained HTML mode's four bloom-method structural checks passed separately.

## Application interaction qualification

During implementation, the directly relevant existing browser checks covered menus and nested transitions, padded top-menu hit areas, window occlusion and all resize edges/corners, scrollbar dragging/wheel behavior, terminal tail scrolling, search, window headers, drawing controls, pan/zoom/stamping/undo, editor Save/Run, failed and superseded font loads, IME focus, and the 27 creative applications at a compact 390px viewport. An earlier production build at `4ff00ca` passed 20 selected application/renderer cases. The final production checks above rerun the renderer and lifecycle paths changed afterward; unrelated app suites were not repeated.

Invisible browser inputs, clipboard/IME handling and the detached cursor retain their existing execution paths. Photo Booth's deterministic generated portrait is used for rendering benchmarks; real camera permission/device behavior is not requalified by that fixture. Browser-only shell access and QuickJS program execution remain unchanged.

## Native Safari

The native Safari app displayed the default WebGL-requested login and desktop correctly, and Return completed sign-in. This was a visual/sign-in check, not the Playwright WebKit run. Native Safari pointer automation was unavailable in the current computer-use session, so no native Safari pointer-performance or complete native input qualification is claimed.

## Reproduction

Serve the already-built production bundle on port 5186, then run:

```sh
BUFFER_TEST_URL=http://127.0.0.1:5186 npm run test:browser -- tests/webgl.browser.spec.js
BUFFER_TEST_URL=http://127.0.0.1:5186 npx playwright test tests/webgl.browser.spec.js --project=webkit --grep 'all font faces|rendered glyph coverage|pending HTML preparation|context loss restores'
BUFFER_TEST_URL=http://127.0.0.1:5186 npx playwright test tests/webgl.browser.spec.js --project=firefox --grep 'both interfaces|rendered glyph coverage|pending HTML preparation'
npm test -- tests/renderer.test.js
```

The test runner defaults to Chrome; explicitly naming WebKit/Firefox keeps those checks scoped. Do not run these commands during the performance comparison. [Frozen capture metadata](images/webgl/comparison.json) records the production source revision, browser, dimensions and image differences. [Renderer guide](webgl-renderer.md) documents resource ownership and compatibility limits.
