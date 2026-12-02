# buffer.js

<!-- impeccable:product-schema 1 -->

## Platform

web

## Product Purpose

A JavaScript library for declarative character graphics using HTML elements, an interactive graphics playground, and an independent simulated computer with a shared virtual disk and JavaScript programs.

## Capabilities and Constraints

Preserve existing Buffer / Shape drawing calls and the software 3D example. Optimize DOM rendering. Add transparent layers, predefined sprites, retro terminal themes and layered desktop menus. Dynamic text effects are the opening workspace; cellular automata are another mode, with a sparse world, pan, zoom, rule variations and pattern stamping. Output uses HTML text exclusively, with no WebGL or canvas renderer. The previous horizontal layered menus, left tool palette and right inspector retain their arrangement while all visible windows, menus, controls, diagnostics and scene are drawn into the same stage character buffer. Hidden native input/accessibility helpers have no visible chrome. The user's later cursor revision makes the pointer an explicit exception: a detached HTML image cursor with vintage status icons moves continuously throughout the page. Its grid target remains highlighted, and world pan/zoom remains usable underneath fixed screen-space controls. The user confirmed larger default characters and fewer cells; actual character size is independently adjustable in View. New content includes software 3D examples, archive-oriented ASCII import/search and small cellular-machine demonstrations. Huge computers and clocks require a separately planned simulation backend; do not claim those sources run in the present sparse engine.

## Brand Commitments

The user requests early text-based terminals and OS interfaces: blue-white, purple-pink, and black-green themes. Blue's white foreground and panel are now deliberately greyer. Menus work like layered computer application menus. Built-in sprites and application icons have hand-redrawn compact variants. The detached cursor is a positioned 16px HTML image using the existing licensed vintage assets; its icon and hotspot are verified independently of the character grid.

## Evidence on Hand

Existing renderer/, math/, objects/, utils/, index.js and classic.html. The user's video changes are outside implementation scope. Andreas Gysin's play.core is a rendering and interaction reference, not copied source.

## Product Principles

