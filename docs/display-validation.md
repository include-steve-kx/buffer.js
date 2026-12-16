# Display effects validation

Verified locally on December 1, 2026, on an Apple M1 Max. This extends the shared HTML desktop; it does not change the separate WebGL shader lab or the classic renderer.

## Automated checks

`npm run verify` passes: **55 unit tests**, the production build, and **273 browser checks** across installed Chrome, Playwright WebKit and Firefox. Twelve browser-specific checks are intentionally skipped. The complete run is recorded in `/tmp/buffer-display-verify-final.log`. An initial full run exposed an existing Firefox audio-start timing race in a music-pad test; that test now waits for recorded-note state before finishing the phrase. Four isolated repeats and the final complete suite pass.

The display addition contributes four unit tests and 22 browser passes (two intentional engine skips). Its numerical checks include 1,815 fractional-coordinate round trips at multiple lens strengths, odd dimensions, ultrawide and tall viewports. Browser checks independently inspect actual rendered marker positions at HD and 4K, rather than validating only mutually inverse functions. Picking, declarative clickable cells, highlighting, painting, window dragging, world pan/zoom, typography, stationary hover, map reuse/cancellation, validation-before-import, disposal, fullscreen cursor placement and live DPR updates are covered. Pixel fixtures verify physical scan-line/LED repeats at DPR 1 and 2, vignette darkening, and clean bypass.

Chrome/WebKit/Firefox engine tests are not native Safari or physical-device qualification. Screenshot tolerances allow small engine-specific glyph/filter interpolation differences.

## Visual evidence

`node tests/capture-display.mjs` creates 17 captures with no page errors, enumerated in `.impeccable/review/display-captures.json`: bypass/default/individual effects/combined, cascading controls, Computer, Playroom, Photo Booth Demo, playground and Display settings. Viewports include 1280×720, 574×807, 390×844 at both 16px and 24px typography, and 1024×768. The actual in-app viewport, 1280×720 at DPR 2, is captured separately at 2560×1440 raster size. All originals were opened for inspection. Stronger individual-effect captures illustrate the available range, not the shipped defaults.

The detector ran once on changed application targets. It returned **zero primary findings** and three advisories for literal black in the CSS masks. These are intentional neutral darkening operands, documented in the display guide; no theme accent or panel color was added. The cursor provenance scan checked 11 shipping rasters with zero missing origins. No new decorative raster ships; the lens lookup is generated runtime data.

The existing palettes, font metrics, compact Dock, detached cursor and character-window grammar are preserved. `DESIGN.md` and `.impeccable/design.json` retain their previously documented historical snapshots; no unrelated system refresh was performed. Current feature behavior is recorded in PRODUCT.md, the computer surface brief and the route guides.

The independent finish reviewer opened all 17 originals and returned **ship**, with no material fixes. Its five-section record is `.impeccable/review/display-finish-review.md`. The live in-app preview was also exercised through the character menus: fisheye was enabled, a Photo Booth Demo control was clicked through the warp, and Reset display effects restored the flat starting configuration. The final View > Display effects cascade is visible at the user's 574×807 viewport; the earlier 1280×720/DPR2 view is also captured. No actual webcam was started.

A production-bundle rendered-marker probe (`LAB_URL=http://127.0.0.1:5181 node tests/probe-display.mjs`) activated the maximum lens successfully in Chrome, WebKit and Firefox, with no page errors. Actual marker-centroid distance from the inverse-mapped expected position was approximately 0.40, 0.47 and 1.30 CSS pixels respectively. The probe log is `/tmp/buffer-display-production-probe.log`.

## Performance

Run `LAB_URL=http://127.0.0.1:5181 node tests/benchmark-display.mjs` against a production preview. [Raw measurements](display-benchmark.json) contain all nine cases, settings and browser version. The fixture is a maximized animated XYZ-axis scene, 15 warmup callbacks and 90 measured callbacks per case, without a concurrent regression/capture process.

| CSS viewport / DPR | Configuration | CPU median / p95 | Callback interval median / p95 |
| --- | --- | --- | --- |
| 1920×1080 / 1 | Bypass | 5.1 / 5.8 ms | 16.7 / 16.7 ms |
| 1920×1080 / 1 | Default masks | 5.0 / 5.5 ms | 16.7 / 16.8 ms |
| 1920×1080 / 1 | Masks + fisheye | 5.0 / 5.7 ms | 16.7 / 49.9 ms |
| 3840×2160 / 1 | Bypass | 17.6 / 20.1 ms | 16.7 / 33.4 ms |
| 3840×2160 / 1 | Default masks | 17.5 / 18.5 ms | 16.7 / 33.4 ms |
| 3840×2160 / 1 | Masks + fisheye | 17.4 / 18.4 ms | 16.8 / 50.1 ms |
| 1920×1080 / 2 | Bypass | 5.1 / 5.9 ms | 16.7 / 16.7 ms |
| 1920×1080 / 2 | Default masks | 5.0 / 5.6 ms | 16.7 / 16.8 ms |
| 1920×1080 / 2 | Masks + fisheye | 4.9 / 5.5 ms | 16.7 / 33.3 ms |

CPU includes scene composition, DOM updates and forced layout; it excludes asynchronous rasterization/compositing and GPU completion. Callback intervals report scheduling pressure, not measured GPU duration or guaranteed displayed FPS. The default masks add little measured CPU overhead. Fisheye occasionally produces longer callback intervals and remains optional/off by default. A 4K CSS viewport contains substantially more HTML cells than a 1920×1080 viewport at DPR 2, although both can have a 4K framebuffer.

No case regenerated a displacement map during its measured frames. Lens preparation took approximately 9–22 ms in these cases. The lookup changes only for viewport geometry or lens strength; normal scene animation, text edits and mask controls reuse it. Browser/hardware filter costs vary.
