# Simulated computer

Mode: Operate, with existing character effects as application content and screensavers.

SHADOW REFINEMENT (2026-12-02): The user requests semi-transparent multiplying window shadows that preserve underlying characters. Use neutral 30% color attenuation per overlapping shadow in the shared buffer, including Computer, Playroom, playground panels and animated strips. Shade only exposed edges, cache colors, preserve picking/stacking and measure CPU/DOM cost. This supersedes the earlier solid-ink shadow treatment; no layout, typography, display-default or palette change is authorized.

WINDOW HEADER REFINEMENT (2026-12-02): The user requests hover-only inversion for x/-/+/= controls and a caption centered in the window, independently of those controls. Preserve keyboard operation with a non-inverting focus cue. At narrow sizes, use the existing spare header row to keep captions centered and controls clear. Keep the existing scene, body layout, palettes, typography, Dock, shadows and display presentation.

The user approved implementation of docs/computer-plan.md and confirmed a browser-only Terminal. This extends the incumbent character desktop system. Existing DESIGN.md and its token sidecar remain preserved; PRODUCT.md and route documentation record current implementation truth.

## Direction contract

THESIS: A usable computer made from one shared HTML character framebuffer: files, code, commands and window state are real application models.

OWN-WORLD: Inherit IBM Plex Mono Light, the five existing terminal palettes, square text-grid windows, inverted selections, cascading menus and sourced monochrome image cursors. No canvas/WebGL or visible native form chrome.

CURRENT REVISION: User requested smaller icons/sprites and Dock, no Dock captions, hover magnification, windows under the Dock, visible cursor-state changes on both pages, an inline Terminal prompt, a clock/calendar popover, more everyday applications and a Launcher. Keep the character world and independent 10–24px typography. The pointer is now one detached HTML image outside stage (temporarily mounted in the fullscreen element when needed), with no grid quantization. The requested blue palette change merges only foreground/panel tokens into the existing DESIGN files. Other historical system snapshots remain preserved.

STORY: Open a folder, edit a program, save it, run it from Code or Terminal, then minimize and restore its window without losing work.

FIRST VIEWPORT: Menu at top, three folders at left, Files and Terminal windows in the central work area, centered app Dock below. Smaller grids show one usable window and a paged Dock.

FORM: seed: none (pinned). User: "I want to simulate a computer UI interface with this thing" and "Go ahead and implement the simulated computer" after the reviewed separate-page plan; all UI uses the established shared character grid, with a detached native cursor.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

NAVIGATION EXTENSION (2026-12-02): Promote the current live Playroom preferences across index, Computer and Playroom, replacing older per-page preferences once as explicitly authorized. Keep authored data and later choices. Add window-local Effects cameras and align the existing Draw/Graph navigation with index; input remains canvas-scoped and lens-aware. Cancel captured gestures when opening menus. Cast existing theme-ink shadows into the shared destination and along transition strips. Expand each top menu item's clickable/hover target by 4px above and below the text, with one taller first row and matching forward/inverse picking. Preserve the pinned character world, palettes, typography, Dock, cursor and historical DESIGN/token snapshots. No new shipping raster asset is required.


CURRENT EXTENSION (2026-11-30): Photo Booth is an ASCII-only live camera app with a responsive nine-effect picker and text captures. All 24 previously proposed creative apps now have independent editable models and controls; the separate Playroom browser and route add three original pieces inspired by Aesthetic Computer. Preserve the incumbent palettes, typography, compact icons and one-stage output. Input-only detached media sampling is permitted; no RGB video or canvas is displayed. Ordinary system extension: preserve DESIGN.md and its sidecar.

DISPLAY EXTENSION (2026-12-01, revised): The user authorized LED screen texture, scan lines, fisheye and vignette, then specified repeating red/green/blue bulbs and asked to promote their current settings to defaults. Preserve the pinned layout, characters, themes and cursor. Fresh/reset defaults are LED12% / 5 physical px, scan8% / 8px, vignette30%, fisheye8%, all enabled, read from the user's active Chrome Playroom before editing. RGB primaries are requested display components, not new theme accents. Fisheye uses a hidden SVG filter and a static displacement map, never a canvas/WebGL text renderer. All controls use the existing shared-grid cascading menus under View > Display effects and Settings. Pointer interaction follows the same quantized warp; the detached cursor remains unwarped, including fullscreen, and moves by transform on its own small layer. The lens fades at the rectangle edges to preserve access to menus and Dock. Menu hover/picking now belong to the current model rather than cached row IDs or obsolete painted callbacks, across top/overflow/context/app menus. Ordinary extension; preserve the incumbent DESIGN.md and token sidecar, and record known historical drift rather than refreshing the system unasked. No new approved comp or visual-world roll applies to this pinned extension.

DESKTOP REFINEMENT (2026-12-02): User replaces the bottom/right shadow with an all-around distance-fading multiplying halo; keep glyphs and current palettes. Restore permanent Dock captions while retaining the existing magnification (the hover sentence was incomplete). Draw uses the full canvas with a floating left tool dock and compact top commands; remove its automatic canvas tooltip and move navigation help to a top-right button. The top bar shows weekday/month/day/time plus app/file Search on Ctrl+Alt/Option+Shift+K. Preserve narrow overflow, modal keyboard ownership, unsaved editing, IME, zoom/pan, and the single HTML stage. This supersedes the earlier captionless Dock and uniform-shadow notes.

DOCK MAGNIFICATION (2026-12-02): Keep names below icons, fixed caption positions and stable horizontal click targets. Grow from half to full size over 220 ms, shrink over 160 ms and reverse from the current scale. Preserve all 42 large sources; derive compact/intermediate artwork through character-area sampling rather than separate size designs. Respect Animation Off and Reduced Motion, reconcile hover after layout changes, stop settled/hidden motion, and retain the shared HTML stage, themes, cursor and display defaults. See `docs/dock-motion.md`.

CONTEXTUAL HELP (2026-12-02): Top Help follows the active app and offers the current desktop interface guide. All 42 apps and program windows have purpose/control text; the graphics playground covers its current mode and panels. Replace Draw's question-mark button. Scrollable shared-grid readers preserve editor focus/selection, own their navigation keys, reflow on resize and support touch. Only explicitly anchored buttons/menu items/icons show hover tips; broad canvases, editors and window handles stay quiet. See `docs/contextual-help.md`.
