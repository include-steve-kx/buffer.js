# Menu, RGB display and cursor follow-up

December 1, 2026. This is a refinement of the shared HTML character desktop across Computer, Playroom and the playground. The classic page and the separate WebGL ASCII lab are outside this change.

## Root cause and menu repair

Both app routers cached hover by region ID. Menu rows reuse IDs such as `menu-0-0` across different root menus and popups. A replacement under a stationary pointer could therefore skip its hover handler. Computer also gated hover on integer-cell movement. More seriously, a root switch changed the menu model immediately, while hit regions and their callbacks still described the previous painted frame: a second move/click before requestAnimationFrame could execute the previous row's logic. A deterministic two-move browser fixture reproduced the missing-submenu case before the fix. Separators and padding had no item handler to remove an old child; overflow roots had no hover-switch metadata.

`GridMenus` now owns live layout, hit testing, selection and hover. Both app routers use it for menu input; paint regions are snapshots, and an obsolete callback cannot activate a replacement generation. Top and overflow roots have stable identities and fresh open providers. Reconciliation after popup/layout changes handles a stationary pointer. Leaf, disabled, separator and border hover trim descendants without invoking actions. Mouse, touch and keyboard have explicit selection ownership, so repaint cannot reopen a keyboard-closed child or open an untapped touch branch. Wheel input targets the menu actually under the pointer. Shadows block the scene beneath them; blur/margin clicks dismiss menus; very small surfaces close safely. App, settings and context popups use the same core.

The new regression scenarios cover fast root/child changes and clicks before paint, reused IDs, stale callbacks, descendants, disabled/empty menus, keyboard focus, synthetic touch taps, re-entry, overflow, left-opening children, parent scrolling, viewport changes, blur and margins. Existing application tests continue to cover source editing, Terminal, drawing, creative tools and lifecycle.

## RGB texture and captured defaults

The user's active Chrome Playroom tab was read before edits at 1676×963 CSS pixels/DPR 2. DOM-backed mask variables were LED 0.12/pitch2.5 CSS px, scan 0.08/pitch4 CSS px, vignette 0.30. The active SVG scale 54.18778686509664 at 1676×963 corresponds to the existing bounded lens's 8% strength. All four effects were enabled. Fresh/reset defaults now use these values: **LED 12% / 5 physical px; scan 8% / 8 physical px; vignette 30%; fisheye 8%**. Explicit saved settings remain authoritative.

A triad of rounded red, green and blue emitters replaces the monochrome dots. Gradients repeat without per-bulb elements; multiplication modulates the source channels, so dark pixels stay dark and bright neutral areas reveal RGB. RGB primaries are deliberate screen components requested by the user, rather than new theme accents. Pixel tests verify distinct channel dominance and complete-triad repeats in Chrome/WebKit/Firefox at DPR 1, 2 and 2.4; the physical scan pitch and vignette checks remain.

The pixel fixture isolates the masks over a solid field, hiding the HTML runs so their fractional-height background edges cannot contaminate the measurement. At fractional DPR, Chromium's CSS tile quantization slightly shifts antialiased scanline-edge coverage: the 2.4× fixture allows less than five output levels of adjacent-cycle difference and requires each four-physical-pixel period's mean intensity to agree within two levels. Integer-DPR repeats retain the stricter three-level limit. This is browser rasterization tolerance, not a separate CSS-pixel setting.

## Pointer performance evidence

The cursor formerly updated left/top in a capturing window listener. The stage handler then read its bounds for picking, which could flush layout for that movement. The same 16px image now moves using translate3d with a narrowly scoped will-change hint. It remains outside the filtered presentation, including fullscreen, with the same status images and hotspots. Lens math, quantized map, source/display conversion and geometry were preserved.

[Raw before/after measurements](pointer-benchmark.json) use installed headless Chrome on the M1 Max at 1676×963/DPR 2, the captured display configuration, a static app, 105 synthetic pointer events at rAF cadence, 15 warmup and 90 measured callbacks. During within-cell movement with fisheye enabled, layout counts fell from 106 to 1 in Computer and 107 to 2 in the playground. Across-cell movement fell from 209 to 104 in both, retaining the necessary character-display redraws. No measured sequence rebuilt a lens map.

Callback p95 stayed approximately 16.7–16.8ms in these fixtures; this is not a measured FPS or physical input-to-photon improvement. Main-thread task duration varied: Computer across-cell/fisheye fell from about 398 to 344ms over the sequence; the playground's equivalent sequence was approximately unchanged. The repair removes avoidable layout churn; the full-display SVG filter and ordinary browser event/compositing scheduling still have costs. Native Safari, physical touch and perceived latency under the user's full browser workload are not qualified by headless tests.

References: [transform/compositing guidance](https://web.dev/articles/animations-guide), [CSS multiply blending](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/blend-mode). The HTML character renderer, theme tokens, typography, compact Dock and sourced cursor assets remain.

## Completed verification

- `npm run verify`: **62 unit tests passed**, production build passed, **292 browser checks passed / 14 intentional skips** across installed Chrome, Playwright WebKit and Firefox. Skips cover browser-specific fullscreen, touch emulation, live DPR/performance counters and fake-camera support. No test failed in this completed run.
- Built-production preview: **21 checks passed** across all three engines, covering rapid menu switching, descendants, stale actions, keyboard/touch ownership, overflow, scrolling, resize, persisted defaults and the physical-pitch/RGB pixel checks.
- The embedded-stage geometry fixture now waits for lens readiness and a painted layout before pointer input. Twelve consecutive WebKit repeats passed; its earlier intermittent null-pointer assertion did not establish an application defect. No lens or picking formulas were changed.
- Independent finish review: **ship**, no material fixes, all **15 required original captures** inspected. The review preceded the final complete test run; its pending-test qualification is preserved in the review record (`.impeccable/review/menu-display-finish-review.md`, local artifact).
- Live in-app preview: root switching and opening/replacing Display effects descendants verified at **576×808 CSS pixels / DPR 2.400000095**. The user's Chrome configuration was captured before changes; Chrome's automation connection later failed to reattach, so final live interaction used a fresh in-app preview. Installed Chrome still passed the complete automated run.
- Cursor assets: 11 existing rasters checked, no missing provenance. No new shipping raster assets. The single refinement detector run returned zero primary findings and six advisories for intentional RGB/black mask components.

Representative original captures: subtle defaults (`.impeccable/review/menu-display-default.png`, local artifact), strong RGB-only demonstration (`.impeccable/review/menu-rgb-strong.png`, local artifact), replacement root menu (`.impeccable/review/menu-display-switched.png`, local artifact), coarse narrow layout (`.impeccable/review/menu-mobile-24.png`, local artifact), actual fractional-DPR preview (`.impeccable/review/menu-user-576.png`, local artifact). The strong RGB demonstration uses 65% strength / 12px pitch; it is not the default.

`tests/capture-menu-display.mjs` reproduces the capture matrix; `tests/benchmark-pointer.mjs` reproduces the pointer-work measurement. The temporary production-preview server was stopped after verification; the existing development server on port 5180 remains available.
