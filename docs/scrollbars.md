# Shared-stage scrollbars

December 2, 2026. Overflowing content now has proportional scrollbars on the graphics playground, Computer and Playroom. Tracks, arrow buttons, thumbs and hover/focus states are characters in the existing HTML stage. The detached pointer and current display effects remain in use.

![Source editor with independent vertical and horizontal scrollbars](images/window-scrollbars.png)

## Controls

| Input | Behavior |
| --- | --- |
| Wheel/trackpad over finite content | Scroll that content, including fractional deltas accumulated into grid units |
| Horizontal wheel or Shift+wheel | Scroll sideways when the content has horizontal overflow |
| Click an arrow | Move one text line or character position |
| Hold an arrow | Repeat after 350 ms, then every 70 ms; pause when the pointer leaves the arrow |
| Click/hold the track | Move one viewport minus one line/character; stop repeating when the thumb reaches or passes the pointer |
| Drag the thumb | Move proportionally through the complete content; grabbing an off-center part does not jump the content |
| Alt/Option-click the track | Center the thumb at that location, then optionally continue dragging |
| Arrows with a scrollbar focused | Move one unit; Up/Left decrease and Down/Right increase |
| Page Up/Down or Space/Shift+Space | Move a page |
| Home/End | Beginning/end of the focused scrollbar's range |
| Escape during a drag | Restore the starting position and release capture |
| Tab/Shift+Tab | Leave the scrollbar and move through controls; returning to an editor restores its insertion point |

Bars appear only for overflow. End arrows are disabled at the corresponding limit. Short tracks use a smaller thumb and can omit arrow glyphs to retain a usable track. Vertical gutters use two character positions and horizontal gutters one text line. Content is measured again after reserving gutters, because adding one axis can make the other necessary.

Thumb drags continue outside the window through pointer capture. Release, cancellation, lost capture, browser blur, viewport resize, display changes, window removal and disposal release the drag and its repeat timer. A second touch pointer cannot steal an active scrollbar gesture.

Holding or dragging a scrollbar suspends the desktop idle countdown and hover hints, just like the other captured gestures.

## Where scrolling applies

- Settings and utility windows scroll their actual control content. Fixed-width layouts such as Calendar and Calculator gain horizontal scrolling when necessary. Very short app windows expose clipped controls with an outer scrollbar.
- Files keeps its toolbar visible and scrolls the entry list in both directions. Long filenames retain their complete logical labels.
- Code, Notebook, pasted artwork, rule text and creative-app multiline fields have independent text viewports. Manual scrolling leaves the document and selection intact. Editing or moving the caret reveals its active end. Tabs expand consistently with native UTF-16 selection indices.
- Code output has its own scrollable region and follows new output until manually scrolled away. Terminal's prompt remains inline. Its vertical scrollbar reads from top to bottom even though saved scrollback uses distance from the end. Reading positions stay attached to output entries through appends, wrapping changes and the 600-entry retention limit; an entry removed by that limit cannot be retained.
- Launcher, Playroom and Sprites expose their full lists/grids through scrolling rather than previous/next pages. Filtering clamps or resets the relevant position. Music's results list scrolls separately from its controls; Playroom details also scroll when needed.
- Help uses the same component. Instructions wrap at the usable width and remain reachable after resizing.

Draw, Effects and Graph retain their wheel pan, modified-wheel zoom and pointer-anchored camera behavior. Those canvases describe worlds rather than bounded documents, so finite document scrollbars do not replace their cameras. A small window can scroll its clipped app controls around the canvas. Windows still extend beneath the Dock; the Dock keeps precedence where it covers a window.

Wheel input is scoped to the hit region. Nested content consumes it while it can scroll, then a subsequent event at the boundary can reach its enclosing pane. It never reaches a lower window or the desktop world. Same-axis nesting is limited to content panes within app controls that themselves overflow on small windows.

![Clock controls with both axes on a coarse, narrow grid](images/scrollbars-small.png)

## Research and selected behavior

