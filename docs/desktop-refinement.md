# Desktop shadows, Draw overlays and Search

December 2, 2026. Applies to Computer and Playroom; the shared shadow change also applies to the playground's panels and menus. All visible content remains in the HTML character stage.

![Updated desktop and surrounding shadows](images/refined-desktop.png)

## Surrounding shadows

Shadows now surround the full window silhouette, with the strongest darkening near its edge and a smooth falloff toward zero. The maximum opacity remains 30%. Distance is measured using the current character-cell aspect, so the taller text cells do not stretch the shadow vertically. The radius is two cell heights; the grid samples that continuous falloff at cell centers.

`castWindowShadow` and `castShadowStrips` in `src/shadows.js` share the distance model. Animated windows use their actual deformed strip silhouette. Every exposed halo cell is shaded once per object, including corners. Underlying glyphs remain; foreground and background colors multiply by `1 - alpha(distance)`. Several shadows compose as the product of their individual gains. The image's own cells are excluded, and clipping/Z order remain explicit. Shadows add no input regions or visible DOM layers.

This supersedes the earlier uniform bottom/right shadow. The old [offset-shadow benchmark](shadow-benchmark.json) remains historical evidence; current results are below.

## Dock captions

Names appear beneath the compact icons at a fixed baseline. Hover still enlarges an icon upward, and moving onto its caption keeps the same target enlarged. Captions are part of the app's click/hover region. Long names truncate within the slot, while the existing tooltip and accessibility description retain the full name. Running/minimized marks and paging remain separate, and windows can continue underneath the Dock.

The later [computed magnification revision](dock-motion.md) replaces this version's immediate small/large switch with reversible interpolation and a single large artwork source for every size.

The user's hover sentence ended after “need to be”; this implementation retains the previously requested magnification. It introduces no additional hover behavior based on the missing text.

## Draw

