# Shared defaults, view navigation and window depth

December 2, 2026. Applies to `/`, `/computer.html` and `/playroom.html`; the classic example and separate WebGL lab are unchanged.

## Promoted live settings

The existing in-app Playroom was inspected before editing, using its rendered Settings controls, stage styles, display-mask variables and lens scale. Its viewport was 576×808 CSS pixels at DPR 2.400000095. The captured preferences are now the shared profile in `src/preferences.js`:

| Preference | Default |
| --- | --- |
| Theme | Blue / white |
| Character size / weight | 16px / Light (300) |
| Animation / minimization | On / genie |
| Idle warning / saver countdown | On, after 15 seconds / 10 seconds |
| Display master | On |
| LED | On, 12%, 5 physical pixels |
| Scanlines | On, 8%, 8 physical pixels |
| Vignette | On, 30% |
| Fisheye | On, 8% |

The user explicitly authorized replacing previous page settings. Automatic restore promotes older saved preferences **once per page**, tracked by `preferencesRevision`. Computer and Playroom receive the complete captured system profile. Index receives the common theme, character size, weight and display effects; its experiment controls remain local to its workspace.

Windows, unsaved text, virtual files, creative workspaces, authored cells, simulation state and camera positions are retained. Subsequent preference changes persist normally. Explicit JSON project import continues to honor the imported settings; the profile migration is applied only to automatic session restore. No per-frame storage writes were added.

## Navigation repairs

Effects windows previously sampled an effect directly with no view camera or input region. They now use the same centered `WorldCamera` projection as index and save a separate camera in each window. Labels and geometry follow that projection together. The drawing canvas retains its existing top-left document coordinates. Graph retains its upward mathematical Y axis and expression/range limits.

The other inconsistencies were separate wheel implementations, an old cached pointer in Computer's wheel handler, unnormalized line/page deltas, Graph zooming around its center, and index allowing modified wheel events through fixed UI. Both desktop routes now share `computer/viewports.js`; all pages share wheel normalization and zoom speed.

| Input | Index world / Effects / Draw / Graph |
| --- | --- |
| Wheel or trackpad scroll | Pan the canvas under the event |
| Ctrl, Command or Alt + wheel | Zoom around the pointer |
| Pinch | Zoom and pan around the moving midpoint |
| Middle drag / Space + drag | Pan without editing |
| `+` / `-`, menu or zoom button | Zoom around the view center |
| `Home` | Center the view; Draw returns to its document origin; retain zoom |
| Arrow keys | Pan, except while editing text or operating a menu |
| 100% command / percentage button | Restore zoom without changing character size |

Character-world magnification remains 25–800%. Graph keeps its existing broader mathematical range. Its ordinary wheel now pans; modified wheel zooms, matching the other canvases. Plain dragging in Effects or Graph pans; a Graph tap still inspects coordinates. One-finger Draw input keeps its drawing/text tools. Touch drawing starts after movement or a completed tap so joining a second finger cannot leave an accidental dot before a pinch. Releasing/cancelling either pinch pointer ends that gesture, and an unrelated pointer cannot steal an active drag.

Menus, text fields and fixed controls consume their input; they do not zoom a canvas behind them. Opening a root menu also cancels captured gestures and releases their pointers. A direct probe reproduced the previous bug on index and Computer: F10 opened the menu, but subsequent movement still changed the camera. The shared menu host hook now ends that gesture before opening; the regression covers keyboard and context-menu interruptions on all three pages. Keyboard editing takes priority over canvas shortcuts. Home and zoom actions retain authored data and character size. Screen-to-source conversion continues through the same fisheye lookup, including captures outside a canvas, font changes, resizing and fullscreen.

## Menu targets and window shadows

Each top menu item has **4 CSS pixels of clickable and hoverable padding above and below its text**. This is one taller text row, not another row or separate HTML control. At the default 21px pitch, its target is 29px tall. Colored runs extend through the padding, so the visible target and hit target agree.

