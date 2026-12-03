# Publication validation

December 2, 2026. The publication branch is `codex/html-desktop`, based on `cc06b71a9073ff718e7c7016b18cc83cd7e274c7`. The [requirements map](requirements-and-progress.md) links the feature commits in order. The repository's default branch is not changed by this publication.

Checks run against isolated archives of the actual commits, rather than the live working tree. Archives omit unrelated existing videos and Finder metadata. Dependencies were installed using the committed lockfile (`npm ci --no-audit --no-fund`) and reused unchanged between later snapshots; later package changes affect scripts only. Browser verification uses a separate Vite server on port 5182, with server reuse disabled. The user's existing port-5180 development session is left running.

## Milestone checks

| Committed milestone | Checks completed |
| --- | --- |
| Renderer foundation `6bb7be6` | Classic declarative API smoke against staged Git blobs |
| Core/display API `37641fb` | Fresh dependency install and 28 core/display tests |
| Shared UI/menus `47f3363` | Eight live-menu model tests |
| Computer/utility models `c9dbd35` | 14 filesystem, shell, idle, window, drawing and utility tests |
| Creative models `2f2fb1d` | 13 simulation, document, media and bounded-expression tests |
| Integrated playground `e88c7ea` | 70 unit tests and production build |
| Integrated computer `e9d619b` | 70 unit tests, three-entry production build and 13 Chrome menu/navigation checks |
| Final source `305a838` | 70 unit tests and three-entry production build; browser result recorded below |

The complete final-source suite passed **325 browser checks**, with **14 intentional browser-specific skips**, across installed Chrome, Playwright WebKit and Firefox (339 scheduled checks, approximately 5.2 minutes). There were no failures. Skips cover capabilities such as browser-specific fullscreen, touch emulation, live DPR/performance counters and Chromium fake-camera support. The final source snapshot is `305a8383f9041caba5670e5398d3d0ea88c2e7fa`; the subsequent publication commit changes documentation and project metadata only.

Historical benchmark files remain measurements of their original fixtures, with their documented exclusions. No fresh FPS, physical input-to-photon or 4K hardware claim is made by this publication. Playwright WebKit is engine coverage, not native Safari qualification; fake-camera and synthetic touch tests do not qualify a physical camera or touch device.

## Publication hygiene

The feature commits exclude the user's pre-existing video deletions/conversions and `.DS_Store` changes. Generated builds, dependencies, browser reports and `.impeccable/review/` remain ignored. Private `.studio/` and `.agents/skills/` sources are not included. Project-owned DESIGN/PRODUCT notes and small design metadata remain with the app.

Published screenshots are selected original test-fixture captures with [provenance](images/SOURCES.md). Local Markdown file links resolve within the repository. Historical links to ignored review artifacts are labeled as local artifacts instead of being presented as working GitHub links. Source, documentation and harness paths were checked for common credential patterns and absolute home-directory paths. Existing third-party license text is preserved, including the cursor pack's original whitespace.

Capture/benchmark harnesses import Playwright through the declared `@playwright/test` dependency. Audio streams remain external links; no third-party recording is copied into the repository. See the [music source review](computer-app-research.md#music-sources-and-implementation).

## Shadow follow-up

Source `8df2c67fa43da16114ac90dbd5df270a256ae92a` replaces opaque ink shadows with cached multiplying cell colors. Verification passed 72 unit tests, the production build and 328 browser checks / 14 intentional skips. The final portable color fixture additionally passed against the built app in all three engines. Ten current original captures were inspected; [shadow behavior, evidence and benchmark exclusions](window-shadows.md) record the change. This follow-up adds the implementation and evidence as two further commits on the same branch.

## Surrounding-shadow and desktop refinement

The next source commits, `0f19429` and `8bc7a09`, add the all-around halo, Dock captions, Draw overlays, dated clock and Search. The isolated shadow commit passes 72 unit tests and a production build; the integrated source commit passes 76 unit tests and the build. Final verification passed 346 browser checks / 14 intentional skips, plus 27 focused production checks across Chrome, WebKit and Firefox. Fourteen original production captures received an independent scoped visual review with no material findings. [Current report, costs and resolved findings](desktop-refinement.md).

## Computed Dock magnification

Source `3f4a6e28ebbc6a4617229c38e1d85833589f16a5` retains all 42 large icons and derives the other sizes at runtime. Its isolated committed checkout passes 80 unit tests and the production build. Of 378 scheduled browser cases, 361 passed initially and 14 were intentionally skipped. Three WebKit menu cases passed three subsequent clean repeats and also passed against the previous/current production builds, completing the 364 runnable cases with that initial intermittence recorded. Eighteen focused Dock production checks passed across all three engines, plus the three current production menu paths. [Exact scope, screenshots, detector findings and before/after CPU costs](dock-motion.md).

## Contextual Help and quiet canvases

Source `a18237709396afd175acb753274e883fe15d7cfd` adds app/interface Help and restricts hover help to explicit buttons. Its isolated committed checkout passes 85 unit tests and the production build; the bundles match the reviewed production preview. Thirty-six focused production checks pass across Chrome, WebKit and Firefox. The full matrix schedules 396 cases: 379 initial passes, 14 intentional skips and three WebKit scene-click/Dock-timing failures that pass three subsequent repeats per case against both previous/current production builds. This completes all 382 runnable cases with that intermittence recorded. Five original captures were inspected. [Behavior, root cause, evidence and limits](contextual-help.md).
