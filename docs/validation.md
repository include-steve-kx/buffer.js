# Validation

Checked locally on 2026-11-29.

The latest `npm run verify` passes: 38 unit scenarios, production build, and 211 browser checks across installed Google Chrome, Playwright WebKit and Firefox. Eight additional cases are skipped in the non-Chrome projects: real touch/multi-touch and native-fullscreen cases use Chrome-only automation. These cases pass in Chrome. Playwright WebKit is an engine check, not a claim of native Safari testing.

## Compact desktop and everyday apps

The current revision adds ten cross-browser scenarios (30 passes) for the compact/caption-free Dock, hover geometry, windows beneath it, visible cursor assets/hotspots, inline Terminal typing/wrapping/history, Launcher/scientific calculation, sampled graphs and view persistence, calendar/dated notes, dirty Notebook recovery, countdown/stopwatch behavior, actual audio playback/search/local resume, and coarse narrow layouts. Five new unit scenarios verify arithmetic fixtures/rejections, leap-year/month arithmetic, all 47 compact sprite dimensions plus Dock bounds, and audio URL validation. The previous computer/playground checks still pass.

All 47 built-in drawings have nonempty authored compact variants no larger than the ceiling of half the original width and height. `originalArt` retains the detailed versions. Existing drawings/imports are not resampled. The default Dock is 44 × 4 cells, including seven pinned apps, compared with the previous six-app 68 × 8 layout. It has no app captions; hover uses a separately authored larger icon, matching hit region and stable target center. New tests confirm the Dock receives clicks above overlapping windows. Character size remains independent.

The pointer is now one positioned HTML image rather than relying on the browser host to display CSS image cursors. Both webpages change its actual `src` for tool/control states. Tests compare the image hotspot with independently observed pointer events; Chrome preserves the requested fractional Y while WebKit/Firefox automation rounds that event coordinate. All engines retain the event's actual coordinate without cell snapping. Disposal removes the image and listeners and restores root cursor properties. Fullscreen and touch regressions still pass. Existing PNG provenance scan: 11 images, zero missing.

The 25 `computer-` images cover every new app, Dock hover, clock popover, inline Terminal, desktop/tablet/mobile/coarse layouts, the actual 574 × 807 preview, all 47 compact sprites, and the retained menus/motion/idle states. Four `cursor-` captures show both the playground and all shipped pointer assets. All 29 final files were opened and validated; computer metadata reports no page errors. Initial inspection corrected unclear empty fields, an abbreviated Delete label, missing timer units and a stale menu-capture index. The final source detector ran once and returned `[]`.

Production Chrome and WebKit checks passed Worker/WASM execution, persistence, Calculator, Graph, Launcher, the clock popover, and the older playground/classic routes without page errors. They additionally reached **Playing** on the real NTS 1 MP3 stream (muted during verification) and received 12 real Radio Browser results in each engine. All three presets separately returned HTTP 200 / `audio/mpeg` with bounded 1 KB reads. Deterministic browser tests use a real WAV fixture and mocked directory responses; they verify local-file pause/resume preserves its source. [Production results](computer-production-smoke.json). Reproduce with the production preview on port 5181 and `CHECK_LIVE_AUDIO=1 node tests/smoke-computer.mjs`; omit the environment flag for an offline utility/runtime smoke check.

Current Apple M1 Max / installed headless Chrome production measurements use six warmups and thirty samples per fixture. They include CPU composition, DOM changes and forced layout; paint/presentation and asynchronous program execution are excluded. The narrow viewport uses the same Mac. The new work area includes space beneath the Dock, so these are layout-specific measurements rather than a controlled speed comparison with the initial computer.

| Fixture | 1440 × 960 / 16px median / p95 ms | 390 × 844 / 24px median / p95 ms |
| --- | ---: | ---: |
| Unchanged desktop composition | 1.6 / 1.9 | 0.4 / 0.7 |
| Animated XYZ scene | 3.9 / 4.6 | 0.6 / 1.0 |
| Six-window Genie composition | 3.9 / 5.3 | 1.3 / 1.7 |
| Open and close a Code window | 1.6 / 2.3 | 0.4 / 1.2 |

The static desktop has 150 × 45 cells / 215 spans; the coarse narrow fixture has 27 × 27 / 82 spans. Repeated unchanged composition writes zero DOM lines. [Current raw method and measurements](computer-benchmark.json). No frame-rate guarantee is inferred.