- Authors choose where and what to draw.
- Shared display presentation adds repeating RGB bulb triads, scan lines, vignette and fisheye. The user's captured defaults are all enabled: 12% LED / 5 physical px, 8% scan / 8 px, 30% vignette and 8% lens. Visible output stays row-batched HTML. Fisheye uses a hidden SVG filter and a detached static lookup encoder; it does not render text through canvas or WebGL. Pointer picking and gestures sample the same displacement map, while the detached cursor stays unwarped and moves by transform. View > Display effects controls the entire display, including menus and applications. See `docs/display-effects.md`.
- Menu hover, selection, layout and hit testing share the live GridMenus model. Switching roots and selecting a submenu before the next paint cannot reuse another menu's row callbacks. Overflow, context and app popups use the same behavior; keyboard selection remains authoritative until pointer movement, and touch opens only tapped branches.
- Transparency and layer order are explicit.
- The live Playroom preference profile is shared across the three pages. The user's December 2 authorization replaces older saved system/appearance settings once, while retaining documents and subsequent choices. Effects, Draw and Graph share wheel pan, pointer-anchored modified-wheel/pinch zoom, Space/middle-drag pan, center-based +/- controls and Home centering. Menu opening cancels captured navigation. Windows and shared-grid panels cast neutral multiplying shadows around every edge, strongest near the frame and fading with aspect-corrected distance. Underlying glyphs remain; deformed window strips use the same halo. Color transforms are cached and only exposed halo cells are blended. See `docs/window-shadows.md`. Top-menu targets include 4px above and below the text in the same first row; rendering and picking share its taller geometry. See `docs/desktop-navigation.md`.
- Render visible cells and avoid unchanged DOM writes.
- Window captions are centered across the full frame. Narrow or long captions use the existing spare header row to avoid the controls. Close/minimize/maximize/restore invert only on hover; keyboard focus has a non-inverting bracket cue. Settings' minimize-style control has a separate identity from its window minimize control. See `docs/window-headers.md`.
- Keep experiments editable and interactive.
- Include a rotating 3D XYZ-axis demo with appearing/disappearing coordinate probes. Every dynamic effect has relevant highlighted data/text, using the existing theme's ink and panel colors. Callouts share the stage, follow their scene, and avoid windows and tools.
- Default to IBM Plex Mono Light (300), with persistent Thin (100) through Bold (700) choices in the shared-grid Display settings. Weight changes preserve character size, world data and camera alignment.
- Paint hover help into the shared grid. Use one top menu row and unboxed, contrasting bottom status text. Every scene content type has an undoable clear action; fullscreen is available at the bottom right and with Alt/Option + Enter.
- The separate `/computer.html` route uses the same character renderer and palettes. Its desktop, folders, Dock, app windows, menus, editor, browser-only Terminal, drawing, effects, launch motion and idle/saver flow are stage-rendered text. Files, Code and Terminal share an IndexedDB virtual filesystem. Programs execute in bounded QuickJS Workers with explicit character/window/file APIs. Host-shell execution is outside the confirmed scope. See `docs/computer.md` for the shipped interfaces and limits.
- The compact Dock has captions below its icons, hover enlargement and running indicators; windows can extend beneath it. A Launcher exposes the original apps, Photo Booth and all 24 creative experiments (38 entries total). A separate Playroom app and `/playroom.html` route expose the 24 experiments plus Glyph Pads, Gesture Tape and Prompt Sketch; Playroom and those three bonus pieces are independent of Launcher. Calculator, Graph, Calendar, Notebook, Music and Clock extend the original six apps. Terminal's prompt and caret share its transcript surface. The top-right clock opens a calendar/clock popover. Audio starts only after a user action; no media controls replace the character UI. Photo Booth has nine live ASCII effect previews, adjustments and virtual-disk text captures. A detached video and small 2D canvas sample camera input only; neither is displayed. Creative projects save as validated `.piece.json` files. Closing retains workspaces; camera/audio never restart on session restore.

- The menu clock includes weekday, month/day and local time. A shared-grid Spotlight-style Search finds apps, virtual file/folder names and actions, opening through the top-right button or Ctrl+Alt/Option+Shift+K. Query/result navigation owns keyboard input and restores interrupted editing on cancellation. Draw fills its content area with the canvas; tools float in a left dock, compact document commands overlay the top, and navigation help opens through the top contextual Help menu. See `docs/desktop-refinement.md`.

DOCK MAGNIFICATION (2026-12-02): Keep names below icons, fixed caption positions and stable horizontal click targets. Grow from half to full size over 220 ms, shrink over 160 ms and reverse from the current scale. Preserve all 42 large sources; derive compact/intermediate artwork through character-area sampling rather than separate size designs. Respect Animation Off and Reduced Motion, reconcile hover after layout changes, stop settled/hidden motion, and retain the shared HTML stage, themes, cursor and display defaults. See `docs/dock-motion.md`.

CONTEXTUAL HELP (2026-12-02): Add top-menu Help for the current interface/app, including all 42 apps, program windows and both playground modes/panels. Keep instructions as simple scrollable text in the shared stage; replace Draw's question-mark button. Hover tips require explicit button anchors: no canvas, editor, title or resize-handle instruction popups. Preserve button/menu/icon hints and existing scene annotations. See `docs/contextual-help.md`.

WINDOW SCROLLBARS (2026-12-02): Replace arrow-only overflow navigation with proportional shared-stage scrollbars across all three interfaces. Support wheel/Shift-wheel, line arrows, repeated holds, page-track clicks, thumb capture/drag, Option-click jumps and keyboard navigation. Keep finite content separate from infinite canvas cameras. Preserve manual editor views and insertion points, Terminal history anchors, nested input ownership, current typography/palettes/display effects and windows beneath the Dock. See `docs/scrollbars.md`.
