# Requirements and publication progress

December 2, 2026. This page maps the accumulated buffer.js requests to the implementation and its guides. The commits below publish the existing local work in dependency order; they are new commits, not backdated development history.

## Pages and rendering boundary

| Page | Purpose |
| --- | --- |
| [`/`](../index.html) | Dynamic text, software 3D, layered drawing, sprites and a separate automata mode |
| [`/computer.html`](../computer.html) | Simulated computer with shared files, windows, applications, browser-only programs and the Playroom creative browser |
| [`/classic.html`](../classic.html) | Preserved original software 3D example |

Visible scenes, window contents, menus, tooltips, controls and selection marks are HTML character runs in the shared stage. Adjacent matching styles are grouped; unchanged lines are retained. The detached pointer uses small licensed pixel images. Hidden input/accessibility helpers support native typing and IME. Photo Booth samples camera input offscreen, and fisheye generates a static displacement lookup; neither draws visible text through canvas or WebGL.

The earlier Three.js full-screen shader lab is a separate project. Its bottom-left coordinates, glyph atlases and CRT shader pipeline are not claims about this HTML repository. Here the original buffer.js top-left X/Y convention is preserved. [Stage architecture](shared-stage.md).

Computer and standalone Playroom were consolidated on December 2, 2026. The old Playroom URL only redirects; its creative apps remain inside Computer. [Session migration and entry details](computer.md).

## Request coverage