The independent finish reviewer opened all 29 final images and returned **ship**, with no material fixes. The review confirmed the compact art, caption-free magnifying Dock, inline Terminal, cursor exception, greyer blue palette, all 13 applications and clear separation of implemented features from proposals. The actual in-app preview was also reloaded at 574 × 807; clicking its top-right clock displayed the live calendar/time popover and the detached pointer image was visible. The two requested blue tokens were merged into DESIGN.md and its sidecar; unrelated historical snapshot details remain preserved.

## Earlier playground checks

Five extension scenarios verify all eight software 3D frames, exact programmable text under fractional sampling, CP437/whitespace/size handling in artwork imports, multistate rule metadata, and actual clock/fan-out/collision evolution. The other unit scenarios cover classic drawing calls, ragged shapes, partial-style layers, transparent sprites, negative coordinates, history, independent dense automaton references, oscillator periods, glider movement, Generations decay, Wireworld, Rule 90, ant movement, RLE, atomic restoration and budgets. Two camera checks verify continuous transforms, fractional panning and repeated pointer-anchored zoom without quantization.

The browser scenarios verify:

- Menus, the toolbar, inspector, windows, status, diagnostics and cursor target highlight are ordinary cells in the same stage buffer as the scene. Displayed line text matches buffer text exactly. No visible native form controls, canvas or SVG are used. The cursor is a native image outside that buffer, as requested in the later revision.
- The previous horizontal menu / left tool / right inspector arrangement, cascading menus, keyboard navigation, shared-grid fields, independent window scrolling, draggable titles, clipped controls, blocked click-through, and visible keyboard focus on both speed sliders.
- Target-cell highlight, symmetric outer margins, correct picking in an offset stage, normal-wheel panning, tiny modified-wheel zoom with an exact anchor, middle drag from controls, Space drag without accidental pause, cancelled-pointer recovery, real pinch and touch scrolling without a cursor.
- Independent 10–24px character sizing with retained camera/data, narrow-screen reflow, version-4 persistence, artwork search/credits, multistate rule-aware import, and the 68-generation Wireworld clock.
- Stroke undo/redo, screen-space overlays, layer visibility, offscreen simulation, pattern stamping, JSON round trips and persistence, atomic invalid import, sparse large RLE patterns, literal HTML characters, idle DOM writes, small screens and the original software 3D example.
- Delayed stage-rendered hover help, click-through prevention, dismissal, stationary-hover recovery after resizing and narrow-grid clamping; a single-row top menu; bottom status backgrounds preserved with at least 4.5:1 text contrast in every theme; per-content and all-content clears with undo/redo, offscreen cells and reload persistence; native Chrome fullscreen entry/exit (including from a text field), recalculated picking and in-stage fullscreen failure messages.

Visual captures were inspected at 1440 x 960, 1024 x 768 and 390 x 844, including nested menus, automata, sprites, layer controls, hidden inspector and WebKit output. Earlier shared-stage captures use the `shared-` prefix in `.impeccable/review/`. An initial capture found that right-click before the first left click did not focus the stage for Escape; the focus fix is covered by a regression test.

Current extension captures use the `expanded-` prefix at 1440 × 960 and 390 × 844, including torus, tesseract, character-size settings, machine gallery/clock, artwork library and 24px coarse mobile output. The extension finish reviewer returned **ship**, with no material fixes.

The UI refinement captures use the `ui-` prefix at 1440 × 960, 1024 × 768 and 390 × 844: one-row menu, tool/menu hover help, the complete clear menu, fullscreen exit state, paper-theme running status, tablet, mobile and 24px coarse-grid help. Capture automation explicitly waits for native fullscreen state and visible narrow-screen tooltips. Run `node tests/capture-ui.mjs` with the dev server running to reproduce them.

The UI review scored its RLE-tooltip copy correction resolved and returned **ship** for the scored fixes, with all ten final captures valid (including `ui-rle-tooltip.png`). The final full suite passes after a WebKit resize race was fixed by re-arming stationary hover on layout changes. Production-bundle smoke checks verify Chrome tooltips/fullscreen/clear-all/undo and WebKit stationary-hover recovery with the corrected RLE explanation; no page errors were reported.

