# buffer.js

Declarative character graphics with a shared cell model and switchable WebGL2 / HTML presentation. This experimental branch defaults to WebGL2. The original software 3D example is preserved at `/classic.html`.

**On the web:** [Computer](https://include-steve-kx.github.io/buffer.js/computer.html) · [Graphics playground](https://include-steve-kx.github.io/buffer.js/) · [Playroom](https://include-steve-kx.github.io/buffer.js/computer.html?app=playroom). Sign in as **admin** with no password by pressing Enter. GitHub Pages publishes this branch automatically; [deployment and verification](docs/github-pages.md).

```sh
npm ci
npm run dev -- --port 5184   # http://127.0.0.1:5184; keeps the HTML checkout on 5180
```

For feature work, select exact tests: `npm test -- tests/display.test.js --grep bloom`
or `npm run test:browser -- tests/bloom.browser.spec.js`. Browser checks default
to Chrome. Commands without a test file stop rather than launch a full suite.
[Focused testing policy and commands](docs/testing.md). Full regression is
explicitly available as `npm run verify:all`; it is not a routine feature check.

The playground opens in **Effects** mode, as requested. **Automata** is a separate workspace. Visible graphics and UI share one character grid. WebGL draws the existing characters and colors with a cached glyph atlas; HTML remains an inactive comparison/fallback backend. View → Renderer switches without resetting your work. Add `?renderer=html` or `?renderer=webgl2` to choose a backend on load. No runtime scene readback or HTML capture is used. Photo Booth still samples its camera input offscreen. Fonts are served locally; their licenses are in `public/licenses/`.

Open `/computer.html` for the simulated computer, including Playroom and its creative pieces. The former `/playroom.html` URL redirects here and opens the Playroom app. Sign in as **admin** with no password by pressing **Enter** or **→**. The **← ESC** button or Escape returns to the screensaver. **Settings → Account** changes the shared username/password. The login appears over the screensaver on startup and wake; password fields have **Show/Hide** and stay hidden in the login when no password is set. [Login guide](docs/login.md).

[Requirements and commit progress](docs/requirements-and-progress.md) · [Computer guide](docs/computer.md) · [Creative apps](docs/creative-apps.md) · [Virtual filesystem](docs/virtual-filesystem.md)

![Character desktop with overlapping windows](docs/images/refined-desktop.png)

## What is included

- Fresh timestamped app drafts, a real Desktop folder with file-backed icons, shared Save/Open dialogs, named saves anywhere on the virtual disk, multi-selection, Cut/Copy/Paste, Duplicate, Get info, file undo/redo, and recoverable Trash. Conflicts offer Keep both or reviewed file replacement; stale tabs cannot silently overwrite dirty documents. [Filesystem behavior, research and validation](docs/virtual-filesystem.md).

- 20 dynamic effects: eight CPU-rendered 3D scenes (XYZ axes, cube, torus, globe, wave mesh, city, orbital spheres and a projected 4D tesseract), plus interference, ripples, tunnel, digital rain, plasma, topography, starfield, text tapestry, ember waves, a scrolling 10 PRINT maze, a simulated Virus attack and independently timed Text shuffle regions. Rain and tapestry use your own text. Virus windows expand from their centers and cast the same multiplying shadows as desktop windows.
- Theme-colored highlights in every effect: axis names and changing coordinate probes, visible globe cities, vertices, surface parameters, building heights, orbital distances, field values and text fragments. Callouts use existing panel/ink colors, stay inside the shared grid, and avoid the toolbar and windows. [Effect annotations](docs/dynamic-effects.md).
- 47 compact predefined sprites (older detailed art is retained as `originalArt`): desktop objects, creatures, space, landscapes and small objects. Stamp, rotate and mirror them, with transparent spaces. Search names/categories, inspect dimensions, and import plain ASCII or CP437 artwork with source credits.
- 5 themes: blue/white, Purple (`#C8BEFF` / `#2D216B`), black/green, amber and paper.
- **View → Display effects:** RGB bulbs, scan lines, Bloom, vignette and fisheye on the playground and Computer, including Playroom. Bloom offers only **Original SVG** (default) and **SVG soft glow**, with shared Enable, Strength, physical Spread and Threshold controls. Defaults remain 100% Bloom / 8 physical px / 25% threshold, 12% LED / 5 px, 8% scan lines / 8 px, 30% vignette and 8% fisheye. Soft glow ignores threshold. The two appearance presets use shaders in WebGL mode and the original SVG graphs in HTML mode; picking follows the same lens and the detached cursor stays crisp. [Display controls](docs/display-effects.md) · [SVG comparison](docs/svg-bloom-comparison.md).
- 14 automaton presets: Life, HighLife, Seeds, Day & Night, Life without death, Replicator, Coral, Brian's Brain, Star Wars, Wireworld, Rules 30/90/110 and Langton's ant. Custom Moore-neighborhood B/S/C rules are supported.
- 19 starting patterns: spaceships, oscillators, still lifes, methuselahs, a Gosper glider gun, seeds and a Wireworld circuit. Import additional two-state Life RLE patterns.
- World coordinates, pan, pointer-anchored zoom, drawing, text placement, transparent layers, undo/redo, JSON projects and browser persistence.
- View → Character size: actual 10–24px characters, default 16px / 21px pitch, independent of world zoom.
- View → Font: **IBM Plex Mono**, **Iosevka Fixed**, **Turret Road**, **VT323**, **Source Code Pro**, **DejaVu Sans Mono**, **Liberation Mono**, **Hack**, **Victor Mono** (upright and cursive italic), **Fantasque Sans Mono**, **JetBrains Mono** and **Inconsolata**. All are self-hosted. The system default remains Plex Light (300); each family exposes genuine weights, with Regular (400) as the fallback when Light is unavailable. Selection applies to the whole stage, preserves content and zoom, and persists with the interface/project. Display settings and Computer Settings offer the same controls. [Typography and validation](docs/typography.md), [terminal-font sources and licenses](public/fonts/TERMINAL-SOURCES.md).
- Experiments → Machines and circuits: six runnable small demonstrations, including a 68-generation Wireworld clock and a signal fan-out; links and requirements for huge constructions.
- Nested application/context menus, a left tool palette, right inspector and draggable windows, all drawn into the same character buffer as the scene. Narrow screens expose remaining menus through `»`; the inspector can be hidden.
- A detached HTML image cursor moves continuously across the page, independently of grid cells, character size and world zoom. Kenney's CC0 pixel icons distinguish buttons, text, drawing, erasing, stamping, panning, dragging, sliders and disabled controls. The grid target remains highlighted. [Sources and hotspots](public/cursors/SOURCES.md).
- Delayed tooltips for menus, tools and less obvious controls, painted into the same stage. The single menu row has 4px of clickable padding above and below each item; status text floats over the scene.
- Undoable clear actions for drawing, sprites, machines/circuits, dynamic effects, click waves and all scene content. Sprite and pattern libraries are retained.
- Bottom-right fullscreen toggle and Alt/Option + Enter shortcut.

## WebGL branch

[Renderer architecture, APIs and recovery](docs/webgl-renderer.md) · [Measured comparison](docs/webgl-comparison.md). The existing `Buffer` constructor still uses HTML when supplied an HTML container; `TerminalScreen` selects the stage backend. Software 3D, automata, application logic, history and files are shared.

## Drawing API

Existing classic-script applications retain `Buffer`, `Pixel` and `Shape`. New code can use ES modules:

```js
import { Buffer, Shape, LayerStack, sprites } from './src/index.js';

const element = document.querySelector('#output');
element.style.font = '13px / 17px monospace';
const buffer = new Buffer(120, 40, element);

// Original calls:
buffer.set(2, 3, '@', 'cyan', 'black');
buffer.addShape(20, 10, new Shape('HELLO\nWORLD'));
buffer.draw();

// Named, persistent layers:
const scene = new LayerStack();
const background = scene.add('background', { zIndex: 0 });
const artwork = scene.add('artwork', { zIndex: 10 });
const overlay = scene.add('overlay', { zIndex: 20 });
background.writeText(4, 3, 'HELLO');
artwork.sprite(10, 8, sprites.find(s => s.id === 'robot'));
overlay.set(10, 8, { c: '@', color: 'yellow' });
scene.render(buffer, { originX: 0, originY: 0 });

overlay.clearCell(10, 8); // reveal the underlying sprite
scene.render(buffer);
```

Coordinates preserve buffer.js's original convention: `(0,0)` at the top-left, X rightward, Y downward. Text newlines advance Y. `Buffer.addShape()` retains its centered anchor; `Layer.sprite()` defaults to a top-left anchor, with `{ anchor: 'center' }` available. Negative coordinates are supported by layers and simulations. Buffer writes outside its finite view are clipped.

A missing layer entry is transparent. An explicit space is an opaque blank character. Partial cells, such as `{ backgroundColor: 'blue' }`, retain lower-layer characters and foreground colors. `null` / `clearCell()` removes the entry. Sprite spaces are transparent unless `{ transparent: false }` is supplied. Use single-width characters; wide Unicode glyph layout is not supported.

Layer interfaces: `set`, `get`, `clearCell`, `clear`, `writeText`, `sprite`, `snapshot`, `restore`, `visible`, `zIndex`. `LayerStack` has `add`, `get`, `remove`, `ordered`, `compose`, `render`. `space: 'screen'` makes an overlay independent of world panning.

Procedural layers can define `layer.sample = (x,y,screenX,screenY) => ({ c, color, backgroundColor })`. Explicit authored cells take precedence over sampled cells on that layer. Calculate frame constants once outside the sample function. The exported `effects` and `effectFrame()` functions show this approach.

`Buffer.clearAll()` now clears the cell model without destroying the DOM. Pixel setters track changed lines. `setFromShapePixel()` copies values instead of aliasing a source pixel. Ragged shapes are padded. HTML-like characters are written with `textContent`, not parsed as markup. Spaces retain their specified background colors. Shape clicks use one delegated listener on the buffer container.

The DOM structure has intentionally changed: `getChildNodeIndex()` identifies the line, and there is no element-per-cell contract. Use buffer coordinates or delegated hit testing rather than DOM child offsets. Call `buffer.dispose()`, `GridViewport.dispose()` or `TerminalScreen.dispose()` for resources you own. The playground aborts its event listeners and animation loop on disposal. The legacy canvas flags remain accepted fields but have no rendering implementation.

## Desktop controls

- **I:** interact with the field; clicks create waves on a separate layer.
- **B / E:** brush / erase. A drag is one history action. In Automata these edit simulation cells; in Effects they edit the active authored layer.
- **S:** stamp the selected sprite or automaton pattern. **R / F:** rotate / mirror.
- **T:** click to type on the drawing layer; Enter advances down, Escape finishes.
- **V, middle drag, or Space + drag:** pan. **Space alone:** pause/resume.
- **Wheel / trackpad scroll:** pan. **Ctrl/Cmd + wheel or pinch:** pointer-anchored zoom. **+ / -:** zoom around the view center. **Home:** center. **Arrows:** pan. Scrolling over a control window scrolls its content and does not zoom the world behind it; middle or Space drag can pan from any part of the stage.
- **Ctrl/Cmd Z / Shift Z:** undo/redo. Undoing an edit restores its captured simulation and pauses it.
- **Right click:** context menu. **F10:** application menu. Menus support arrows, Enter and Escape. **Tab / Shift Tab:** move through visible controls. Text fields use a hidden native editor for keyboard, clipboard and IME input; their visible content and selection are rendered in the grid.
- **File:** save locally, import/export JSON, or open the original 3D demo.
- **Edit → Clear…:** remove an individual content type, or **Clear all**. The right-click menu also offers these actions. Clearing machines includes offscreen cells and stops the cleared simulation; loading/stamping a machine or pattern activates it again. Clearing an effect keeps its selection; **Restart** or choosing an effect restores it. Undo restores cleared content and pauses it.
- **Alt/Option + Enter**, **View → Fullscreen**, or **[FS]** at the bottom right: toggle fullscreen. Escape can exit fullscreen. Layout and picking are recalculated when the browser changes size.
- **Hover:** after a short delay, help appears as stage cells. Click, keyboard input, dragging or scrolling dismisses it. Tooltips do not intercept scene or control hits.

World positions survive zoom, pan, viewport resizing and mode changes. Layers compose in this order: Background, Dynamic effect / Automaton, Sprites, Drawing, Click waves, Stamp preview. The layer inspector can change visibility and select the authored layer to draw on. Effects, authored cells and automata follow the world camera. Menus, windows, the inspector, toolbar, status and target-cell highlight are screen-space drawings in that same final buffer. The image cursor is drawn by the browser outside the buffer.

To change **Draw (B)** in Effects mode, use **Controls → Drawing → Brush character** (scroll the right inspector if necessary). The first character in that field becomes the brush. **S** stamps a multi-cell sprite selected from Sprites; **T** places typed text. In Automata mode, B paints live simulation cells and E erases them; the brush character does not change the simulation state.

Open **[/computer.html](http://127.0.0.1:5184/computer.html)** for the independent simulated computer: folders, a Dock, movable/resizable windows, Scale/Genie minimization, Files, Code, a browser-only Terminal, layered Draw, Effects and Settings, plus Calculator, Graph, Calendar, Notebook, Music, Clock and a searchable Launcher. Photo Booth converts a camera feed into ASCII with nine live effect previews and text captures. The Playroom app inside Computer launches 27 creative pieces; all 24 original proposals are also individual Launcher apps. The compact Dock shows captions and enlarges icons on hover; windows can extend underneath it. The 15-second idle delay and 10-second screensaver countdown are configurable. JavaScript programs run in bounded QuickJS Workers and draw into the same HTML character stage. Files are shared between apps and saved in IndexedDB. [Computer guide and program API](docs/computer.md). [Photo Booth, 24 creative apps and Playroom](docs/creative-apps.md). [Research sources](docs/computer-app-research.md).

Windows resize from all four edges and corners, with matching horizontal, vertical and diagonal cursors. Only the active, visible window receives hover highlights. [Window controls and validation](docs/window-interaction.md).

Window and panel shadows surround all edges, preserving characters with stronger darkening near the frame and a fading halo further away. [Implementation and performance](docs/window-shadows.md).

Overflowing windows use proportional character-rendered scrollbars: wheel/Shift+wheel, arrow and page-track clicks with hold repeat, thumb dragging, Option-click jumps and keyboard navigation. Editors, Terminal, Help, app catalogs and narrow controls share the component. Canvas pan/zoom stays separate. [Controls, research and verification](docs/scrollbars.md).

[Desktop search, dated menu bar and Draw overlays](docs/desktop-refinement.md). Search opens with Ctrl+Alt/Option+Shift+K; Draw keeps its tools on the left and document commands floating at the top.

## Simulation model and limits

The world is sparse and unbounded by a finite board: all stored cells evolve, including offscreen cells. Rendering samples only visible cells. This is not HashLife. CPU and memory cost grows with the live pattern and its neighbors.

The interactive budget is 60,000 stored cells and 300,000 neighbor candidates. An oversized generation throws before replacing the previous generation; the desktop pauses and reports the problem. B0 is rejected because it would create infinitely many live cells in an empty unbounded world. Elementary modes retain their history and are subject to the same stored-cell budget. RLE import supports `b/o/$/!`, multistate `A`–`X` and the supported extended states. It retains name/rule metadata; a different declared rule is applied before stamping. Unsupported rule names and out-of-rule states reject before mutation.

`Automaton` exposes `setRule`, `get`, `set`, `clear`, `stamp`, `step`, `snapshot`, `restore`. Mutating rules does not imply a particular seed. Preset patterns can behave differently under other rules. The UI's new-rule action resets the world and provides a starting scene. Wireworld cell states are 1=copper, 2=head, 3=tail. Generations states are 0=resting, 1=active, 2+=refractory/decay.

The view uses measured CSS text metrics, with symmetric outer gaps. Browser DPR affects font painting, not the cell count. This differs intentionally from the separate physical-pixel WebGL shader lab. The final screen grid uses a font and pitch chosen in View → Character size. It defaults to 16px / 21px. The detached cursor uses a 16 × 16 image independently of cell geometry. World zoom projects content into this grid; it does not enlarge the menus or controls. Character size changes the actual stage font, cell count and UI geometry, retaining camera center/zoom and authored data. Picking and clipping are recalculated together. A continuous camera preserves the exact position under the pointer, and editing rounds only when choosing a world cell. At zoom-out, active automaton cells are aggregated into visible screen cells; at zoom-in, world cells occupy several screen cells. See [shared-stage architecture](docs/shared-stage.md).

Font family, size and weight share one asynchronous loading/measurement controller. `await window.bufferDesktop.setFont("turret-road")` or `await window.bufferDesktop.setFontWeight(200)` waits for the new grid geometry. Real family-specific weights and matched symbol supplements keep the stage aligned, with synthetic styles disabled. Reset typography restores IBM Plex Mono at 16px / Light (300). Older projects retain their content and default to Plex. [Full API, behavior and benchmarks](docs/typography.md).

Project settings and authored cells are saved after edits. Live automaton evolution is captured when you save/export, pause or make another edit; it does not serialize every generation. Version 4 projects retain the same world coordinates and migrate saved v1/v2/v3 projects. JSON import validates before mutation. Browser storage limits still apply, so export larger worlds.

## Performance and validation

See [validation](docs/validation.md) and [raw benchmark](docs/benchmark.json). A 12,000-cell uniform-style fixture reduced spans from **12,000 to 120** and median CPU authoring/update/forced-layout time from **22.0 ms to 1.3 ms** in the measured run. Idle redraws write no lines. Per-cell style changes can still produce many spans; small palettes and long horizontal style runs remain useful.

Rendering optimizations were inspired by [Andreas Gysin's play.core](https://github.com/ertdfgcvb/play.core): persistent lines, adjacent style grouping, changed-line output and measured font metrics. Effects are independently implemented. Automaton rule notation and named-rule checks reference [Golly QuickLife](https://golly.sourceforge.io/Help/Algorithms/QuickLife.html) and [Generations](https://golly.sourceforge.io/Help/Algorithms/Generations.html).

Research and integration decisions: [ASCII assets and cellular machines](docs/ascii-assets-and-ca-research.md). The current app runs small machines with the sparse CPU engine. HashLife, Macrocell and a worker backend for enormous computers/clocks remain proposed work.
