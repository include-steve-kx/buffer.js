# Shared stage fonts

Choose **View > Font** on the playground, Computer or Playroom. The playground's **Display settings** and the computer's **Settings > Appearance** expose the same selection. The weight list contains only genuine weights for the selected family. Family, size and weight persist with each interface's existing settings/project; they remain independent of scene zoom.

| Selection | Weights | Cell at 16px | Default weight |
| --- | --- | --- | --- |
| IBM Plex Mono | 100–700 | 9.6 × 21px | Light 300 |
| Iosevka Fixed | 100–700 | 8 × 20px | Light 300 |
| Turret Road | 200, 300, 400, 500, 700, 800 | 10.24 × 20px | Light 300 |
| VT323 | 400 | 6.4 × 16px | Regular 400 |
| Source Code Pro | 200–900 | 9.6 × 20px | Light 300 |
| DejaVu Sans Mono | 400, 700 | ≈9.633 × 19px | Regular 400 |
| Liberation Mono | 400, 700 | ≈9.602 × 18px | Regular 400 |
| Hack | 400, 700 | ≈9.633 × 19px | Regular 400 |
| Victor Mono / Italic | 100–700 | 9.6 × 22px | Light 300 |
| Fantasque Sans Mono | 400, 700 | ≈8.281 × 17px | Regular 400 |
| JetBrains Mono | 100–800 | 9.6 × 21px | Light 300 |
| Inconsolata | 200–900 | 8 × 17px | Light 300 |

The system default remains IBM Plex Mono Light at 16px. A family change retains the active weight when supported; otherwise it selects that family's default. Explicit unsupported weights reject without changing the active font. Reset typography on the playground restores family, size and weight together.

Turret Road replaces the initially proposed IBM VGA font. Its upstream design is proportional, so this project ships a renamed fixed-cell adaptation: outlines are centered in a 0.64em advance, and the widest letters are fitted horizontally. Stroke weights are real upstream faces. Typography is prepared as a font asset, with no per-character HTML boxes, glyph images or runtime font stretching. Small Iosevka-derived supplements give Plex and Road the interface's missing symbols at matching advances. [Sources, exact modifications and licenses](../public/fonts/SOURCES.md).

![Turret Road Light in the shared HTML desktop](images/turret-road.png)

## Loading and layout

`src/fonts.js` combines the original profiles with generated `src/terminal-fonts.js` and owns the stable IDs, file paths, available weights and line-spacing rules. `src/typography.js` loads the selected face/supplement and validates their combined spacing using hidden DOM probes. `TerminalScreen.setTypography()` owns the shared transaction on the playground and Computer (including the Playroom app):

1. Validate the requested family, size and weight. Concurrent requests merge desired fields while the visible configuration remains unchanged.
2. Load only the needed files using `FontFace.load()`. Cache successful faces per document; remove failed load entries so retry works.
3. Measure the complete terminal repertoire and verify equal advances. Cache metrics by family/size/weight. This does not run during ordinary rendering.
4. Wait for active IME composition to finish. A request serial prevents older loads from replacing newer settings; disposal prevents late commits and releases composition waiters.
5. Cancel captured canvas/scrollbar gestures, close menus and clear hover tips. Commit the font, dimensions, centered margins, cell aspect and picking together. Reflow windows/scrollbars and recalculate the last stationary pointer through the current lens mapping. Repaint control regions before the request resolves, so another action cannot use the previous layout.
6. Persist the successful settings. A failed selection keeps the last committed family, size, weight and geometry and allows another attempt.

Authored layers, automata, documents, selection, undo data and world-camera positions remain model data. Font switching changes presentation and visible cell counts. Windows keep preferred cell bounds through temporary shrinking; deliberate moves/resizes replace that preference. Maximized/minimized windows and restored session bounds use the same rule. This prevents repeated font or viewport changes from permanently shrinking a window.