Font-weight checks cover the Light (300) default, settings selection, persistence, older-project migration, invalid-import atomicity, reset, and all seven actual loaded faces at desktop and coarse mobile sizes. Weight changes retain cell counts, camera, authored cells, symmetric margins and pointer alignment. Explicit font readiness prevents measuring WebKit's temporary fallback face. The `font-` captures compare Light and Bold, show the settings picker at 1440 × 960 and all seven choices at 390 × 844 / 24px. The font-feature finish review returned **ship** with no material fixes. Production Chrome and WebKit checks loaded all seven weights and retained the 150 × 45 default grid without page errors.

Four callout unit scenarios verify all 17 effects in all five palettes, opaque text padding, seeded probe repeatability/expiry, globe hemisphere culling, compact-grid bounds and toolbar avoidance. Browser checks verify XYZ selection and visible axis letters, pause/clear/undo, all-preset/all-theme scene highlights and authored-layer priority. The `effect-` captures cover axes, globe, torus, city, rain, topography, tapestry and interference at 1440 × 960, plus complete probe triplets at 390 × 844 / 24px. The effect-feature finish review returned **ship** with no material fixes. An initial visual check found labels covered by the inspector/toolbar; source-space UI exclusion rectangles corrected both cases. Intermittent WebKit input cases passed repeated checks and the final complete browser run. Production Chrome and WebKit smoke checks confirmed highlights in all 17 presets, live probe changes, clear behavior and no page errors or native rendering surfaces.

Cursor revision checks verify native image inheritance through the document and stage descendants, all eleven 16px assets loading, tool/control/drag states, continuous fractional pointer coordinates within one cell, movement into outer margins, captured dragging and the preserved target highlight. No black cursor glyphs are left in the grid. The `cursor-desktop.png` and `cursor-mobile.png` captures show the stage at 1440 × 960 and 390 × 844 / 24px; `cursor-icons.png` shows every shipped icon at native and enlarged size against both theme grounds. Standard browser screenshots omit native cursor images, so these screenshots are not evidence of OS-pointer placement. The browser owns pointer positioning, while CSS state and input transforms are tested. `node tests/capture-cursors.mjs` reproduces this batch. Each PNG retains its source in embedded metadata; the provenance scan reports 11 rasters with none missing.

The cursor finish review found one outdated README sentence about the former 3 × 2 pointer. The correction was scored resolved with disposition **ship** for that documentation fix; no other material cursor findings were raised. A production-bundle Chrome smoke check changed Brush character to `@`, painted it with B, checked the pencil cursor, changed to 24px characters, verified arrow/margin behavior and disposed the app. Disposal restored the root cursor to its original default. No page errors were reported.

The design detector returned no findings for the changed UI source. The existing DESIGN.md and token sidecar preserve the previous visual-system snapshot; [shared-stage architecture](shared-stage.md) records the current rendering and interaction implementation, including the native-cursor exception.

## Initial simulated computer

The separate `/computer.html` entry adds Files, Code, Terminal, Draw, Effects and Settings while retaining `/` and `/classic.html`. The computer's 21 browser scenarios run in all three engines (61 passes and two Chrome-only touch skips); the existing playground contributes 120 passes and six skips. Nine additional unit scenarios cover atomic virtual files, shell operations, exact idle deadlines, window transitions, cell composition, drawing snapshots and batched program writes.

Computer browser coverage includes one shared HTML character stage; save/run/Terminal file sharing and persistence; Files import/export and dialogs; move/resize/maximize/minimize/restore; animation reversal; the 15+10 idle cycle and consumed wake input; layered drawing, stamps, undo/redo and pan/zoom; guest clicks/timers/themes/Stop; runaway code and absent host APIs; font/mobile reflow; dirty-document recovery; keyboard/cursor/lifecycle; coarse-grid Settings and real touch scrolling; launching-app Dock ownership; file moves; root-only disk restoration; preview replacement on rerun; queued clicks and live virtual-file updates. Modal regression checks ensure Save/Run/New/F10/drawing shortcuts cannot affect background windows, Tab stays within the dialog, and Escape releases the hidden editor and restores visible focus.

The 12 `computer-` captures in `.impeccable/review/` show desktop, Code with an actual running program, Terminal, Draw, Settings, cascading menus, a slowed Genie inspection frame, idle warning and screensaver at 1440 × 960; tablet at 1024 × 768; and 390 × 844 at both 16px and 24px. All captures were opened and validated; their metadata reports no page errors. Browser screenshots omit the native cursor. `node tests/capture-computer.mjs` reproduces this batch.