`TerminalScreen` accounts for those extra eight pixels when fitting and centering the complete grid. Its forward and inverse Y transforms use the taller first row and normal subsequent rows. Submenus attach at logical Y=1, below the expanded target. Fisheye, font/DPR changes, margins, stationary hover and cell editing use that same mapping. Generic `TerminalScreen` consumers keep zero padding unless they opt in. Buffer's row-height CSS variable falls back to its original `1lh`.

Computer's old shadow was drawn outside a window-local buffer and clipped away. Stable shadows now paint into the shared destination in window Z order, before the window itself. Animated shadows follow the same strips as opening/maximize/genie composition. The existing solid ink offset matches the terminal world; no new palette color or raster asset was added. Lower windows receive the upper shadow; raising/closing a window repaints it correctly. Shadows do not intercept clicks. The Dock and menus continue to paint above windows.

The subsequent [semi-transparent shadow revision](window-shadows.md) supersedes the solid-ink treatment above. Shadows now preserve underlying characters and multiply foreground/background colors.

## Verification

The focused menu/display/navigation suite passed **62 checks with 4 browser-specific skips** in installed Chrome, Playwright WebKit and Firefox. It includes real pointer/wheel/keyboard input and synthetic touch, all three routes, 10/16/24px characters, lens on/off, row-edge hits, independent world-coordinate references, persistence and stacking. The existing HD/4K rendered-marker test caught a first-row inline-height mismatch during development; the renderer now honors the same row height as picking, and that test passes in all three engines. The complete suite result is recorded after the final run below.

Live in-app verification also opened menus through the upper padding and the visible lower edge with fisheye enabled. The older preview tab stopped responding to automation after inactivity; a fresh preview in the same browser worked. The original tab was retained. This is browser-engine and synthetic-touch evidence, not physical touch or native Safari qualification.

`node tests/capture-navigation.mjs` reproduces the capture matrix (`.impeccable/review/navigation-2026-12-02/captures.json`, local artifact), including desktop, index, Playroom zoom, coarse narrow menus, fractional DPR and the four nondefault palettes. Earlier milestone guides and captures are preserved.

Final verification:

- `npm run verify`: **70 unit tests passed**, Vite production build passed, **316 browser checks passed / 14 intentional browser-specific skips** across installed Chrome, Playwright WebKit and Firefox. No failure in the completed final run.
- Built production on an isolated preview port: **27 checks passed** across all three engines, including migration, padded-edge hits, all three app cameras, touch/pointer interruption, UI blocking, shadows and HD/4K rendered-marker alignment.
- The short-viewport inspector swipe fixture needed four 200px swipes to reach its final control after the padded menu reduced its visible content by one row. The assertion still requires the actual Palette control to be visible, with no painting, panning or stray cursor pixels. The final Chrome touch test passes.
- All **10 original captures** were opened and inspected. They report no page errors. Capture fixtures freeze scene time and disable idle/motion for repeatability; those fixture choices do not replace the captured On defaults. The in-thread finish review (`.impeccable/review/navigation-2026-12-02/review.md`, local artifact) found no remaining material issue.
- One mechanical detector run: **zero primary findings**, six advisories for retained RGB/black display-mask components. No theme tokens or shipping raster assets were added. Historical DESIGN/token snapshots were preserved.

The temporary production preview is stopped after verification; development remains on port 5180. Native Safari, physical touch and input-to-photon latency were not measured in this pass.

Representative originals: overlapping windows (`.impeccable/review/navigation-2026-12-02/desktop.png`, local artifact), padded menu (`.impeccable/review/navigation-2026-12-02/padded-menu.png`, local artifact), Playroom zoom (`.impeccable/review/navigation-2026-12-02/playroom-zoom.png`, local artifact), coarse narrow menu (`.impeccable/review/navigation-2026-12-02/mobile.png`, local artifact), fractional DPR (`.impeccable/review/navigation-2026-12-02/fractional-dpr.png`, local artifact).