![Draw's floating commands and tool dock](images/draw-overlays.png)

The canvas fills the window's content rectangle. Brush, Erase, Stamp, Text and Pan sit in a small left dock, with a brush-character field and a sprite picker below them. Save, Undo, Redo, Layers and Clear are compact buttons over the canvas at the top. Their inactive backgrounds retain the canvas beneath them rather than forming a full-width command bar. Small windows move remaining commands/tools into More menus.

This revision originally used a top-right `[?]` for drawing/navigation help. The later [contextual Help revision](contextual-help.md) moves those instructions into the top Help menu, removes that button, and restricts hover help to explicit buttons across all apps. The bottom window frame keeps the existing zoom controls.

The canvas registers before its overlays, so controls and blank tool-dock cells consume their input. Mouse/touch strokes pause when they cross an overlay and begin a fresh segment on re-entry; they do not connect through hidden cells behind it. Undo still groups a stroke. Authored layers, brush, sprites and camera coordinates retain their existing models; the larger viewport changes only what is visible.

## Date and search

The top-right date displays the weekday, month/day and local 24-hour time, for example `Wed Dec 2 09:05`. Clicking it retains the calendar/clock popover. The menu roots make room for date and Search through the existing overflow control; tiny unavailable desktop layouts ask for a larger window.

![Search with applications and virtual files](images/desktop-search.png)

Open Search using the top-right button, Computer → Search, or **Ctrl + Alt/Option + Shift + K**. On Mac this uses **Control**, not Command. The physical K key is recognized even when Option changes its text. The combination was chosen to avoid the usual system/browser search and print commands documented by [Apple](https://support.apple.com/en-us/102650), [Chrome](https://support.google.com/chrome/answer/157179?hl=en) and [Firefox](https://support.mozilla.org/en-US/kb/keyboard-shortcuts-perform-firefox-tasks-quickly). The page must have keyboard focus; custom system bindings can still take precedence.

Search matches app names/descriptions, virtual file/folder names and paths, and a few explicit actions. It ranks up to 100 candidates, with exact names first; it does not search file contents or the Mac's actual filesystem. Type to filter, use arrows/Page Up/Page Down to select, and Enter to open. Tab/Shift+Tab follows the query, results and close control; Enter invokes the focused control. Escape or an outside click closes it. Empty results are explicit.

Opening Search finishes any captured gesture and keeps unsaved edits. Cancellation restores an interrupted text selection. Launching a result transfers focus to the target app. Existing save-confirmation dialogs remain authoritative, IME composition is preserved, file changes refresh the visible results, and a backdrop click cannot paint or activate a desktop control beneath it. Search closes safely if the desktop shrinks below its supported size.

## Measured cost

Production builds in installed headless Chrome on the Apple M1 Max: twelve warmups and 100 samples per case. These measure CPU character composition, DOM updates and forced layout. Painting/presentation, native input latency and asynchronous program execution are excluded. Display filters, motion and idle are disabled in benchmark fixtures only. Narrow viewports use the same computer, not mobile hardware. The comparison includes the new date and Dock captions, so it is not an isolated shadow microbenchmark.

| Viewport / character size | Fixture | Previous median / p95 ms | Current median / p95 ms |
| --- | --- | ---: | ---: |
| 1440 × 960 / 16px | One static window | 1.2 / 1.4 | 1.4 / 1.6 |
| 1440 × 960 / 16px | One Genie window | 1.5 / 2.2 | 2.8 / 4.1 |
| 1440 × 960 / 16px | Six static windows | 3.1 / 3.5 | 4.1 / 4.3 |
| 1440 × 960 / 16px | Six Genie windows | 3.5 / 4.7 | 5.2 / 8.1 |
| 390 × 844 / 24px | One static window | 0.3 / 0.5 | 0.3 / 0.5 |
| 390 × 844 / 24px | One Genie window | 0.4 / 0.8 | 0.5 / 1.2 |
| 390 × 844 / 24px | Six static windows | 0.9 / 1.1 | 0.9 / 1.2 |
| 390 × 844 / 24px | Six Genie windows | 0.9 / 1.5 | 1.2 / 2.1 |

The halo touches more cells and creates more style boundaries than a single uniform offset. The wide six-window ending fixture uses 796 spans versus 262 previously. Unchanged static compositions still write zero final DOM lines. Color transforms remain cached and the engine processes exposed halo cells rather than repainting window interiors, but the new effect is not free. These measurements do not establish refresh-rate guarantees or native perceived latency. [Raw results](desktop-refinement-benchmark.json).

## Verification and reproduction

Completed verification: **76 unit tests**, the three-entry production build, **346 browser checks** with **14 intentional browser-specific skips**, and **27 focused production checks** passed. Chrome, Playwright WebKit and Firefox cover the current implementation. The initial broad run exposed a halo-dimmed axis annotation and an outdated narrow-menu fixture; annotations now avoid panel/tool halos, the fixture follows the visible overflow control, and the complete rerun passed.

The independent layout/visual review inspected all 14 original captures and returned **ship**, with no material findings in its scoped paths. A separate correctness review found Search's focused-control Enter handling and touch-stroke bridging; both were corrected, regression-tested and independently reproduced as resolved. The final mechanical scan returned `[]`. These are browser-engine and fixture checks, not native Safari or physical touch qualification.

`tests/capture-desktop-refinement.mjs` reproduces the 14-image matrix against a production preview; `DESKTOP_URL` overrides its default port 5183. `tests/benchmark-shadows.mjs` accepts `SHADOW_URL`, `SHADOW_LABEL` and `SHADOW_OUTPUT`. Full local artifacts remain ignored under `.impeccable/review/desktop-refinement/`; selected images retain their [provenance](images/SOURCES.md). Idle/motion are disabled only in capture fixtures, and the five palette captures additionally bypass display effects. Application defaults, theme tokens, fonts and runtime cursor assets are unchanged.
