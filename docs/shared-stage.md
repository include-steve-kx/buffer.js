# Shared character stage

`#stage` is the application surface. Row spans inside its `.terminal-presentation > .terminal-ink` group contain the scene, menu bar, cascading menus, left tool palette, right inspector, windows, status, notices and cell highlight. There are no separate visible DOM UI panels above that output. The previous desktop arrangement and theme colors are retained. As requested in the later cursor revision, the pointer is a positioned HTML image cursor outside the character framebuffer. Three empty CSS mask spans and an optional hidden SVG filter provide the shared [display effects](display-effects.md); no visible text moves to another renderer.

`TerminalScreen` measures the bundled IBM Plex Mono font at the selected character size (default 16px / 21px), fits complete cells, and divides leftover space equally between opposite edges. Pointer conversion subtracts the stage's client position, applies the active lens lookup, then removes these margins. The reverse conversion solves the same quantized lookup. Embedding, resizing and display effects therefore share one picking transform; unbounded source coordinates support captured gestures.

The apps opt into a padded first row: 4px above and below the menu text, included in each item's hit/hover target. Grid fitting subtracts those eight extra pixels before counting rows; forward/inverse picking uses a 29px first row at the default 21px pitch, followed by normal rows. Run backgrounds fill the target. There is no second menu row or separate text renderer. Generic `TerminalScreen` keeps zero menu padding by default. See [shared defaults and navigation](desktop-navigation.md).

The default weight is Light (300), adjustable from Thin (100) to Bold (700) in View → Display settings or View → Font weight. All seven real faces are bundled locally and loaded on demand; synthesis is disabled. Weight changes keep size, camera and authored cells intact. The app waits for the selected face to load, then remeasures and recalculates picking; a request counter prevents an older font request from finalizing a newer choice. `setFontWeight()` returns that readiness promise. `TerminalScreen` exposes synchronous `setFontWeight()` and the supported `fontWeights` metadata is exported from `src/index.js`.

## Frame composition

1. The continuous `WorldCamera` maps each screen-cell center to world coordinates.
2. Procedural effects, sparse automaton cells, authored sprite/drawing layers, waves and stamp preview compose the scene.
3. `TextUI` paints the desktop and records clipped hit regions. Windows paint in Z order. Menus paint after windows. The top menu occupies one row; bottom status and controls preserve the scene background without a bar or separator. Foreground contrast is checked against each status cell's background.
4. `GridTooltips` waits 550ms over a described hit region, then wraps and clamps its help into a text-grid window. It adds no hit regions or DOM elements. Click, keyboard input, dragging, scrolling and editing dismiss hover help; layout changes re-arm a stationary hover at the recalculated pointer. Hidden semantic controls carry the same explanations.
5. The pointer's screen cell receives the theme accent. `DesktopCursor` selects a 16px vintage image and hotspot from the active control/tool/gesture; its image follows pointer events in continuous viewport pixels without grid snapping. It lives outside stage, with pointer events disabled, and is temporarily mounted inside the fullscreen element when necessary. Touch input draws no target-cell highlight or simulated mouse cursor. `paintCursor()` remains an unused compatibility utility, not part of the playground pipeline.
6. `Buffer.draw()` groups matching adjacent styles, updates changed lines only, and leaves unchanged DOM lines alone. Inline runs fill the complete cell height so highlighted backgrounds have no vertical gaps.

World zoom changes projection rather than the final text pitch. View → Character size changes the actual font from 10–24px with proportional line pitch, resizes the buffer, and recomputes layout/picking while preserving camera center and zoom. The resize observer watches the border box so padding adjustments do not cause a feedback loop. This keeps the desktop controls anchored to the same character grid. Active automaton cells aggregate when zoomed out so small patterns do not disappear simply because no screen sample fell inside them. Authored coordinates survive resizing, pan and zoom.

The classic `Buffer`, `Shape`, `Pixel`, and `LayerStack` drawing APIs remain available. `TerminalScreen` and `WorldCamera` are exported from `src/index.js`; `TextUI` and `GridMenus` are playground implementation modules. New procedural or authored layers can still choose world or screen space explicitly.

Effect annotations are part of the Dynamic effect layer. `EffectLabels` places sparse opaque text runs using `theme.ink` on `theme.panel`, with optional scene markers; the sampler carries `frame.labels` metadata. CPU 3D callouts share the geometry's projection, and globe markers are culled on the far hemisphere. Seeded probe lifetimes depend on the same time input as the scene. The app converts its current window and toolbar rectangles into source coordinates and passes them as `labelExclusions`. Window drawing and annotation exclusions share `windowGeometry()`, so resizing or dragging cannot leave labels using stale panel bounds. Placement does not alter geometry or hit testing; authored layers still render above the effect. See [dynamic effects](dynamic-effects.md).

## Input routing

Hit testing searches painted regions from top to bottom. Window surfaces block interaction even between their controls. Menus and controls cannot draw into the scene underneath them. Draggable title bars and sliders own their pointer gesture until release or cancellation.

- Scroll the world to pan; Ctrl/Command wheel or pinch zooms at the pointer.
- Scroll over a window to scroll its content. Its title and mode tabs stay anchored.
- Touch swipes scroll the inspector; taps activate its controls. Pinch zooms and pans the world.
- Space drag or middle drag can pan even when started over a control. Space without dragging toggles pause.
- `F10`, arrows, Enter and Escape operate the menu stack. Tab and Shift Tab navigate visible, unobscured controls.
- Alt/Option + Enter and the bottom-right fullscreen control use the stage as the fullscreen element. Fullscreen changes remeasure the buffer and pointer transform. Browser rejections become in-stage notices.

A clipped textarea inside the stage supplies native text entry, selection, clipboard and IME support. The visible field and selection are painted into the buffer. A clipped semantic control tree and live status region supply accessibility descriptions; framebuffer lines are hidden from assistive technology to avoid reading the entire moving scene as a document. These helpers never display native control chrome.

Settings and world data use project version 4. Older v1/v2/v3 projects are accepted. Visible UI models are separate from authored world layers, so dragging a window, moving the cursor, or opening a menu does not create authored cells or history actions.

Edit and context menus clear drawing, sprites, machines/circuits, dynamic effects, click waves or all scene content. `window.bufferDesktop.clearContent(kind)` accepts `drawing`, `sprites`, `machines`, `effect`, `waves` and `all`. Clear-all also empties authored API layers and exits stamp-preview mode; UI and reusable asset catalogs remain. History captures authored cells, simulation state, waves and experiment activation/visibility together. Cleared effects and simulations remain disabled across project reloads until explicitly restarted or populated. No per-frame storage writes are added.

The existing `DESIGN.md` and `.impeccable/design.json` retain the previous visual-system snapshot. This document records the confirmed shared-buffer implementation; the palette and desktop arrangement remain its visual reference.
