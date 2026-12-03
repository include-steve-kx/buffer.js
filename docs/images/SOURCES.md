# Screenshot provenance

These images show this repository's own HTML character applications. They were generated on December 2, 2026 using [`tests/capture-window-headers.mjs`](../../tests/capture-window-headers.mjs). The full local capture matrix remains ignored under `.impeccable/review/window-headers-2026-12-02/`.

| Published image | Original fixture |
| --- | --- |
| `desktop.png` | `desktop.png` — overlapping desktop windows |
| `headers-restored.png` | `restored.png` — window after maximize/restore |
| `mobile.png` | `mobile.png` — narrow/coarse layout |
| `playground.png` | `index.png` — playground controls and scene |
| `playroom.png` | `playroom.png` — independent creative workspace |

Capture fixtures disable motion and idle for repeatability. They do not change the application's enabled defaults. The files are original PNG captures, without retouching; virtual files and app content are test fixtures, with no live camera frame or third-party recording.

The UI uses the bundled [IBM Plex Mono license](../../public/licenses/IBM-Plex-Mono.txt). Small vintage pointers use [Kenney's CC0 pixel assets and documented hotspots](../../public/cursors/SOURCES.md). No external reference artwork or private studio-kit asset is included in these screenshots.

`shadows.png` is the original `desktop-default.png` from `tests/capture-shadows.mjs` on December 2, 2026. Its test-fixture notebook demonstrates readable characters below a multiplying shadow with the default display effects enabled. Motion and idle are disabled for capture; no live camera or personal document is shown. The other images retain their earlier provenance.

`refined-desktop.png`, `draw-overlays.png` and `desktop-search.png` are original production captures from `tests/capture-desktop-refinement.mjs`, respectively `desktop.png`, `draw-desktop.png` and `search-desktop.png`, generated December 2, 2026. They show synthetic virtual notebook/drawing/search fixtures, enabled default display effects, and disabled motion/idle for repeatability. No personal document or live camera is shown. The five flat palette captures remain ignored local review artifacts; all other image provenance above is unchanged.

`dock-magnification.png` and `dock-icon-sources.png` are unretouched originals from `tests/capture-dock-motion.mjs`, generated on December 2, 2026 against the production preview. The former is the desktop large-hover fixture with default display effects; the latter pairs all 42 retained source designs with their runtime-derived compact artwork in the same HTML Buffer. Controlled time makes hover phases repeatable. The full 31-capture matrix remains an ignored local review artifact.

`contextual-help.png` and `help-small.png` are original, unretouched captures from `tests/capture-help.mjs`, generated on December 2, 2026 against the production build of `a182377`. They show Draw Help and narrow/high-DPR Playroom Help with the current display effects. Fresh-context test content contains no personal documents or camera media. The five-capture review set remains ignored under `.impeccable/review/contextual-help/`.

`window-scrollbars.png` and `scrollbars-small.png` are original, unretouched production captures from `tests/capture-scrollbars.mjs`, respectively `editor.png` and `narrow-clock.png`, generated December 2, 2026 against `912eb17`. The editor uses a synthetic source/output fixture; the Clock uses a coarse 24px grid and DPR 2. Default display effects remain enabled; motion and idle are disabled in fresh contexts for repeatability. No personal document, camera or audio is used. The eight-capture matrix remains ignored under `.impeccable/review/scrollbars/`.

`virus-popup-storm.png` is the original, unretouched `storm.png` production capture from `tests/capture-terminal-effects.mjs`, generated December 2, 2026 against the implementation published as `952074b`. It shows a paused synthetic popup storm at 4.2 seconds, with the default display effects enabled and motion/idle disabled in a fresh context. All popup content is generated scene text; no real browser popup, personal document, camera or audio is involved. The eight-fixture review matrix includes blue/Purple, fixed-center opening phases, the maze and a narrow grid, and remains ignored under `.impeccable/review/terminal-effects/`.

`turret-road.png` and `turret-road-small.png` are original, unretouched production captures from `tests/capture-typography.mjs`, respectively `computer-turret-road.png` and `turret-narrow.png`, generated December 2, 2026. They show Turret Road Light's fixed-cell adaptation with the default display effects enabled. Motion and idle are disabled in fresh contexts; all notebook and scene content is synthetic. The reviewed 12-capture matrix includes every family on all three routes, Extra Light, Purple and narrow layout. Fonts, modifications and licenses are documented in [`public/fonts/SOURCES.md`](../../public/fonts/SOURCES.md). No private source asset, personal file or live media appears.

`login.png` and `login-small.png` are original, unretouched production captures from `tests/capture-login.mjs`, respectively `default.png` and `narrow.png`, generated December 2, 2026 against `c71c1d9`. They show the default passwordless login and a configured-password fixture on a 390 × 844 viewport with 24px Turret Road. The password field is empty in the capture; no personal credential, document or live media is shown. Default display effects remain enabled; motion and idle are disabled in fresh contexts for capture. The full eight-capture matrix, including all requested login themes, Account settings and the highlighted wake hint, remains ignored under `.impeccable/review/login/`.

`bloom.png` and `bloom-controls.png` are original, unretouched production captures from `tests/capture-bloom.mjs`, respectively `strong.png` and `controls.png`, generated December 2, 2026 against `8024a40`. The green XYZ fixture uses an illustrative 75% glow, 6px spread and 25% threshold; the blue menu fixture uses the 25% / 2px / 50% defaults. Both retain the other display effects, use IBM Plex Mono Light and synthetic paused scene content, and disable idle/motion in fresh contexts. No personal document or live media is shown. All six originals, including off/default comparisons, paper and coarse layout, remain ignored under `.impeccable/review/bloom/`.
