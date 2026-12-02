# Photo Booth and Playroom

Implemented 2026-11-30; consolidated into one computer page on 2026-12-02. Start `npm run dev`, then open [Computer](http://127.0.0.1:5180/computer.html).

The Launcher contains **38 apps**: the earlier 13, Photo Booth and the 24 requested experiments. Playroom is a creative browser app inside Computer, available through its desktop icon and Computer menu. Its browser lists the 24 experiments plus three additional pieces. Playroom and the three bonus pieces deliberately do not appear in Launcher. The registry has 42 apps altogether; the Dock retains its original seven pins and adds running apps temporarily. The old `/playroom.html` URL redirects to Computer with Playroom open, sharing one saved desktop. [Migration details](computer.md).

Every visible app, preview, drawing, menu and control is composed into the same HTML character `#stage`. The existing detached image pointer remains the only visible exception. There are no visible video, canvas, iframe or native form controls. All character colors come from the existing theme.

## Photo Booth

Open **Launcher > Photo Booth**. **Camera** requests video only after a click; it never requests a microphone. **Demo** uses a generated test portrait without requesting any device permission. No frames are uploaded.

**Effects** opens a live preview grid: Normal, Negative, Kaleido, Stretch, Pinch, Twirl, Edges, Poster and Ghost. Wide windows show nine previews together, like Photo Booth; smaller windows adapt to two or one columns with pages. Click a preview or its name to return to the main view. **Adjust** controls camera mirroring, exposure and contrast. The rendered picture uses a luminance character ramp and the active theme's foreground, rather than camera RGB colors.

**Capture** saves the selected ASCII picture as `/Home/Photo N.asc` (or at the virtual root if Home has been removed). **Open photo** opens it in Notebook. The most recent six file references remain in the session; older files remain on disk. Stopping the camera retains the last processed frame for capture. Photos are text, not RGB images or video recordings.

The input path uses a detached video and a detached 2D sampling canvas (128 pixels wide; height follows the source aspect, capped at 128) **only to sample incoming camera pixels**. Neither enters the DOM. New-frame callbacks avoid processing unchanged video frames when supported. CPU luminance processing is capped at 10 samples/second, and each preview samples that shared small field. Output dimensions account for the actual character aspect ratio. Camera permission failures, no device, an ignored permission prompt and cancellation have explicit recovery controls. A stream returned after cancellation is stopped immediately. Closing, minimizing, hiding the page or entering idle mode releases real camera tracks; restoration requires a fresh Camera click. Reload never activates it.

## The 24 requested apps

These are native, useful initial versions with retained editable state. They do not embed or claim compatibility with the external engines that inspired them.

| App | Working interaction |
| --- | --- |
| Glyph Orchestra | Paint an eight-voice, 16-step note grid; Play/Pause, tempo choices, synthesized notes and playhead highlights. |
| Recursive Desktop | Choose another live application window or a clock; drag the inner frame, set recursion depth and freeze a sampled view. |
| Living Notebook | Named arithmetic assignments recompute in document order; later lines reference earlier values, with per-line errors. |
| Character Terrarium | Paint food, plants and creatures; creatures eat, spend energy, move, reproduce and die; change metabolism. |
| Wobble Ink | Draw continuous character strokes; cycle three visual variants, change brush, erase and undo while preserving the original cells. |
| Feedback Mirror | Seed a field; previous-frame offset, mirroring, decay and threshold determine subsequent generations. |
| Sand Mailbox | Pour falling letters or floating punctuation; paint solid words as barriers and erase materials. |
| Letter Loom | Edit thread notation; Plain, Twill and Basket produce animated repeating patterns; export a stamp as text. |
| Card World | Edit card text and sketches, add/link/navigate cards, edit a card's JavaScript and run it through the bounded QuickJS runtime. |
| Pocket Adventure | Walk two editable rooms, collect keys, unlock doors, talk to a character and use exits; paint tiles and edit dialog. |
| Rule Puzzle | Push boxes onto goals, undo, enable/disable pushing and paint walls/boxes/goals/player. Projects retain custom levels. |
| One-line Gallery | Apply bounded arithmetic using x/y/t; animate the character field and retain up to 16 expression variants. |
| Rhythm Constellation | Place/remove pitched stars; an orbiting marker triggers their notes; change pitch and tempo. |
| Sound Postcards | Draw a card, edit its caption and note/rest sequence, then play its synchronized melody and visual beat. |
| Typographic Weather | Edit up to 32 words; pointer wind, attraction or repulsion moves their particle models. |
| Desktop Flock | Add birds, scatter them with the pointer and let them seek visible window edges; switch perching/flying behavior. |
| Gravity Desk | Choose and toss character objects, drag to throw, change gravity; objects collide with window-edge platforms and a tray. |
| Elastic Letters | Edit a word, drag individual letters and release them into a damped spring scaffold; change stiffness. |
| Wire Garden | Add clocks, switches, AND/NOT gates, counters, note/picture outputs; wire, toggle, move/delete, step or run signals. |
| Logic Microscope | Change A/B and AND/OR/XOR/NOT, then step or run; inspect the real truth table, previous output and causal explanation. |
| Time Scrubber | Record Life generations, scrub backward/forward, stamp patterns and edit the past to branch its future. |
| Semantic Magnets | Edit word#tag fragments, add/remove/drag tagged magnets and watch matching words gather around them. |
| Palette Alchemist | Route a knob to density, speed or pattern scale; select wave/ring/checker/ribbon recipes and theme ink. |
| Treasure Folders | Explore actual virtual files as objects; click or walk to select, open files, enter folders and create real notes. |

## Three extra pieces

- **Glyph Pads:** sixteen keyboard/pointer pads, phrase recording and looping. Keys are ASDF / GHJK / QWER / TYUI. Notes are synthesized locally.
- **Gesture Tape:** record up to 4,096 pointer samples, retain separate strokes, loop, reverse and change playback speed without rewriting the original recording.
- **Prompt Sketch:** edit a bounded character drawing language: `text x y words`, `line x y x y glyph`, `circle x y radius`, `ink foreground|accent|panel|muted`, `wave`, `clear`. There is no host JavaScript evaluation. This is a small native language, not a KidLisp implementation.

In Playroom, type a piece name and press Enter, browse categories, select a row then Open, double-click a row, or use Surprise. Search includes descriptions. Narrow grids page the list. All 27 pieces have the same More menu for help and document operations.

## Files, playback and limits

**More > Save project** (also Ctrl/Command+S) writes an editable `.piece.json` file. Open it in Files or Terminal (`open /Home/My.piece.json`) to reconstruct its application. **More > Open project** lists saved projects. **Export frame** downloads the current content as `.asc`; **Clear** empties that experiment and pauses it; **Reset** restores its starting scene. Treasure's Clear clears selection and retains disk files. Help explains the current app in the shared grid.

Open windows and their state survive reload. Closing a creative window also retains its latest workspace in the computer session, so reopening that app resumes the work. Saved project files remain the portable, explicit snapshots; retained workspaces are local to that browser. The standalone Playroom has its own window/session key (`buffer-playroom-session-v1`) but shares the IndexedDB virtual disk with Computer.

A single scheduler advances visible simulations. Minimized and hidden apps stop stepping; idle mode freezes them. Sound apps restore paused, and Play/pad gestures explicitly unlock Web Audio. Voices use short envelopes and are bounded to 24 concurrent oscillators; minimizing, closing, hiding or idle silence them. No sound or camera state is restarted by session restore. Controls and painting use the same measured stage geometry after font size/weight changes and resizes.

Projects use printable ASCII and are limited to 128 KB each. The simulation field is normally 48 × 20 cells, Life/adventure 24 × 12, and the sequencer 16 × 8. Authored grids stay compact and centered, with adjacent glyphs retained; game tiles use two horizontal character pitches where space allows. The field fits the available window without changing authored coordinates; it is independent of the playground's infinite-world camera. Very narrow views necessarily combine some logical positions into one visible cell. Other caps include 120 Life frames, 32 circuit nodes / 64 edges, 32 cards, 24 thrown objects, 64 birds and 256 recorded pad notes. Existing disk and 18-window limits still apply. This is intentionally bounded CPU character simulation, not a large-scale physics engine, full music workstation, complete puzzle language or external cartridge runtime.

## Research and adaptation

[Aesthetic Computer's README](https://github.com/whistlegraph/aesthetic-computer) describes entering piece names at a prompt and links its canonical [Tangled repository](https://tangled.org/aesthetic.computer/core). Its [Notepat source](https://github.com/whistlegraph/aesthetic-computer/blob/main/system/public/aesthetic.computer/disks/notepat.mjs) combines pointer/keyboard note pads; [KidLisp documentation](https://tangled.org/aesthetic.computer/core/blob/whistlegraph-visual-review/kidlisp/README.md) describes short drawing expressions. Playroom adapts fast piece discovery, tactile instruments, editable gestures and tiny programs to this repo's HTML character constraints. It does not copy or embed their runtime or pieces.

[Apple's Photo Booth guide](https://support.apple.com/guide/photo-booth/apply-an-effect-pbhl9df7dfbb/mac) informs the live effect-picker interaction. [getUserMedia documentation](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) and the [W3C Media Capture specification](https://www.w3.org/TR/mediacapture-streams/) inform permission, cancellation and track lifetime. [Web Audio](https://www.w3.org/TR/webaudio/) supplies the host synthesis primitives. The earlier [creative-computing research map](computer-app-research.md) retains the Orca, Decker, Hydra, Sandspiel, Bitsy, PuzzleScript, Potluck and other primary references behind the original proposals.

## Verification

`tests/creative.test.js` checks independent numerical fixtures, simulation transitions, all app document round-trips, expression bounds, all nine photo effects and late camera cancellation. `tests/creative.browser.spec.js` drives the character controls in Chrome, WebKit and Firefox: actual editing, painting, sound, rules, history branching, files, scripts, media errors and coarse grids. A Chromium fake camera additionally exercises real video decoding, offscreen sampling and real track disposal without using the user's webcam. Browser fixtures are not native Safari or physical camera qualification. See `docs/creative-validation.md` for the final measured results and visual review.