| Requested behavior | Implemented behavior and source |
| --- | --- |
| Keep declarative character placement and optimize HTML rendering | Existing Buffer/Pixel/Shape calls remain; persistent lines, grouped styles, dirty output, safe text writes and delegated clicks. [`renderer/Buffer.js`](../renderer/Buffer.js), [API](../README.md#drawing-api) |
| More sprites; content layered above backgrounds and clicks | 47 sprites, transparent layers, opaque authored spaces, visibility, ordering and grouped undo/redo. [`src/layers.js`](../src/layers.js), [`src/sprites.js`](../src/sprites.js) |
| Early-terminal palettes | Five palettes: blue/white with greyer white, Purple (#C8BEFF / #2D216B, adjusted for contrast), green, amber and paper. [`src/themes.js`](../src/themes.js) |
| Dynamic text as the opening experience, automata as another mode | 19 effects, including eight software 3D scenes, 10 PRINT maze and Virus attack, plus a separate cellular workspace. [`src/effects.js`](../src/effects.js) |
| More 3D; XYZ axes and highlighted data in every effect | Axes and changing coordinate probes; visible globe cities; theme-derived inverted labels and measurements in every scene. [Effect guide](dynamic-effects.md) |
| Infinite-feeling automata canvas, rules, starting shapes and machines | Sparse world, 14 presets, 19 patterns, six small machine/circuit demos, custom B/S/C and rule-aware RLE import. [`src/automata.js`](../src/automata.js), [`src/machines.js`](../src/machines.js) |
| Learn from the ASCII archive and existing CA software | Bounded plain-text/CP437 imports preserve indentation and credits; source catalogs distinguish small runnable demos from huge machines. [ASCII and CA research](ascii-assets-and-ca-research.md) |
| Restore the layered menu/side-panel layout inside stage | Top menus, tool palette, inspector and movable windows are composed as characters with the scene. [Stage guide](shared-stage.md) |
| Remove distracting banners and extra menu/status rows | One menu row with floating functional status; menus, controls and tools have stage-rendered tooltips. [`computer/main.js`](../computer/main.js), [`src/ui/tooltips.js`](../src/ui/tooltips.js) |
| Clear every experiment independently; fullscreen button and shortcut | Drawing, sprites, machines, effects, click waves and clear-all actions; bottom-right fullscreen and Alt/Option+Enter. [Controls](../README.md#desktop-controls) |
| Larger default characters, separate from zoom; thinner configurable weight | 16px characters / 21px pitch by default, size 10–24px, Light 300 default with 100–700 choices; changes recalculate centered layout, picking and hover. [`src/terminal.js`](../src/terminal.js) |
| Smaller filled vintage cursor, then detach it from cells | Shared continuous 16px pointer, status-specific icons/hotspots, target-cell highlight and fullscreen support. [Sources and license](../public/cursors/SOURCES.md) |
| Reliable pan/zoom across pages | Shared wheel normalization and pointer anchoring; Effects, Draw and Graph retain per-window views. Menus/text input consume their gestures; lens conversion is shared with picking. [Navigation guide](desktop-navigation.md) |
| Choose what Draw (B) paints | Controls → Drawing → Brush character; T types text and S selects sprite/pattern stamping. Computer Draw has its own document controls. [Brush controls](../README.md#desktop-controls) |
| Independent simulated computer, folders and compact Dock | Files/folders, searchable Launcher, captioned compact Dock with hover magnification; windows can extend beneath it. [`computer/main.js`](../computer/main.js), [computer guide](computer.md) |
| Selection, sparks, bounce, opening, closing, minimize and maximize | Character-composed transitions, reversible Scale/Genie, centered close collapse, focus and restore. Only the app's Animation setting controls movement; OS Reduce Motion is ignored. [`computer/window-manager.js`](../computer/window-manager.js), [motion policy](../DESIGN.md#motion-policy) |
| Login and shared account settings | Narrow expanding/collapsing login over screensavers on startup and wake; admin defaults to no password and hides that field. Settings changes username/password, each password field has Show/Hide, and the wake hint is highlighted at bottom center. [Account guide](login.md) |
| Idle dimming, configurable warning and random screensaver | 60-second idle delay and 10-second countdown by default; wake input is consumed before app routing. [`computer/idle.js`](../computer/idle.js) |
| Write/run JavaScript and use an inline terminal | Bounded QuickJS Workers, editable code, virtual files and browser-only shell. Terminal prompt/output/caret share the stage; no visible separate textbox. [Program and command API](computer.md) |
| Utilities, top-right calendar/clock and Launcher | Calculator, Graph, Calendar, Notebook, Music and Clock, with a calendar popover; curated radio, station search, HTTPS media and local audio. [Apps and sources](computer-app-research.md) |
| ASCII Photo Booth with an effect grid | Nine live character effects, adjustments, captures and explicit camera lifecycle; no RGB camera preview in the visible UI. [`computer/photo-booth.js`](../computer/photo-booth.js) |
| Implement all 24 proposed creative apps | Each is an individual Launcher app with editable state, controls and project files. [Complete app/feature table](creative-apps.md#the-24-requested-apps) |
| Aesthetic Computer inspiration and bonus experience outside Launcher | Playroom inside Computer opens all pieces plus Glyph Pads, Gesture Tape and Prompt Sketch; these adapt interaction ideas using native character models. [Creative guide](creative-apps.md) |
| LED texture, scanlines, fisheye and vignette | Repeating RGB emitters, physical-pixel mask pitches, shared quantized lens/picking transform and a master bypass. [Display implementation](display-effects.md) |
| Bloom as a shared display effect | Colored glow with Enable, Strength, physical-pixel Spread and Brightness threshold controls; original HTML source/picking and other saved effects remain intact. [Bloom controls](display-effects.md#bloom-controls), [verification and measured costs](bloom-validation.md) |
| Adopt the live Playroom settings across pages | Shared blue/white, 16px Light, motion/genie/idle profile; LED 12%/5px, scanlines 8%/8px, vignette 30%, fisheye 8%, all on. Old automatic sessions migrate once while authored work survives. [`src/preferences.js`](../src/preferences.js) |
| Fix menu hover/descendant switching everywhere | Live menu models own hit testing; stale generations cannot activate actions. Root opening cancels captured gestures. [Root causes and checks](menu-display-validation.md) |
| Reduce cursor lag with fisheye | Transform-based pointer placement removes avoidable layout writes; lens maps are reused. Measurements distinguish layout savings from physical latency. [Pointer evidence](menu-display-validation.md#pointer-performance-evidence) |
| Shadows and larger top-menu click targets | Destination-composed, distance-fading shadows surround every edge, preserve underlying characters and respect window order; 4px vertical padding enlarges the actual menu hit region. [Shadow revision](window-shadows.md). [Details](desktop-navigation.md#menu-targets-and-window-shadows) |
| Multiple font families and family-aware weights | Shared transactional typography, Plex/Iosevka/Turret Road, matched symbol metrics, retained documents/views/window preferences, safe loading and saved settings. [Typography and benchmarks](typography.md) |
| Hover-only x/-/+/= controls and centered window names | Momentary controls do not retain inverted focus colors; captions center against the full frame and use a second header line when needed. Settings' duplicate minimize ID is fixed. [Header guide](window-headers.md) |

## References and remaining boundaries

The research guides retain primary links to Andreas Gysin's play.core, the TEXTFILES archive, Golly/LifeViewer and other CA tools, Rendell's Life machine, Aesthetic Computer, Orca, Decker, Hydra, Sandspiel, Bitsy, PuzzleScript and related experiments. These are architectural and interaction references; this project does not claim compatibility with their engines, languages or cartridges. See [rendering notes](../README.md#performance-and-validation), [CA research](ascii-assets-and-ca-research.md) and [creative reference map](computer-app-research.md#creative-computing-reference-map).

Huge computers, Tetris/Pac-Man-style constructions and arbitrary downloaded CA rule tables are not bundled working machines. HashLife/Macrocell and a worker-based large-world backend remain proposed. Existing sparse simulations and creative apps have documented resource caps. Wide Unicode layout, externally uploaded fonts, an HTML video editor and arbitrary 3D-model import are not implemented features. The shipped 3D examples use predefined software geometry; custom models would require an explicit loading/rasterization API.

## Focused checks and full validation

For feature changes, follow the [focused testing policy](testing.md) and select
only the affected files/cases. The commands below are the opt-in full regression,
not the default feature workflow.

```sh
npm ci
npx playwright install firefox webkit
npm run verify:all
```

Chrome tests use an installed Google Chrome. Unit tests cover independent rule/numerical fixtures, document validation, camera transforms, menus and lifecycle. Browser tests drive all three pages in Chrome, Playwright WebKit and Firefox. Engine tests do not establish native Safari, physical touch/camera or input-to-photon qualification. Historical benchmark JSON files retain their original settings and measurement dates; they are not new performance promises.

Representative fixture images are in [images/](images/SOURCES.md). Full capture matrices and local finish reviews remain ignored artifacts under `.impeccable/review/`; the checked-in capture scripts reproduce them. [Publication checks](publication-validation.md), [Validation overview](validation.md), [creative checks](creative-validation.md), [display checks](display-validation.md), [latest window checks](window-headers.md).

## Published commit sequence

| Step | Commit | Change |
| --- | --- | --- |
| 1 | [`6bb7be6`](https://github.com/include-steve-kx/buffer.js/commit/6bb7be6) | Optimize batched HTML character rendering |
| 2 | [`8ba95b7`](https://github.com/include-steve-kx/buffer.js/commit/8ba95b7c4c4e3d78f1f0b0412d1a0e9227c8088c) | Add layered graphics, sprites and themes |
| 3 | [`14faf57`](https://github.com/include-steve-kx/buffer.js/commit/14faf57a66dd763b5559bcd3633665950dd7e5e5) | Add automata, machine patterns and ASCII imports |
| 4 | [`e45f78c`](https://github.com/include-steve-kx/buffer.js/commit/e45f78cd2b272a754d674c2eac80a117f17626c5) | Add annotated text and software 3D effects |
| 5 | [`37641fb`](https://github.com/include-steve-kx/buffer.js/commit/37641fb32a4d7e500da02e243452afb169b1c26d) | Expose terminal and display presentation APIs |
| 6 | [`47f3363`](https://github.com/include-steve-kx/buffer.js/commit/47f3363fd8c86249c757b40fa293cde6dc3825f9) | Add shared character controls and live menus |
| 7 | [`91be184`](https://github.com/include-steve-kx/buffer.js/commit/91be18498165396597920a4ed9b300a160845494) | Add browser computer storage and runtime |
| 8 | [`c9dbd35`](https://github.com/include-steve-kx/buffer.js/commit/c9dbd35d7580a5bddfbabe234a89bce738c55b66) | Add utility apps, media and ASCII Photo Booth |
| 9 | [`2f2fb1d`](https://github.com/include-steve-kx/buffer.js/commit/2f2fb1ddce4c91576bef4907f4fa04bad6bbcefe) | Add editable creative simulation models |
| 10 | [`057cb52`](https://github.com/include-steve-kx/buffer.js/commit/057cb5220ca7ce1779c7de71569f6159c4eba24a) | Add interactive creative apps and Playroom |
| 11 | [`e88c7ea`](https://github.com/include-steve-kx/buffer.js/commit/e88c7ea18bd0df309e7b7236518720c84c83a9bb) | Publish the shared-grid HTML playground |
| 12 | [`e9d619b`](https://github.com/include-steve-kx/buffer.js/commit/e9d619b59fe58d5c6c07ea1f08ab14f8275be197) | Publish the simulated computer and Playroom |
| 13 | [`305a838`](https://github.com/include-steve-kx/buffer.js/commit/305a8383f9041caba5670e5398d3d0ea88c2e7fa) | Center titles and fix window control focus |
| 14 | This documentation step | Requirements map, guides, research, screenshots and publication checks |

## Follow-up: multiplying shadows

| Step | Commit | Change |
| --- | --- | --- |
| 15 | [`8df2c67`](https://github.com/include-steve-kx/buffer.js/commit/8df2c67fa43da16114ac90dbd5df270a256ae92a) | Semi-transparent shadows preserve characters, stack colors and avoid covered-cell work |
| 16 | Shadow documentation revision | [Measured cost, reproduction and verification](window-shadows.md) |

The later [desktop refinement](desktop-refinement.md) supersedes the captionless Dock, bottom/right-only shadow and Draw toolbar layout, and adds date/Search controls.

## Follow-up: surrounding shadows and desktop controls

| Step | Commit | Change |
| --- | --- | --- |
| 17 | [`0f19429`](https://github.com/include-steve-kx/buffer.js/commit/0f194291871b01a881d50e64d4e7f4e4b7a6608f) | All-around distance-fading shadows, aspect correction and bright callouts outside halos |
| 18 | [`8bc7a09`](https://github.com/include-steve-kx/buffer.js/commit/8bc7a09e27ec8c2097435e51bc8f17e27ddc4a0f) | Captioned Dock, Draw overlays/help, dated clock and app/file Search |
| 19 | Desktop-refinement documentation revision | Screenshots, current guides, scoped reviews and measured costs |

## Follow-up: computed Dock magnification

| Step | Commit | Change |
| --- | --- | --- |
| 20 | [`3f4a6e2`](https://github.com/include-steve-kx/buffer.js/commit/3f4a6e28ebbc6a4617229c38e1d85833589f16a5) | One large source per app, computed compact/intermediate icons, reversible hover and fixed captions/targets |
| 21 | Dock-motion documentation revision | [Rendering, browser results, captures and measured cost](dock-motion.md) |

## Follow-up: contextual Help and quiet canvases

| Step | Commit | Change |
| --- | --- | --- |
| 22 | [`a182377`](https://github.com/include-steve-kx/buffer.js/commit/a18237709396afd175acb753274e883fe15d7cfd) | Top-menu app/interface Help, scrollable stage text, Draw button removal and shared button-only hover hints |
| 23 | Contextual-Help documentation revision | [Behavior, root cause, screenshots and verification](contextual-help.md) |

## Follow-up: window scrollbars

| Step | Commit | Change |
| --- | --- | --- |
| 24 | [`5e7ba9d`](https://github.com/include-steve-kx/buffer.js/commit/5e7ba9d6fd076dd2997cb46a032b9adc65cdd42e) | Shared-stage scrollbars, proportional thumbs, input routing, editor viewports, anchored Terminal history and scrolling catalogs |
| 25 | [`4cec7d8`](https://github.com/include-steve-kx/buffer.js/commit/4cec7d8879854c582f4a7ad30b3b2368aa0c1b95) | Preserve compact Draw/Effects controls and add production-compatible browser checks |
| 26 | [`912eb17`](https://github.com/include-steve-kx/buffer.js/commit/912eb17ca02d5f2e2a4fc8a2e348e1bdce7c9be0) | Keep captured scrollbars active for idle and tooltip handling |
| 27 | Scrollbar documentation revision | [Controls, research, screenshots and validation](scrollbars.md) |

## Follow-up: Purple palette

| Step | Commit | Change |
| --- | --- | --- |
| 28 | Purple palette revision | Rename Purple / pink to Purple, improve text contrast and retain all nine semantic color roles. Preserve saved `orchid` theme IDs. |

## Follow-up: maze and simulated virus screensavers

| Step | Commit | Change |
| --- | --- | --- |
| 29 | [`952074b`](https://github.com/include-steve-kx/buffer.js/commit/952074b) | Add deterministic scrolling 10 PRINT and bounded popup storm, shared window shadows, fixed-center expansion and selected-effect screensaver previews. |
| 30 | Terminal-effects documentation revision | Document selection, animation, rendering boundaries and production verification. |

The effect implementation passes 99 unit checks, the production build and 39 focused production browser checks across Chrome, WebKit and Firefox. Eight original production captures cover the new scenes, opening phases and narrow layout; one is published with [provenance](images/SOURCES.md). [Behavior and reproduction](dynamic-effects.md#maze-and-popup-storm).

## Follow-up: shared font families

| Step | Commit | Change |
| --- | --- | --- |
| 31 | [`f8e1ba1`](https://github.com/include-steve-kx/buffer.js/commit/f8e1ba1) | Curated font profiles, compact Iosevka subsets, six Turret Road grid weights, matching symbol supplements, licenses and hashed coverage/advance manifests. IBM VGA is removed. |
| 32 | [`d3cfcb0`](https://github.com/include-steve-kx/buffer.js/commit/d3cfcb0) | Shared asynchronous loading/measurement, selectors on all pages, persistence, IME/selection handling, preferred window bounds and exact style-run placement. |
| 33 | Typography documentation revision | Interface/API guide, original captures, benchmark baselines/results and regression evidence. |

The typography implementation passes 107 unit checks, the production build and a clean final 36-case font matrix across Chrome, WebKit and Firefox. Broader-run failures and their successful scoped rechecks are retained in the [verification report](typography.md#verification), alongside before/after measurements and 12 reviewed original captures. The system default Computer fixture remains at a 2.9ms CPU/DOM/layout median; font switches and ordinary rendering reuse cached metrics.

## Follow-up: screensaver login and account settings

| Step | Commit | Change |
| --- | --- | --- |
| 34 | [`b9e29ee`](https://github.com/include-steve-kx/buffer.js/commit/b9e29ee) | Shared local account record, asynchronous salted verifiers and independent persistence/failure tests. |
| 35 | [`c71c1d9`](https://github.com/include-steve-kx/buffer.js/commit/c71c1d9) | Narrow character-grid login over startup/wake screensavers, equal form spacing, highlighted wake hint, conditional password row, Show/Hide and shared Account settings. UI tests and tooling sign in through the actual interface. |
| 36 | Login documentation revision | Account controls, lifecycle/storage limits, original captures and complete verification evidence. |

114 unit tests and the production build pass. The final focused 42-case production check passes across Chrome, WebKit and Firefox. The broader 513-case run and its three older WebKit fixture failures, plus the successful scoped rerun after timing adjustments, are recorded in the [login verification report](login.md#reproduce-verification).

## Follow-up: shared display bloom

| Step | Commit | Change |
| --- | --- | --- |
| 37 | [`a7a4ac7`](https://github.com/include-steve-kx/buffer.js/commit/a7a4ac7) | Bright-pass/blur/add display bloom, shared controls, physical spread, validation, map reuse and bypass. |
| 38 | [`91c1903`](https://github.com/include-steve-kx/buffer.js/commit/91c1903) | Reachable compact cascades with Back, colored/pixel/DPR bloom checks and saved-profile coverage. |
| 39 | [`8024a40`](https://github.com/include-steve-kx/buffer.js/commit/8024a40) | Preserve dark base colors in the final composite, with a dedicated pixel regression and native pointer-delivery synchronization. |
| 40 | Bloom documentation revision | Controls, original production screenshots, source/verification details and nine benchmark cases. |

117 unit tests and the production build pass, with 21 final bloom browser checks and a separate clean 15-case menu matrix across Chrome, WebKit and Firefox. The [verification report](bloom-validation.md) records broader-run scope, resolved fixture/visual findings and CPU/callback measurements without claiming GPU timings or display FPS.

## Follow-up: virtual filesystem on the WebGL branch

| Commit | Change |
| --- | --- |
| [`83635a3`](https://github.com/include-steve-kx/buffer.js/commit/83635a3) | Transactional disk, stable identities, safe tree operations, recoverable Trash and checked file history. |
| [`632cd8b`](https://github.com/include-steve-kx/buffer.js/commit/632cd8b) | Shared Save/Open dialogs, folder chooser, Files actions and clipboard, Trash app, all document integrations, tab/destination conflict protection and focused regressions. |
| [`b34e6ba`](https://github.com/include-steve-kx/buffer.js/commit/b34e6ba) | Keep filter prompts readable with the default display effects, using existing theme ink. |

[Research, feature guide and exact validation](virtual-filesystem.md). These changes remain on `codex/webgl-renderer`; the original HTML checkout and port 5180 were preserved.

## Follow-up: fresh documents and a real Desktop

| Commit | Change |
| --- | --- |
| [`137561d`](https://github.com/include-steve-kx/buffer.js/commit/137561d) | Schema-3 Desktop directory, file-backed shortcuts, timestamped Trash collisions and creation/conflict metadata. |
| [`6937821`](https://github.com/include-steve-kx/buffer.js/commit/6937821) | Fresh app drafts, filesystem-driven Desktop icons and explicit conflict popups. |
| [`02d51b6`](https://github.com/include-steve-kx/buffer.js/commit/02d51b6) | Keep host creation metadata outside creative project validation. |
| [`a5295ad`](https://github.com/include-steve-kx/buffer.js/commit/a5295ad) | Preserve shortcuts through rename/duplication, unique interaction IDs and creative draft reload regression coverage. |

[Native Trash research, behaviors, production captures and scoped verification](virtual-filesystem.md#fresh-documents-real-desktop-and-conflict-follow-up--2026-12-03). The existing HTML checkout and server remain separate.