The independent finish review requested two fixes: modal keyboard/focus isolation and selecting the launching Dock app while a guest window is focused. Both were implemented, regression-tested in all three engines and recaptured. The reviewer scored both **resolved** with disposition **ship** for these two fixes. The detector ran once on the changed UI targets and returned `[]`. This extension preserves the incumbent palettes, font, grid-window grammar, DESIGN.md and token sidecar; [the computer guide](computer.md) and PRODUCT.md record the current implementation.

Production-bundle smoke checks passed in Chrome and WebKit without page errors. They edited and ran saved JavaScript through the bundled QuickJS Worker/WASM, exercised program clicks and Dock restore, saved a drawing, reloaded persistent files and drawings, ran the clock/particles/files examples from Terminal, and loaded the playground and classic 3D page. No canvas, SVG, iframe or visible native form controls were present in the computer. To reproduce, run `npm run build`, serve `npx vite preview --host 127.0.0.1 --port 5181 --strictPort`, then `node tests/smoke-computer.mjs`.

Measured on the Apple M1 Max using the production bundle in installed headless Chrome. Each fixture has six warmups and thirty measured samples, including CPU composition, DOM update and forced layout. Paint/presentation, asynchronous guest execution and refresh-rate guarantees are excluded. Both viewport sizes use the same Mac; the narrow viewport is not a mobile-hardware benchmark.

| Fixture | 1440 × 960 / 16px median / p95 ms | 390 × 844 / 24px median / p95 ms |
| --- | ---: | ---: |
| Unchanged desktop composition | 1.6 / 2.0 | 0.3 / 0.6 |
| Animated XYZ scene | 2.8 / 3.3 | 0.4 / 0.7 |
| Six-window Genie composition | 3.4 / 4.7 | 0.9 / 1.4 |
| Open and close a Code window | 1.4 / 2.2 | 0.4 / 0.8 |

The initial desktop grid was 150 × 45 cells / 225 spans; the coarse narrow grid was 27 × 27 / 105 spans in that static fixture. Repeated unchanged composition wrote zero DOM lines. The open/close fixture reuses the same visible layout, so its DOM can also remain unchanged; it measures allocation/disposal rather than a full launch animation. Genie samples six overlapping windows along a controlled transition. [Initial raw measurements and method](computer-benchmark-initial.json). Run `node tests/benchmark-computer.mjs` against the production preview for the current layout.

## Renderer comparison

The fixture uses 200 x 60 non-space characters with one foreground/background pair. The original Buffer class is loaded from commit `cc06b71`. Six warmup frames precede thirty measured frames. Each sample includes cell authoring, DOM update and forced layout. Presentation timing is excluded.

| Implementation | Cells | Spans | Median / p95 CPU ms | Idle line writes |
| --- | ---: | ---: | ---: | ---: |
| Original | 12,000 | 12,000 | 22.0 / 30.5 | all 60 |
| Optimized | 12,000 | 120 | 1.3 / 1.6 | 0 |

This is a fixture comparison, not a universal frame-rate claim. Alternating per-cell styles reduce grouping benefits. [Raw environment and measurements](benchmark.json).

In a production-preview 1440 × 960 run, the new default 16px / 21px stage contained 6,750 cells (150 × 45) in 256 spans, including the inspector and toolbar. The previous 13px / 17px snapshot contained 10,304 cells (184 × 56). This is one diagnostic snapshot, not a benchmark distribution. Time-driven effects target 30 fps; pointer and control changes render on the next animation frame. Simulation steps use their own rate and evolve offscreen cells.

The earlier shared-stage review's material finding was invisible keyboard focus on speed sliders. Both sliders now paint their focus state into the grid; real Tab/arrow-key regression checks pass in all three engines. The reviewer scored that finding resolved in a scoped verdict pass and confirmed the recaptures remain valid. A production-preview smoke test loaded the bundled shared stage, opened Layers, confirmed slider focus, and loaded the classic 3D page without page errors.

The current production smoke test loaded the bundled app, rendered a 3D cube, changed actual character size, loaded and stepped the Wireworld clock through 68 generations, and loaded the classic 3D page without errors. A WebKit ResizeObserver feedback error exposed by rapid font changes was corrected by observing the stage border box; the repeated-size browser regression passes in all three engines.