Old saves without a font ID use Plex. Unknown saved font IDs also fall back safely while retaining content. The temporary `ibm-vga` ID migrates to Turret Road Light. Explicit JSON imports validate unknown IDs/unsupported weights before model mutation. A valid project whose font file cannot load retains its imported data and the current usable font, with an in-stage recovery message.

## Measured text placement

The original 100-character M probe is retained for cell pitch. A shorter probe exposed a rounding case: 9.6px became 9.600097px and dropped one cell at an exactly divisible screen width. The per-glyph checks use independent intrinsic-width probes, so a proportional or mismatched fallback face cannot pass merely because its parent expands to the widest glyph.

Browser inline-block rounding also accumulated more than a pixel across many differently styled cells. Terminal hosts now give `Buffer` their measured pitch. Each grouped style run starts at its explicit logical X position and spans to its next cell boundary. The renderer still groups adjacent styles, retains unchanged lines and uses the same element count. Classic Buffer users that do not supply a pitch retain normal inline flow.

The validated repertoire includes printable ASCII, CP437 artwork and additional interface arrows, blocks and symbols. Arbitrary Unicode, emoji, full-width text and combining sequences retain the existing model's limits; this change does not introduce a Unicode terminal-width engine.

## API

```js
await screen.setTypography({ font: "turret-road", size: 16, weight: 300 });
await screen.setCharacterSize(20);
await screen.setFontWeight(200);

screen.typography;       // { font, size, weight }: committed configuration
screen.typographyReady;  // latest request's completion
screen.typographyStatus; // loading/recovery text
screen.typographyStats;  // per-document loads, measurements and commits
screen.fonts;            // readonly available profiles
```

Use `bufferDesktop.setFont(id)` / `setTypography(...)` on the playground, and `bufferComputer.setSetting("font", id)` / `setSetting("fontWeight", n)` on Computer or Playroom. Size/weight setters and project import return promises; await them before reading resulting grid geometry. A superseded/disposed request resolves to `null`. Invalid explicit requests and failed font selections reject; UI actions display their errors in stage. Existing synchronous Buffer/Pixel/Shape drawing calls remain unchanged.

## Terminal-font extension

The article-inspired catalog adds nine families and a separate Victor Mono Italic profile, for 13 selections total. New faces retain native letterforms and family-specific cell proportions; matching Iosevka-derived supplements cover the supported interface symbols. No runtime stretching or per-character DOM wrapper is added. Families without Light fall back to genuine Regular; Source Code Pro and Inconsolata also expose Black (900). The selected weight is retained when supported. [Pinned sources, preparation and licensing](../public/fonts/TERMINAL-SOURCES.md).

All font assets now total 1,923,108 bytes across 127 files. They are lazy-loaded; the unchanged default Plex Light pair remains 53,580 bytes. New default pairs range from 19,992 to 52,500 bytes. This extension adds catalog choices without changing the steady-render path. A narrower face creates more visible cells at the same character size and may increase the workload. No new performance benchmark was requested or run.

Focused extension checks validate hashes and complete terminal advances for every asset, genuine weights and safe restoration. The new browser cases cover both current interfaces, all 47 added primary faces, measured styled-run alignment, picking, centered margins, content/view preservation, menu selection, persistence and compact layouts at the character-size limits. These results are separate from the historical original-system measurements below. All three focused unit checks, four production Chrome browser cases and two WebKit font-metric cases passed. Both engines loaded every added face with aligned style runs. VT323 and Victor Mono Italic desktop captures were visually inspected with the default display treatment. This is not native Safari or Firefox qualification.

## Original-system performance

Production build, installed headless Chrome on the Apple M1 Max, DPR 1, fresh context for each route/viewport. Twelve warmups and 100 samples per fixture. Timings include CPU composition, DOM updates and forced layout; they exclude painting, presentation, input-to-photon latency and refresh-rate claims. Display effects, idle and motion are disabled in these fixtures. The playground is a frozen XYZ scene; desktop Effects clocks advance by 1/60 second per sample.

