# Computer

Open **[buffer-os.stevekx.com](https://buffer-os.stevekx.com/)** or run `npm run dev -- --port 5184` on `main` and open `http://127.0.0.1:5184/`. Computer is the only application page, with WebGL2 by default. Playroom remains an app inside it. The standalone playground and classic demo have been removed.

The former `/playroom.html` URL redirects to `/computer.html`, preserving unrelated query parameters and fragments. Old Playroom launch queries are removed from the address without opening an extra app. Production emits a small compatibility redirect for hosts without server-side routing; it contains no second stage or app runtime. Open Playroom using its desktop icon or the Computer menu.

Old Computer and Playroom sessions merge once into one saved workspace. Different unsaved window contents survive; identical cross-page windows are not duplicated. Computer preferences take priority during migration, falling back to Playroom preferences when no older Computer session exists. Later visits use the unified preferences. Retained piece states and folder positions merge with that same priority; both original records remain untouched as backups. Up to 36 windows restore, replacing the previous 18-window bound so two prior workspaces can fit. The virtual disk and account were already shared. The filesystem now migrates the same disk in place to add stable identities, metadata and Trash.

The computer composes its folders, Dock, windows, menus, controls, editor, Terminal, launch particles, dimming and screensaver into one character Buffer. This branch presents it through WebGL by default, with HTML available through View > Renderer. The independent cursor and invisible text inputs remain outside stage painting. Photo Booth samples camera input offscreen; its visible output remains characters.

**View > Display effects** (also available in Settings) controls repeating RGB bulbs, scan lines, vignette and fisheye for the entire character display. All four start enabled with the user's selected defaults (12% LED / 5 physical px, 8% scan / 8 px, 30% vignette, 8% lens). The lens uses a hidden SVG filter, and input conversion follows its displacement map so controls, dragging and cell highlights remain aligned. The vintage pointer stays outside the filtered layer and moves by transform. Computer and Playroom persist their display settings separately. See [display effects](display-effects.md) for controls, defaults, architecture and limits.

## Try it

On Computer and Playroom, the narrow **Sign in** popup expands over a screensaver first. The default username is **admin**, without a password; press **Enter** or click **→**. No password field appears until one is set. In Settings, click **Account** to reach username/password controls. Every password field has **Show/Hide**. [Sign-in and account settings](login.md).

All three pages now use the [promoted Playroom defaults](desktop-navigation.md). Older saved appearance/system settings are replaced once, as requested; documents, virtual files and open workspaces are retained. Later choices persist normally. Each top menu item includes 4px of clickable/hoverable padding above and below its text.

1. Open **Code** from the Dock for a new blank timestamped JavaScript draft. Edit it, then click **Save** and **Run**. Use File > Open file to edit `/Projects/hello.js` or another existing program. Ctrl/Command+S saves; Ctrl/Command+Enter saves and runs.
2. Open **Terminal** and enter `run /Examples/particles.js`. Its program window is drawn by actual JavaScript in a Worker. Minimize it with `[-]`, then restore it through the Terminal Dock icon. Right-click a Dock icon for its windows and Quit.
3. Try `echo "hello" > /Projects/note.txt`, then `cat /Projects/note.txt`. The same file appears in Files and can be opened in Code.
4. Open **Draw**. B draws with the first character in the brush field; E erases, S stamps a selected sprite, T lets you click and type, and Pan drags the document. Wheel pans; Ctrl/Command+wheel zooms. `[-]`/`[+]` at the window bottom also zoom. Layers supports up to eight independently visible layers. Ctrl/Command+Z and Shift+Ctrl/Command+Z undo and redo.
5. Open **Effects** for any of the 19 presets, including the XYZ axes, globe, 10 PRINT maze and Virus attack. Pause freezes its own scene. **Screensaver** previews the chosen effect fullscreen; move or press a key to return. Effects, Draw and Graph share wheel pan, Ctrl/Command+wheel or pinch zoom, Space/middle-drag pan, +/- zoom and Home centering. Effects cameras persist with their windows. Character size stays independent.
6. Open **Settings** for theme, font family, actual character size, available font weights, animation, minimize style and idle timing. **View > Font** offers IBM Plex Mono, Iosevka Fixed and Turret Road on every page. Fonts load before switching; layout/picking update together and documents/canvas views remain intact. Use the scrollbar, wheel, Page Up/Down or swipe to reach more settings. [Fonts and performance](typography.md).
7. Open **Launcher** (the six-dot Dock icon) for 38 apps, including Photo Booth and all 24 creative experiments. Search by name or purpose. Try Calculator, Graph, Calendar, Notebook, Music and Clock. The top-right clock opens a calendar/clock popover.

Double-click or press Enter to open desktop folders. A selected folder also exposes an Open button. Folders can be repositioned. Dock apps open with one click; narrow grids page the Dock with `<` and `>`. Tab and Shift+Tab navigate visible controls; Enter activates; F10 opens the menu; Escape closes menus, dialogs or text entry. Dialogs keep keyboard navigation and shortcuts inside their own controls; Escape restores visible desktop focus. Alt/Option+Enter toggles browser fullscreen.

Dock names stay beneath their icons. Hover gradually enlarges an icon from half size to its large source, reversing smoothly when you move away. Compact and intermediate sizes are computed from that one large design; there are no separately authored size variants. Caption positions and horizontal click targets remain fixed. Animation Off makes the size change immediate. System Reduce Motion does not affect buffer-OS animations. [Rendering and verification](dock-motion.md).

## Windows and motion

The app's **Animation** setting is the sole interface-motion control; OS/browser Reduce Motion is intentionally ignored across keyboard, login, Dock, launch and window transitions. See [the main design policy](../DESIGN.md#motion-policy).

Closing shrinks a frozen image of the window, including its shadow, toward its center over 200 ms. Its inputs, tasks and working-session entry close immediately; the short-lived visual snapshot cannot accept input, is never saved and is released when the exit finishes. Other windows retain their stacking order, and a newly opened instance starts a fresh session. Animation Off removes it immediately. Hidden pages pause presentation; teardown and turning Animation Off release pending snapshots. Unsaved-work confirmation still comes first.

Window titles are centered across the whole frame; narrow/long captions use its existing spare header row. The x/-/+/= controls invert only while hovered and return to normal colors after the pointer leaves. Keyboard focus uses braces without inverting their colors. See [window headers](window-headers.md).

Overflowing content has proportional shared-stage scrollbars. Drag a thumb, click or hold its arrows/track, or scroll over the content. Shift+wheel moves sideways; Option-click jumps. Focused bars accept arrows, Page Up/Down and Home/End. Editors preserve manual views and insertion points; Terminal anchors scrollback while output arrives. Canvas camera gestures remain separate. See [controls and research](scrollbars.md).

Windows cast distance-fading multiplying shadows around all edges onto the shared desktop and lower windows in stacking order; underlying characters remain visible. Opening/maximize/genie shadows follow the same animated strips as their windows. Raising or closing a window repaints the depth; the Dock stays above it. Shadow pixels do not intercept clicks.

Drag a title to move a window; drag its bottom-right corner to resize. `[+]` fills the desktop work area and restores the prior rectangle on the next activation. Windows can extend beneath the Dock; its own drawing and hit regions stay above them. `[-]` minimizes while preserving the document. Minimize styles are Scale and a character-strip adaptation of Genie. Restore reverses the transition; reactivating midway through minimize reverses from the current visibility. Program windows belong to their launching Code/Terminal app, so their Dock indicators, window lists and restore target remain meaningful.

The Dock is five cells tall at rest, with compact icons and captions below them. Hover enlarges the target upward to seven cells total while its caption stays anchored; names participate in the same hover/click region. Launcher, the original six apps and Trash are pinned. Other running apps appear temporarily and remain restorable. On narrow grids, `<`/`>` pages the Dock. All 47 built-in stamps now use compact drawings; `sprite.originalArt` retains each older detailed version. Existing drawings and imported art retain their authored dimensions.

Launching selects the icon immediately, emits a short pool of theme-colored sparks, bounces with decreasing displacement and reveals the window. Animation Off omits this movement. All animation is cell-array composition in the shared stage. Genie is an ASCII adaptation, not a pixel-identical reproduction of macOS.

Code, Notebook and Draw preserve unsaved work until Save, Discard or Cancel is chosen. Creative windows retain their latest workspace when closed; More > Save also writes a portable project. Quit processes unsaved windows in sequence. Saved session state includes windows, restored bounds, minimized state, unsaved editor buffers, drawings and settings. Program previews survive reload as static cells; use Run or Code/Terminal to execute their saved source again. Workers are not restarted automatically on reload.

## About this computer

Computer → **About This Computer** is the first menu item. It shows the software version, Git revision and branch, browser-reported operating system and browser version, and the active renderer. GitHub opens the repository home page; the bracketed revision opens its exact commit. Copy info includes both links and system details. The panel uses the shared character grid, scrolls on small screens, and restores the active editor and its selection when closed. [Version metadata and reporting limits](system-info.md).

## Files and saving

A fresh app launch creates a new draft named after the app and its creation timestamp. Clicking an already running app restores that session; explicit Open and workspace reload keep the requested document. Save a new document by choosing a folder and filename; create folders directly in the Save dialog. Subsequent Save updates that file. Save As (Ctrl/Command+Shift+S) chooses a new name or location. Open file (Ctrl/Command+O) uses the same folder browser.

Files offers selection, filtering, sorting and a location field. Actions, right-click and the File/Edit menus expose New File/Folder, rename, Move to, Cut/Copy/Paste, Duplicate, information and import/export. Shift-click selects a range; Command-click adds entries on Mac. Delete moves a selection to Trash, where Restore recovers it. Permanent deletion and Empty Trash require confirmation. File undo/redo is separate from text/drawing undo.

Duplicate names offer Keep both, Cancel, or explicit file replacement; the replaced file is retained in Trash. Folders are never merged implicitly. Other tabs transact against the latest stored disk. Dirty editors retain their text and request review if the saved file changed elsewhere.

Desktop icons are files, folders or shortcut files inside the real Desktop directory, normally `/Home/Desktop`. The Desktop place in Files/Save/Open shows the same contents. Moving files there adds icons; Trash removes them; Restore brings them back. The default navigation icons are real shortcut files, and their targets follow folder moves by identity.

Trash accepts duplicate original names without prompting; later entries get a deletion-timestamp display name while retaining their original restore name. Other conflicting operations show a warning and wait for an explicit choice.

The browser-only text disk allows 4,096 entries and 8 MiB including metadata/Trash. Export virtual disk backs up the whole disk. Its storage belongs to the origin: this branch on port 5184 has a separate disk from port 5180. [Research, exact policies, APIs and verification](virtual-filesystem.md).

## Idle and screensaver

Defaults are **one minute idle**, followed by a dimmed desktop and **10-second countdown**, then a randomly chosen dynamic effect. Settings validates the two delays independently. Idle Off keeps the desktop awake; Start screensaver starts it immediately. Existing sessions using the former 15-second default move to 60 seconds once; other custom delays and appearance settings stay intact.

Random rotation includes 10 PRINT maze and Virus attack. The Effects app can preview its selected preset immediately without changing the idle settings. Virus windows are simulated scene characters: they expand from their centers, cast the same shadows as real windows, and do not open applications or browser popups. [Effect behavior](dynamic-effects.md#maze-and-popup-storm).

Actual pointer, keyboard, touch and wheel activity resets idle time. Program output and animated scenes do not. Dragging and IME composition suspend the transition. Hidden tabs stop desktop animation; returning to an active desktop resets its idle deadline. An existing saver remains active when returning.

The wake hint has an opaque panel/ink highlight at bottom center. Waking opens Sign in over the same screensaver; successful sign-in collapses the popup and restores the existing models and editing selection. Wake input, held-key repeats and the immediately accompanying pointer click are consumed, preventing accidental activation underneath. Dimming maps cells to the existing theme's background/muted colors; the warning remains readable in panel/ink colors. User programs may continue updating their bounded models during the saver; the desktop does not repaint them until sign-in completes. Account settings are shared between Computer and Playroom on the same browser origin.

## Virtual disk and Terminal

Files live in IndexedDB (`buffer-computer-v1`); session/settings use the separate `buffer-computer-session-v1` localStorage key. Both are separate from playground projects. The virtual disk supports 1,000 entries and 2 MB of text. Files offers create, rename, move, delete, import and export. Computer → Export/Restore virtual disk handles a complete JSON backup. Imports choose an unused filename rather than overwriting one. Storage errors retain unsaved editor text; if storage cannot open, the temporary session explicitly asks the user to export before leaving.

Terminal commands:

```text
help  pwd  ls  cd  mkdir  touch  cat  echo  cp  mv  rm [-r]
clear  open FILE|APP  run FILE.js  ps  kill JOB
```

Type directly after the prompt inside the transcript; clicking blank terminal space also focuses it. The prompt, wrapping command, selection and caret use the same dark surface as the output. Quoted/escaped paths and `>`/`>>` redirection work. Up/Down recalls history, Tab completes commands/paths and Ctrl+C interrupts jobs launched by that Terminal. Output wraps to the window and scrollback is bounded. Pipes and command chaining are explicitly rejected. All paths are virtual; no host shell, local server bridge, host filesystem access or Node/npm environment is involved.

## Everyday apps

Calculator supports `+ - * / % ^`, parentheses, `pi`, `e`, scientific functions and bounded history. Trigonometry uses radians. Graph accepts the same syntax with `x`, for example `sin(x)` or `x^2`, and supports Plot, coordinate inspection, zoom and arrow-key panning. It uses an arithmetic parser rather than host JavaScript evaluation.

Calendar browses Monday-first months and opens a Notebook file for a selected date. Notebook saves plain text to the shared disk, supports Find and unsaved-close protection; `.txt` and `.md` files open there. Clock has local time/date, a countdown with pause/reset, and a stopwatch. The menu clock's popover has month navigation, Today and dated notes.

Music has curated NTS 1/2 and Radio Paradise streams, explicit Radio Browser search, direct HTTPS media URLs and local audio files. Press Play or a station to start audio. Play/pause, Next and volume operate the same player across Music windows. Closing the last Music window pauses it. Local files use temporary object URLs and are not copied into the text virtual disk; playback does not restart on reload. Remote availability and codec support depend on the source and browser. Source opens the selected station's website. All player controls remain stage characters.

[Photo Booth and Playroom guide](creative-apps.md) covers the 24 implemented experiments, three bonus pieces, project files and media lifecycle. [Research and source links](computer-app-research.md) records their references.

## Program API

Code and Terminal run the same saved JavaScript through `quickjs-emscripten-core` and the release-sync WebAssembly variant, inside a dedicated Worker. Their MIT notices are bundled in `public/licenses/QuickJS-MIT.txt`. The guest receives `console`, `fs`, `palette`, timers and `desktop`:

```js
const win = desktop.createWindow({ title: "My window", width: 48, height: 16 });
const ink = win.layer("drawing");
ink.writeText(3, 2, "Click here");
win.onPointerDown(({ x, y }) => {
  ink.set(x, y, { c: "@", color: palette.accent });
});
```

Coordinates are local to the content area: top-left origin, X right, Y down. `layer(name)` creates a named layer; `set`, `writeText` and `clear` change that layer. Missing cells are transparent; explicit spaces replace characters. Use printable ASCII and colors from `palette`. Palette values are mapped to the current theme even if it changes after the program starts. Pointer events use the same content transform as rendering.

`fs.readFile(path)` and `fs.writeFile(path, text)` access virtual text files relative to the program folder. Committed disk changes propagate to running workers. Writes from a message batch commit together; invalid destinations reject the batch. Program commands are acknowledged one batch at a time, bounding queues. Console output and drawing never count as user activity.

Runtime limits: four simultaneous programs; six windows per program and 18 total windows; 12 layers per program window; 24 MB QuickJS heap and 512 KB stack; 150ms execution deadline per invocation; 64 timers with delays clamped to 32–60,000ms; 4,096 commands / 512 KB per message; 32 file writes per batch, 128 KB per written file. Code files are limited to 128 KB. Drawing commands clip to 120 × 60 local coordinates. Program Stop terminates the worker and prevents remaining queued commands from applying; an already submitted file transaction can finish. The last rendered cells remain available.

This is a JavaScript environment for the character computer. Browser DOM/network globals and Node host APIs are not exposed. Example files cover console output, particles, click interaction, drawing, a clock and virtual files. Module imports resolve against virtual files. Errors include their message and source location in Code or Terminal; an infinite loop cannot block the main UI thread.

## Implementation and verification

`computer/main.js` owns shell wiring/input; `apps.js` paints app content; `window-manager.js` owns geometry and transitions; `filesystem.js`, `terminal/shell.js`, `drawing.js` and `idle.js` hold independent models; `runtime/` owns workers and jobs. They import the reusable renderer/UI primitives without importing the playground's top-level event handlers.

Windows paint to offscreen cell buffers, which compose into the one visible Buffer. Unchanged output skips DOM line writes. One scheduler uses animation frames for moving content and sleeps until input, clock, tooltip or idle deadlines when static. Hidden pages stop desktop rendering. Disposal cancels scheduling, aborts listeners, terminates workers and closes storage.

Use the [focused testing commands](testing.md) for feature changes. `npm run verify:all` is the opt-in full unit/build/browser regression. `node tests/capture-computer.mjs` captures the desktop, apps, Dock magnification, nested menus, a slowed Genie inspection frame, warning/saver, all 47 compact sprites, the 574px preview, tablet, mobile and coarse mobile. Run that full capture matrix only when needed. Screenshots include the positioned cursor image when visible. WebKit coverage is not a claim of native Safari validation. See [validation](validation.md) for measured results.

## Draw overlays and desktop Search

Draw keeps tools in a floating left dock and compact Save/Undo/Redo/Layers/Clear commands over the canvas at the top. Help > Draw help opens its instructions from the top menu. Canvas and editor hover never opens instructional popups; button hints remain. Small windows use More menus.

The top clock includes weekday, month/day and local time. Search opens through the adjacent button or Ctrl+Alt/Option+Shift+K, matching apps and virtual file/folder names/paths. Arrow keys select, Enter opens and Escape cancels while restoring interrupted editing. [Current layout, shortcuts, evidence and screenshots](desktop-refinement.md).

The top **Help** menu follows the active app. Every app has a plain-text purpose and control guide, with separate Computer/Playroom interface help. Read longer help with wheel, touch, arrows or page controls; Close/Escape restores the previous editor and selection. See [contextual Help and hover behavior](contextual-help.md).

Passive pointer movement updates only the affected target cells when the scene is static; interactive controls and active content retain full composition. [Bloom/fisheye costs, measured improvement and remaining options](display-performance.md).
