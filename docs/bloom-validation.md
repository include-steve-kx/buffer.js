# Bloom validation

This is the initial implementation's historical record, with its original 25% / 2px / 50% defaults. The user subsequently selected 100% / 8px / 25% as the defaults. [Current defaults and interaction-performance measurements](display-performance.md) supersede the initial defaults and expand measurement beyond JavaScript/layout.

Verified locally on December 2, 2026 against the production implementation published as `8024a40` on an Apple M1 Max.

## Automated checks

- **117 unit tests pass**, including bounded settings, older-profile merging, physical spread conversion, reset controls and compact cascade ownership/Back behavior.
- The three-entry **production build passes**.
- All **21 final bloom browser checks pass**: seven cases each in installed Chrome, Playwright WebKit and Firefox. They cover real white/colored halos, threshold rejection, unchanged dark source colors, clean bypass, actual pixel spread at DPR 1/2/2.4, picking, single-filter/map reuse, pending-map cancellation, zero-size hosts, resize, disposal, all three pages' menus/persistence, coarse overflow navigation and older saved profiles.
- A separate final **15-case shared-menu matrix passes** across the same engines, including explicit compact cascades, Back, adjacent hover, live item ownership, keyboard/touch behavior, scrolling and resize.
- Existing display integration checks on the final blend returned **26 passes and four intentional engine skips**. One WebKit overflow click in the combined bloom/display run missed the More menu; bloom fixtures now wait for pointer delivery before pressing, and the final 21-case bloom run is clean. Native input is still used, with no action retries or production bypass.
- Before the compact-menu/color refinements, the broader display/menu/navigation/typography/login matrix returned **137 passes and four intentional skips**. Those 141 cases were not all rerun after the focused refinements.

The initial narrow-menu assertion expected automatic opening even when the child covered its parent; it now verifies explicit opening and Back. The legacy-profile fixture injects its record on page initialization so Computer's pagehide autosave cannot overwrite it before restore. Visual review also exposed dark shadow banding from routing the base image through 8-bit linear filter buffers. Highlight extraction/blur remain linear; the final sRGB add preserves the original base, and the final pixel fixture verifies an unlit dark patch against the bypass image.

These are browser-engine checks. Native Safari, physical input latency and physical display FPS have not been qualified.

## Rendered evidence

`node tests/capture-bloom.mjs` generated six original production PNGs with no page errors: off/default/strong glow in the green theme, paper, a 390 × 844 coarse grid and the Bloom menu. Every original was opened for inspection. The sources remain ignored under `.impeccable/review/bloom/`; selected originals and their provenance are published in [images](images/SOURCES.md).

![Stronger bloom: 75 percent strength, 6px spread, 25 percent threshold](images/bloom.png)

This stronger fixture illustrates the adjustable range. Defaults are 25% strength, 2px spread and 50% threshold.

## Performance measurement

[Raw results](bloom-benchmark.json), reproduced with `node tests/benchmark-bloom.mjs` against the production preview on port 5183. Each view uses a maximized XYZ scene, the four captured display effects held constant, 15 warmup callbacks and 60 measured callbacks. Each frame changes the scene and explicitly composes/draws it. Capture and regression processes had finished before measurement.

CPU values below are **median / p95 milliseconds** for composition, DOM update and forced layout. They exclude asynchronous raster, compositing and GPU completion. Wide glow uses 75% strength, 6px spread and a 25% threshold.

| CSS viewport / DPR | Bloom off CPU | Default bloom CPU | Wide glow CPU | Default rAF interval p95 |
| --- | --- | --- | --- | --- |
| 1920 × 1080 / 1 | 5.6 / 6.4 | 5.5 / 5.9 | 5.6 / 6.0 | 16.7 |
| 3840 × 2160 / 1 | 18.8 / 20.2 | 18.4 / 19.4 | 18.0 / 19.3 | 33.4 |
| 1920 × 1080 / 2 | 5.6 / 6.1 | 5.5 / 5.9 | 5.6 / 6.3 | 16.7 |

All nine cases recorded **zero lens-map builds and zero filter-graph builds during measured frames**, and no page errors. CPU measurements were similar within this fixture's variability. Observed rAF medians were approximately 16.7ms; the full 3840 × 2160 CSS grid had roughly 18ms CPU composition and 33.4ms rAF p95 with or without bloom. These callback intervals do not prove presented FPS or isolate GPU filtering cost. The 1920 × 1080 / DPR 2 case also produces a 4K framebuffer, with fewer source cells than the full 4K CSS grid.

Disabling Bloom, setting strength/spread to zero, or setting threshold to 100% removes its blur path. Lowering a nonzero strength is an appearance adjustment and does not guarantee lower filtering cost. Other scenes, browsers and hardware can behave differently.