At 1440 × 960 / 16px, median / p95 milliseconds:

| Interface | Earlier Plex | New Plex | Iosevka Fixed | Turret Road |
| --- | ---: | ---: | ---: | ---: |
| Playground | 2.4 / 2.6 | 2.3 / 2.6 | 2.9 / 3.2 | 2.2 / 2.4 |
| Computer | 2.9 / 3.5 | 2.9 / 3.7 | 3.4 / 4.1 | 2.7 / 3.4 |
| Playroom | 2.8 / 3.5 | 2.9 / 3.6 | 3.4 / 4.1 | 2.6 / 3.1 |

Plex's default grid remains 150 × 45. Iosevka produces 180 × 47 cells; Road produces 140 × 47. Their different visible cell counts and window fits are part of the workload, not an isolated comparison of font rasterizers. The small Plex differences are within normal timing noise; these runs do not establish a general speedup.

At 390 × 844 / 24px, new medians range from 0.3–0.5ms and p95 from 0.5–0.8ms. This is a narrow viewport on the same Mac, not mobile hardware. First alternate-family selections took 10.3–30.9ms in this local-preview sample, including file preparation, the synchronized control repaint and an animation-frame wait. Ten subsequent family switches per fixture had median CPU/DOM/layout costs of 3.3–12.7ms, including the API's control repaint plus the harness's explicit render/layout. Every measured steady-render and warm-switch fixture performed zero new glyph measurements. Repeated unchanged selections also perform no new loads, commits or HTML line writes.

Only the chosen weight/supplement loads. The original three-family assets total 677,340 bytes across 33 files; the default Light Plex pair is about 53KB, Iosevka Light about 29KB and Road Light about 15KB. Other weights stay unloaded until selected. [Baseline results](typography-baseline.json), [current results](typography-benchmark.json), [asset manifest](../public/fonts/manifest.json).

To reproduce, build and start a Vite production preview on port 5183, then run `node tests/benchmark-typography.mjs`. `FONT_URL`, `FONT_LABEL` and `FONT_OUTPUT` select the server and output. The baseline was measured before the font-system/positioning changes at `7c71d0b`; its original timings and method are retained. Source/validation captures use `FONT_URL=http://127.0.0.1:5183 node tests/capture-typography.mjs` and remain under ignored `.impeccable/review/typography/`.

## Original-system verification

Implementation revision `d3cfcb0` passes 107 unit tests, the three-entry production build and the final 36-case font browser matrix across Chrome, WebKit and Firefox. Those font checks exercise every offered primary face and all three interfaces. A zero-sized host fixture additionally verifies that lens/font readiness can resolve before a visible layout exists and that disposal cannot commit a late font.

The unit suite checks asset integrity, coverage/advances across every face, strict settings and safe restoration, delayed/out-of-order loads, retries, unchanged requests, disposal/composition gates and preferred window bounds. Focused production browser cases cover all three pages, all 20 primary faces, UI selectors, geometry/picking, failed loads, imported data, rapid changes, IME selection/focus, Extra Bold reload, narrow/fractional layouts, persistence and zero repeated font work.

Twelve original production captures cover every family on every route, Road Extra Light, Purple and a narrow 24px grid. They were visually inspected with the default display effects enabled; capture fixtures disable motion/idle and use synthetic content. Engine tests are Chrome, Playwright WebKit and Firefox; they do not qualify native Safari, physical touch/IME or hardware display latency.

A broader 480-case production run recorded 460 passes, 14 intentional engine/capability skips and six failures. Three failures came from outdated menu-test lookups; the helper now uses current labels and waits for presented layout. That run also exposed a genuine zero-size bootstrap promise cycle, now fixed with a dedicated fixture. The affected menu, Help and preference cases passed in the subsequent focused run. That 57-case run had 56 passes and one WebKit font-selector click miss; the selector then passed five isolated repeats and the final complete 36-case font matrix. These recorded input-timing limits are retained alongside the successful scoped rechecks.