| Primary reference | What informed this implementation |
| --- | --- |
| [Microsoft: About Scroll Bars](https://learn.microsoft.com/en-us/windows/win32/controls/about-scroll-bars) | Arrows, shaft and proportional thumb; line/page/drag operations; bounded ranges, overflow visibility and keyboard navigation |
| [Microsoft: Mouse and Pointers](https://learn.microsoft.com/en-us/windows/win32/uxguide/inter-mouse) | Repeating an arrow while held |
| [Apple: Appearance settings](https://support.apple.com/en-jo/guide/mac-help/mchlp1225/mac) | Page clicks versus jumping to the clicked location; page is the default here, with Option-click for jumping |
| [Apple HIG: Scroll views](https://developer.apple.com/design/human-interface-guidelines/scroll-views) | Familiar gestures, overlapping page increments and revealing an offscreen insertion point when editing resumes; avoid unnecessary same-axis nesting |
| [W3C ARIA 1.2: scrollbar](https://www.w3.org/TR/wai-aria-1.2/#scrollbar) | Scrollbar role, orientation, minimum/maximum/current values and a reference to the controlled viewport |

The repeat delays, two-character gutter and integer text increments are application choices. This version favors persistent, discoverable overflow controls with direct motion. It does not add elastic scrolling or a separate inertia animation. Existing application context menus remain available.

## Implementation

`src/scrollbar.js` owns pure layout, range, thumb, hit-part and keyboard calculations. `playground/scrollbars.js` paints and routes one shared component. Each pane supplies its content measurement and offset accessors; the same geometry paints and handles input. The controller runs before app gesture handlers so a thumb cannot accidentally move a window, paint, select text or pan a world.

`src/text-viewport.js` maps visible cells to source offsets. Multiline metrics are cached until the text changes, and only visible text is painted. Catalogs cull offscreen entries. No new text-rendering backend, GPU computation, native visible control or per-cell DOM listener is introduced. Existing row batching still determines DOM cost. No new frame-rate claim is made.

Hidden accessibility helpers expose named scrollbars and their live ranges. Keyboard and semantic-control activation use the same focus path. This is verified at the DOM/input level; it is not a claim of a complete VoiceOver or screen-reader audit.

## Reproduce

```sh
npm test -- tests/scrollbars.test.js
npm run test:production -- tests/scrollbars.browser.spec.js
# With a production preview running:
SCROLLBAR_URL=http://127.0.0.1:5184 node tests/capture-scrollbars.mjs
```

The capture script uses fresh contexts, synthetic documents/station names and the current display defaults. It does not read personal files, activate a camera or start audio. Full local captures are ignored under `.impeccable/review/scrollbars/`.

`test:production` builds the three entry pages and runs the selected browser cases against an independent port-5183 preview. Both browser commands require an exact spec and default to Chrome; use `--project all` only when the change needs all engines. `test:browser` remains available for development-server checks. The production tests use packaged constructors and explicit fixtures; they do not fetch development-only source modules.

## Verification

Final source `912eb17ca02d5f2e2a4fc8a2e348e1bdce7c9be0` passes 93 unit tests and the three-entry production build in an isolated committed checkout. All 42 final production checks pass across installed Chrome, Playwright WebKit and Firefox: 39 scrollbar checks and three existing idle/wake checks. The production files match the local preview used for review.

At `4cec7d8`, 57 focused production checks passed across installed Chrome, Playwright WebKit and Firefox, covering the 39 scrollbar cases and existing desktop refinements. Nine more checks passed for packaged Buffer/display lifecycle and puzzle input fixtures. The final source adds active-drag idle/tooltip suppression and its regression assertion. Native-input fixtures wait for committed layout/lens frames and read live ranges after a rendered frame, avoiding stale painted snapshots during repeat checks.

The earlier full matrix at `5e7ba9d` scheduled 435 cases: 407 passed, 14 intentionally skipped and 14 failed. Nine failures came from three old tests fetching development-only modules from the production server; three exposed an unnecessary outer scrolling layout around compact Draw. Those were corrected and all 12 affected engine checks passed. The remaining two WebKit input cases (menu click after resize and a creative recorder click) each passed three subsequent repeats on both the previous `a182377` build and updated `4cec7d8` build. This is recorded as initial input intermittence, not a clean aggregate full-suite run or proof of native Safari behavior.

Eight original production captures were inspected, including both editor axes, Settings at the end, nested Music results, the full sprite library, Playroom, narrow/high-DPR controls and Help. The source detector had no primary findings; six advisories concern existing RGB/black display literals. Live scans identify the requested LED texture as a radial halo on each page; those pinned display settings are retained. Physical touch, native Safari and screen-reader qualification remain outside these engine/synthetic-input checks.
