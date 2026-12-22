# A simulated character computer

Original design plan prepared 2026-11-29, approved for implementation by the user. The browser-only computer is now implemented at `/computer.html`; [the computer guide](computer.md) records the shipped behavior, API and limits. The remainder preserves the design rationale and proposed sequence rather than serving as the current API reference.

The current [motion policy](../DESIGN.md#motion-policy) supersedes this plan's Reduce Motion proposals: buffer-OS ignores OS/browser preferences and uses only its own Animation setting.

## Scope and entry point

Add `/computer.html` to this repository as a second Vite entry, alongside the existing playground and `/classic.html`. Reuse Buffer, layers, sprites, palettes, fonts, TextUI, menus, tooltips and the 17 dynamic effects. The graphics playground keeps its current purpose and saved projects. Computer settings, files and session state get a separate namespace and schema.

The computer has a stable screen-space desktop: menu at the top, folders on the desktop, application windows above them, a bottom Dock, and popups/menus above windows. All visible output—including the editor, Terminal, sparks, dimming and screensaver—is HTML character text in one `#stage`. The native image cursor is the explicit exception, as requested. No canvas, WebGL, transformed DOM window copies or embedded native terminal renderer.

The desktop itself does not pan or zoom. Graphics and automata apps can each have their own camera inside a clipped window. Changing actual character size reflows the desktop and clamps window bounds; it does not zoom the computer or alter saved files.

## Desktop and applications

Initial desktop folders: **Home**, **Projects**, **Examples**. Initial Dock: **Files**, **Code**, **Terminal**, **Draw**, **Effects**, **Settings**. Use small consistent ASCII sprites from the existing desktop-object library, with theme panel/ink inversion for selection and stage-rendered tooltips.

| Application | Initial behavior |
| --- | --- |
| Files | Navigate folders; create, rename, move and delete files; open by type; import/export files |
| Code | Edit `.js` and text files, save, Run, Stop, inspect errors and output, open a preview window |
| Terminal | Prompt, editable command line, history, completion, scrollback, commands and running-job controls |
| Draw | Existing character brush, sprite stamps, text and layers inside its own document viewport |
| Effects | Existing dynamic effects, their controls and an option to use one as the screensaver |
| Settings | Theme, character size, weight, cursor information, motion, idle delay and countdown |

A desktop click selects an icon immediately. Double-click or Enter opens a folder/app; Dock items open with one click. Touch uses a deliberate tap-to-select/open convention and visible Open action rather than relying on a precise desktop double-click. Arrow keys navigate icons. App windows expose the same actions through menus and keyboard controls. The focused app owns typing; hidden textarea helpers retain clipboard, selection and IME support.

## Declarative program interface

Keep authors in control of what is drawn and where. A program receives a bounded application surface and named layers, not the shell's framebuffer or arbitrary DOM access. Proposed API:

```js
const win = desktop.createWindow({ title: "My program", width: 48, height: 18 });
const ink = win.layer("drawing");
ink.set(3, 2, { c: "@", color: palette.accent });
ink.writeText(5, 2, "HELLO");
win.onPointerDown(({ x, y }) => ink.writeText(x, y, "CLICK"));
```

These names are implemented inside the guest JavaScript runtime. Coordinates retain this repository's top-left origin, X right and Y down. Each app draws relative to its content origin; the window manager clips and translates once. The same transform supplies event coordinates, so titles, borders, scrolling and window movement cannot offset a program's picking.

Run filesystem and window operations through a narrow host API. Batch program drawing commands into one frame message instead of one cross-thread message per character. Validate coordinates, payload length and commands before committing; use backpressure so a fast worker cannot accumulate an unlimited message queue. Cap window count, output history and per-app authored cells. The shell can terminate a program while retaining the last good frame.

## Window management and Dock behavior

Represent a window as data: ID, application ID, title, content model, bounds, restored bounds, Z order, focus and transition state. Separate app processes/documents from their windows. Minimize preserves a running window; close removes a window with unsaved-document handling; Quit ends the app. The Dock marks running apps and restores the same minimized instance. Multiple windows use a Dock submenu/window list.

**Maximize** fills the desktop work area between the top menu and Dock, retaining its previous bounds for Restore. It is independent of browser fullscreen. This follows Apple's documented Fill behavior. Apple's Dock settings also distinguish minimizing into an application icon, bouncing on launch and indicators for running applications. [Apple Desktop & Dock settings](https://support.apple.com/sr-rs/guide/mac-help/mchlp1119/mac).

Research supports two minimize styles: **Scale** and **Genie**. Apple exposes both as Dock options. [Apple's Dock configuration reference](https://support.apple.com/en-az/guide/deployment/depef1fdf19/web).

### Character-grid adaptation of Genie

Use a two-stage, reversible deformation: narrow the window toward the Dock target, then move its contents down that funnel. Each horizontal strip needs its own width and position; one whole-window CSS scale cannot produce that shape. Raphael Salaja's implementation describes mesh-based bend/slide phases and reverse playback; treat its reported fidelity as the author's result, not a measurement of this renderer. [Original implementation and analysis](https://www.raphaelsalaja.com/work/genie).

For this app, snapshot the window into an offscreen **cell array**, deform its strips in continuous coordinates, then inverse-sample their characters and styles into the final Buffer. The final screen remains one character grid. A shrinking strip uses deterministic nearest sampling, so text necessarily becomes abstract as it gets smaller. This is an ASCII interpretation, not a promise of pixel-identical macOS animation.

Start with approximately 450–500ms as a tunable prototype duration. Preserve a stable target rectangle for each running/minimized window. Restore follows the same path in reverse. This matches Apple's spatial-consistency guidance. [Apple: Designing Fluid Interfaces](https://developer.apple.com/videos/play/wwdc2018/803/).

Keep Scale as an alternative and a fallback for tiny grids. Reduced Motion uses a short palette/reveal transition. Do not gate rendering on HTML screenshots, SVG foreignObject or a GPU mesh. The minimum viable motion prototype must look good at both 16px and 24px character sizes before expanding the feature.

Transitions are stateful and interruptible: opening, normal, maximizing, maximized, minimizing, minimized, restoring and closing. Reopening during minimize reverses from current progress. Closing cancels pending launch work. A second activation focuses/restores the existing instance instead of spawning duplicates. Moving/resizing the viewport during a transition retargets from the current pose and clamps the final bounds. Only committed window bounds own hit regions; transitioning snapshots cannot receive clicks. The manager chooses a valid next focused window when one disappears.

## Launch sequence

One short coordinated sequence, rather than independent timers:

1. Invert the selected icon/background immediately.
2. Emit roughly 8–14 theme-colored character sparks around its bounds. Use a small deterministic particle pool with a short lifetime; clip away from menus and modal dialogs.
3. Bounce the icon two or three times with decreasing 2/1/1-cell displacement. Drive continuous motion, quantizing only when composing into cells.
4. Reveal/grow the application window from that icon's position into its final rectangle. Begin loading the app concurrently; show a meaningful busy/error state if it is not ready.

Proposed total: around 600–800ms, with overlap between sparks, bounce and reveal so the launch does not feel like three waits. A Dock restore uses the minimize path instead of replaying launch sparks. Double-click opening produces one launch. Reduced Motion keeps the highlight and immediate result, omitting bouncing and particles. Errors leave the desktop usable and provide Retry/Close in the stage.

## Idle dimming, warning and screensaver

Default timing is **15 seconds idle + 10 seconds countdown**, so the screensaver starts 25 seconds after the last activity.

| State | Visible result | Exit |
| --- | --- | --- |
| Active | Desktop and apps | Idle deadline reached |
| Warning | Desktop dimmed; popup says `Screensaver in 10 seconds`, updates countdown; Stay awake / Start now controls | Activity cancels; countdown starts saver |
| Screensaver | One randomly selected existing dynamic effect across the stage | Pointer movement, key, wheel or touch wakes |
| Waking | Restore the existing desktop/window models and focus | Return to Active with a fresh deadline |

Implement deadlines with a monotonic clock. Count real input, not program logs, animations or changes to the DOM. Suspend the idle transition while a pointer gesture or IME composition is active. On tab hiding, pause visual timers; returning to a previously active tab resets the idle deadline rather than immediately starting a stale warning. Preserve a saver already active when hidden. An explicit Keep awake setting lets the user disable the flow.

Dim by mapping foreground/background cells to darker values from the active theme; leave the warning readable. At saver entry, suspend desktop effect redraws and paint the chosen effect into the same Buffer. Preserve files, documents, window bounds and app models. Wake input is consumed before regular routing so it cannot accidentally delete, draw, launch or type into an underlying window. User programs stay running unless explicitly paused; their output remains bounded and can update their model without forcing desktop redraws. A runaway program is still subject to runtime limits.

Settings validate and persist both delays independently, with clear units and an Off control. Test with a fake clock rather than waiting real minutes. Saver choice is random among supported presets; optional favorites can be a later extension.

## Files, JavaScript and execution

Use a persistent virtual filesystem backed by IndexedDB. The file manager, editor and Terminal share the same files and working-directory model. Keep saves transactional; show storage failures and retain unsaved buffers. Provide JSON/session backup plus individual file import/export. Browser storage is origin-specific; it is not the Mac's filesystem.

**Recommended JavaScript runtime: QuickJS WebAssembly inside a dedicated Worker.** The Code app runs actual JavaScript, with explicit adapters for virtual files, console, timers, app windows and drawing. QuickJS has APIs for runtime memory/stack limits and interrupt checks; use those plus Worker termination for Stop and recovery. [QuickJS runtime API](https://github.com/justjake/quickjs-emscripten/blob/main/doc/quickjs-emscripten-core/classes/QuickJSRuntime.md).

Each running program gets its own runtime and budgets. Infinite loops time out; drawing frames have their own budget; errors return filename/line details to the editor. A native Worker alone does not remove web capabilities; the QuickJS guest receives only explicitly supplied APIs. Do not expose shell DOM, network, credentials or real host files by default. This is JavaScript for the simulated computer, not full browser DOM/Node compatibility. Dispose guest handles, timers, listeners and workers on Stop/Quit. [QuickJS embedding and lifecycle documentation](https://github.com/justjake/quickjs-emscripten).

Ship example programs: hello world, animated particles, a clickable window, a character drawing tool, a clock and a filesystem reader. Each should be editable and runnable from Code or Terminal. Keep `Run` and `Stop` visible, with errors displayed in-stage.

## Terminal: confirmed browser-only scope

The user selected the portable browser-only Terminal. Commands operate on the same IndexedDB-backed virtual files used by Files and Code. All execution stays inside the simulated computer.

| Area | Commands | Behavior |
| --- | --- | --- |
| Navigation and files | `pwd`, `ls`, `cd`, `mkdir`, `touch`, `cat`, `echo`, `cp`, `mv`, `rm` | Read and modify virtual folders/files; normalize paths against the virtual root |
| Apps and programs | `open`, `run`, `ps`, `kill` | Open files/apps, execute saved JavaScript through the Worker runtime, list and stop simulated jobs |
| Terminal controls | `help`, `clear` | Explain supported commands and syntax; clear the visible terminal |

Include quoted arguments, output redirection, command history, completion, scrollback and Ctrl+C. Publish the supported syntax explicitly and report unknown commands clearly. Keep the command parser independent from the cell renderer. Paint the prompt, output, selection and caret into the shared stage; use the hidden native input helper for typing and IME.

Code and Terminal share one program/job service so Run, Stop, `run` and `kill` have identical limits and cleanup behavior. Bound command output and scrollback. Example flow: create `/Projects/hello.js` in Code, save it, execute `run /Projects/hello.js` in Terminal, then inspect the same file with `cat`. Reloading the page retains saved files.

This version uses browser-side built-ins and the proposed QuickJS runtime. Host-shell execution, a local companion server and Node/npm compatibility are outside the selected scope.

## Proposed module boundaries

```text
computer.html                 Separate entry
computer/main.js              Shell wiring and lifecycle
computer/desktop.js           Desktop icons and Dock
computer/window-manager.js    Bounds, focus, Z order and transitions
computer/motion.js            Launch particles/bounce, Scale/Genie sampling
computer/idle.js              Warning/saver/wake state machine
computer/filesystem.js        IndexedDB and virtual paths
computer/apps/                Files, Code, Terminal, Draw, Effects, Settings
computer/runtime/             QuickJS Worker and capability messages
computer/terminal/            Command parser, built-ins, history and scrollback
```

Extract reusable cell UI primitives from the playground rather than importing its top-level app, which owns global keyboard handlers and persistence. Preserve the classic Buffer API. Only move code after tests establish equivalent behavior on the current page.

Compose into offscreen cell surfaces in memory, then one final Buffer draw. Use dirty app regions and changed DOM lines. Avoid rerasterizing unchanged windows, spawning an element per particle, uploading JSON per cell, or writing storage each frame. Use one scheduler; stop it when all content is static. Bound transition/particle work by visible cells. Measure idle, effect playback, rapid window launches and minimizing with several windows at desktop and coarse mobile sizes; no unmeasured frame-rate promise.

## Implementation order and acceptance

1. **Desktop shell:** separate entry, Dock, folders, focus/Z order, move/resize/maximize/minimize/restore, keyboard and shared-grid rendering. The same saved window restores after minimization and reload.
2. **File model:** Files app, virtual filesystem, open-by-type, unsaved editor state and import/export. File changes appear consistently in Files, Code and Terminal.
3. **Motion prototype:** immediate selection, sparks/bounce/reveal, Scale and character Genie, interruption and Reduced Motion. Verify tiny grids, overlapping windows and resizes during animation before extending it.
4. **Idle flow:** 15+10 defaults, configurable delays, warning, random effects, input consumption and exact desktop restoration.
5. **Programming:** Code editor, isolated runtime, drawing/event API, examples, Run/Stop, errors and resource cleanup. `while(true){}` must be stoppable without freezing the shell.
6. **Terminal:** browser-only built-ins and shared program/job service. Test quoting, redirection, Ctrl+C, resize, scrollback, virtual-root path handling and errors. Save a program in Code, run it from Terminal and verify its file survives reload.
7. **Integration:** persistence migrations, file quotas, focus routing, tooltip overlap, font loading, character-size changes, full-screen, pointer/touch behavior and browser checks. Stress repeated launch/minimize/restore/wake/quit cycles and verify no lost files, click-through or orphaned workers.

The final deliverable should demonstrate an actual editable/runnable program, shared files between apps, reliable window restoration and the full idle-to-saver-to-wake cycle. A screenshot-only desktop or decorative command prompt would not satisfy this plan.
