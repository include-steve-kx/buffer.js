# Dynamic effect callouts

**Text shuffle** fills the grid with letters, numbers and symbols. Differently sized regions independently shuffle and settle, with no global reset. Choose it in the playground or the Computer Effects app; **Screensaver** previews it fullscreen. [Timing, behavior and verification](text-shuffle.md).

Choose **3D XYZ axes** from Effects or Experiments → Dynamic effects. Every preset includes highlighted text drawn into the same HTML character grid as its geometry. Text uses the theme's existing `ink` on `panel`, including opaque padding; no palette colors are added.

| Effect | Highlighted content |
| --- | --- |
| 3D XYZ axes | X/Y/Z, the origin, and up to three seeded coordinate probes that appear and expire while the view rotates |
| 3D shaded cube | Vertex IDs/local coordinates and Y rotation in degrees |
| 3D torus | Normalized surface parameters and major/minor radii |
| 3D globe | City names attached to approximate latitude/longitude locations; the far hemisphere is hidden |
| 3D wave mesh | Sampled surface heights |
| 3D city | Building IDs and model heights |
| 3D orbit system | Core/body IDs and distance from the core |
| 4D tesseract | Vertex IDs and their rotated fourth coordinate |
| Interference | Sampled field values |
| Ripple pool | Source coordinates and a moving crest radius |
| Text tunnel | Depth parameter and angular position |
| Digital rain | Sequence count and generated channel/hex fragments |
| Plasma | Sampled field values |
| Topography | Sampled contour heights |
| Starfield | Seeded drifting star IDs and grid coordinates |
| Type tapestry | Highlighted fragments of the chosen text |
| Ember waves | Sampled intensity values |
| 10 PRINT maze | Program name and the advancing writer's X/Y coordinates |
| Virus attack | Continuously increasing error count; individual windows contain error codes, process IDs and changing gibberish |

Lengths/heights/distances are illustrative model units, not real-world measurements. Globe city coordinates are approximate. Probe triplets use the demo's 3D axes; canvas editing keeps the existing top-left grid coordinates.

Callouts are generated once per frame as a sparse cell map. Placement avoids other labels, clips long content on very small grids, and tries positions beside or above/below UI obstacles. The app supplies current toolbar/window bounds, including their shadows, transformed into the source grid. If no position fits, a callout is omitted. Geometry and picking do not move. Menus and temporary hover help retain their normal overlay priority.

The effect's time controls both geometry and callouts, including seeded probe membership; there is no separate random timer. Pause freezes that clock. Clear dynamic effect and Clear all remove callouts along with the scene. Drawing and sprite layers retain their priority, and can supply their own foreground/background styles.

The existing `effectFrame()` interface still returns a sampler `(x, y) => { c, color, backgroundColor? }`. Its `labels` array describes the generated text, source position, anchor, kind and associated data. An optional `labelExclusions` array accepts source-grid `{ x, y, width, height }` rectangles for other hosts. No annotation data is written into authored layers, JSON projects or undo history.

## Maze and popup storm

Both presets are available in the playground's effect picker and in the Effects app on Computer and Playroom. In the app, **Screensaver** previews the selected effect fullscreen; move or press a key to return. Automatic idle rotation includes both. Play/Pause freezes all effect motion, including popup expansion, gibberish and counters. Canvas pan/zoom stays independent of character size and uses the existing camera controls.

**10 PRINT maze** is an ASCII interpretation of the random diagonal maze associated with the one-line Commodore 64 program documented by [10 PRINT](https://10print.org/). It writes `/` and `\` tiles across five grid lines per second, then scrolls existing lines upward. Hashing world coordinates keeps the written maze stable across scrolls and deterministic at a given time. It is an independent adaptation; no book text or source implementation is included.

**Virus attack** creates three simulated error windows per second at seeded positions. Each expands outward from its exact center over 240 ms, growing in both dimensions without fading or a downward reveal. Characters stay opaque. The frame includes fake close/retry buttons as scene content; they are not app controls. Windows reuse `castWindowShadow`, so their aspect-corrected, distance-fading halos surround every edge and multiply foreground/background colors without replacing underlying characters. Later windows shade earlier ones before painting their own bodies.

Only the latest 64 popup windows are composed; the event count continues increasing. A long time jump computes those visible windows directly without replaying history. Each effect frame owns its grid and shadow edits, uses only existing theme colors plus neutral shadow attenuation, and has no timers, native popups, WindowManager entries or program/file operations. The return value also exposes `windows` and `totalWindows` for diagnostics. Old frame samplers remain unchanged when later frames are built.

![Simulated error windows with shared multiplying shadows](images/virus-popup-storm.png)

## Verification

Implementation revision `952074b` passes 99 unit tests and the three-entry production build. Twelve new production browser checks cover both effect pickers, saved projects, pause, fullscreen previews on Computer and Playroom, random rotation, canceled previews, narrow grids and a million-second time jump. Another 27 existing production checks cover theme highlights/layer priority, idle/wake, contextual Help and shared canvas navigation. All 39 passed across installed Chrome, Playwright WebKit and Firefox. One initial WebKit click missed after route/layout changes; the test now waits for font, animation-frame and lens-layout completion before deriving input coordinates. These engine checks do not qualify native Safari or physical input.

Unit fixtures verify fixed popup centers throughout expansion, shared shadow output cell-for-cell, preserved underlying glyphs, neutral darkening, bounded visible counts, deterministic gibberish and immutable frame snapshots. Maze fixtures verify writer order and stable scrolling lines. All effects retain opaque theme-role highlights and authored layer priority.

After `npm run build`, reproduce the focused checks using `npx playwright test tests/terminal-effects.browser.spec.js --config=playwright.production.config.js`. That configuration starts its own preview on port 5183, so stop a manually started preview on the same port first. Generate the eight visual fixtures against a running preview using `EFFECTS_URL=http://127.0.0.1:5183 node tests/capture-terminal-effects.mjs`; they cover the maze, blue/Purple popup storms, four opening phases and a narrow 24px grid. The original capture matrix stays under ignored `.impeccable/review/terminal-effects/`. No new end-to-end FPS claim is made.
