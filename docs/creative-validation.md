# Creative desktop verification

2026-11-30, local Apple M1 Max. This records the Photo Booth / 24-app / Playroom extension, not a deployment or physical webcam qualification.

## Automated checks

- `npm run verify`: **51 unit tests, production build, 251 browser checks passed**; 10 intentional skips for engine-specific touch/fullscreen/fake-camera cases. Chrome, WebKit and Firefox. Log: `/tmp/buffer-creative-verify.log`.
- Following the final centered-grid, Playroom selection and Help changes: **40 creative browser checks passed** (two intentional non-Chromium fake-camera skips) and **91 existing computer browser checks passed** (two intentional engine-specific skips). All three engines. Logs: `/tmp/buffer-creative-final-interactions.log`, `/tmp/buffer-creative-final-computer.log`.
- Final unit run: **51 passed**; final production build passed. Logs: `/tmp/buffer-creative-final-units.log`, `/tmp/buffer-creative-final-build.log`.
- The new numerical tests include independent Life oscillators, full gate truth tables, wire latency, puzzle solving/undo, actual key/door transitions, falling versus floating materials, previous-frame feedback, reactive named arithmetic, spring settling, all nine camera effects, project round-trips and late camera cancellation.
- Browser tests drive actual character controls and pointer painting, inline edits, explicit Web Audio playback, recording, project save/reopen, virtual files, bounded card scripts, permission error/cancellation and coarse typography. A Chromium fake device exercises actual video decoding, offscreen pixel sampling and real track disposal. The user's webcam was not activated.

## Production runtime

`node tests/smoke-creative.mjs` ran against the built site, using Chrome and WebKit. Each engine opened all 27 creative pieces, showed all nine Photo Booth previews, saved a real ASCII capture on the virtual disk, executed a Card World QuickJS script to `completed`, restored a session and loaded `/playroom.html` directly. Both reported zero page errors and zero visible native canvas/video/iframe/button/select UI elements. See [machine-readable results](creative-production-smoke.json).

WebKit checks are browser-engine checks, not native Safari or iPhone camera validation. Camera hardware, site permission prompts and external audio-device behavior remain browser/device dependent.

## CPU measurement

Headless production Chrome on this Mac; 15 warmups and 50 samples for each case. The bracket includes a model step, composition, DOM update and forced layout. It includes generated camera input sampling for Photo Booth. It excludes actual camera decoding, asynchronous paint/compositing, audio rendering and real device latency, so it is **not an end-to-end FPS measurement**. Windows use their ordinary initial bounds; the 4K case also exercises the larger desktop stage.

| App | 1440 × 960 / 16px median / p95 | 3840 × 2160 / 16px median / p95 | 390 × 844 / 24px median / p95 |
| --- | --- | --- | --- |
| One-line Gallery | 3.5 / 3.8 ms | 6.8 / 7.2 ms | 0.7 / 0.9 ms |
| Feedback Mirror | 1.7 / 2.1 ms | 4.8 / 5.2 ms | 0.4 / 0.5 ms |
| Wire Garden | 1.5 / 1.8 ms | 4.8 / 5.2 ms | 0.3 / 0.5 ms |
| Photo Booth effects grid | 3.0 / 4.2 ms | 6.4 / 7.0 ms | 1.0 / 1.4 ms |
| Playroom | 1.7 / 2.0 ms | 5.2 / 5.6 ms | 0.4 / 0.6 ms |

Raw samples summary/scope: [creative-benchmark.json](creative-benchmark.json). Reproduce against `vite preview` on port5181 using `node tests/benchmark-creative.mjs`; `BASE_URL` can select another origin.

## Visual evidence

`node tests/capture-creative.mjs` produced **52 valid captures**, with `errors: []` and no visible native application controls. The set includes all 27 pieces, nine camera previews, single effect, Launcher, Playroom, empty/error/menu/help states, 1440 × 960 desktop, 1024 × 768 tablet, 574 × 807 user preview, and 390 × 844 with both16px and24px characters. Sources and dimensions are in `.impeccable/review/creative-captures.json`; images are local review artifacts and ignored by Git. Generated camera images are labeled Demo; populated drawings/simulations are authored fixtures. Both builder inspection rounds covered the set; the second confirmed the centered authored grids and readable single-row sequencer voices.

The design detector ran once on changed application targets: no findings (`/tmp/buffer-creative-detect.json`). No shipping raster was added; new icons are ASCII data. Existing cursor provenance scan:11 rasters, zero missing. The incumbent palettes, typography, compact Dock and cursor remain. Existing historical snapshots in DESIGN.md and its sidecar were preserved; current capabilities are recorded in PRODUCT.md, the computer surface brief and the route guides.

Independent finish review: **ship**. A fresh reviewer inspected the52-file evidence set, the incumbent comparison and sampled persistence/media code; it returned all five contract sections with no material fixes. The scoped report is `.impeccable/review/creative-finish-review.md`. The final UI was also opened in the Codex browser: Photo Booth ready with camera off, and the standalone Playroom kept as a separate tab.

Supplemental actual preview: opening the deliverables revealed1280 × 720. Three additional captures cover Photo Booth off, its nine-effect Demo grid and Playroom at that size. The same reviewer returned **ship** for their validity, overlap, clipping and retained pinned UI; the original disposition stands. Total saved visual evidence is55 captures. The development server remains on127.0.0.1:5180; the temporary production preview was stopped after checks.
