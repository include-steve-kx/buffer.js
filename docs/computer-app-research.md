# Compact desktop and app research

Researched 2026-11-29. The everyday apps below are implemented. Updated 2026-11-30: all 24 experimental proposals now have native character-app implementations. [Photo Booth and Playroom](creative-apps.md) documents their working features and limits; the external engines themselves are not embedded.

## Implemented applications

| App | Features |
| --- | --- |
| Launcher | All 38 Launcher apps, name/purpose search, keyboard focus, paged layouts on narrow grids. |
| Files | Shared virtual folders, create/open/rename/move/delete, text import/export, disk backup. |
| Code | Edit/save/run JavaScript, output/errors, bounded QuickJS Workers, program windows. |
| Terminal | Inline transcript prompt and caret, history/completion, virtual files/commands and jobs. |
| Draw | Character brush, 47 compact stamps, text, transparent layers, undo/redo, pan/zoom. |
| Effects | 17 text/software-3D scenes with theme-colored annotations. |
| Settings | Themes, actual character size, weight, motion, minimize style, idle/saver timing. |
| Calculator | Arithmetic precedence, powers, parentheses, scientific functions, radians, history and errors. |
| Graph | `y=f(x)` with the same arithmetic parser, axes, coordinate probes, zoom, arrow-key panning and saved views. |
| Calendar | Monday-first months, leap years, Today, selected dates and dated Notebook pages. |
| Notebook | Plain-text documents on the shared disk, Save/Save as/New/Find, counts and unsaved-close protection. |
| Music | NTS 1/2, Radio Paradise, radio-directory search, direct HTTPS audio, local files, play/pause and volume. |
| Clock | Local time/date, configurable countdown with pause/reset, stopwatch. The menu clock also opens a calendar popover. |

These applications paint into the existing shared HTML character stage. Calculator expressions use a bounded arithmetic parser rather than host JavaScript evaluation. Graphs are sampled and plotted as characters. Calendar notes are ordinary shared text files. Audio uses a media object while every visible player control remains a character control. Programs, drawings and notes retain separate document models.

## Small icons and Dock

[Apple's icon guidance](https://developer.apple.com/design/human-interface-guidelines/icons) explicitly recommends simplified, recognizable designs and reducing details for very small variants; it discusses document icons at 16 × 16 pixels. That is useful guidance rather than a claim that a character equals a square pixel. In this renderer, glyph cells are taller than they are wide.

The appropriate adaptation is to redraw each silhouette at the target character dimensions. Blindly keeping every second character can remove a folder tab, cursor point, or single-cell edge. All 47 built-in stamps now have authored compact variants no larger than the ceiling of half the old width and height. The detailed drawings remain available as `originalArt`; saved user drawings and imported artwork retain their authored cells.

App icons similarly use separate compact and enlarged drawings. At rest, most are approximately 3–4 × 2 cells; expanded Dock variants use up to 9 × 4. The original compact revision was four cells tall without app captions. The subsequent [desktop refinement](desktop-refinement.md) restores captions, making it five cells at rest and seven during magnification. Full app names remain available through stage tooltips. Running indicators remain. Hover enlargement changes the actual composed icon and its hit region; the enlarged target keeps its center while neighbors move aside. Paging handles narrow grids. The pinned Dock contains Launcher and the original six apps; additional running apps appear temporarily.

[Apple's Dock settings](https://support.apple.com/en-za/guide/mac-help/-mchlp1119/mac) describe size and pointer magnification separately. This implementation applies that distinction in a character grid. Windows may extend beneath the Dock, which paints and receives hits above them. Character-size controls continue to change actual typography independently.

The previous CSS cursor state changed internally, but that was insufficient evidence of a visible icon change in the embedded preview. One positioned HTML image now renders the existing 16px vintage cursor assets at continuous viewport coordinates. Both pages share this implementation. Tests verify the rendered image URL, dimensions, actual event hotspot and cleanup, in addition to state mapping. The asset source and license remain in `public/cursors/SOURCES.md`.

## Music sources and implementation

| Source | Integration | Evidence and constraints |
| --- | --- | --- |
| NTS 1 / NTS 2 | Curated direct MP3 streams | [NTS's own support article](https://ntslive.freshdesk.com/support/solutions/articles/77000587257-tunein) publishes both custom-player URLs. |
| Radio Paradise | Curated direct MP3 stream | [Publisher stream links](https://radioparadise.com/listen/stream-links) and [its legacy listening reference](https://www8.radioparadise.com/rp3.php?file=links&name=Listen) describe external-player URLs. |
| Radio Browser | Explicit station search, then direct playback | [API documentation](https://api.radio-browser.info/) describes server discovery; [search reference](https://docs.radio-browser.info/) exposes HTTPS and broken-station filters. The app discovers servers, tries alternatives and handles timeout/failure. Directory entries do not guarantee that a station will always play. |
| Direct URL | User enters an HTTPS audio stream/file | The address must be media, not an ordinary webpage. HTTP and active URL schemes are rejected. Availability and codec support remain source/browser dependent. |
| Local file | File picker and session-scoped object URL | Audio stays local. Replacing/disposal revokes object URLs. Local media is not stored as binary data in the text-only virtual disk. |

The three preset endpoints returned HTTP 200, `audio/mpeg`, and readable bounded 1 KB samples during implementation. Tests also use actual WAV playback, mocked directory results, local-file resume, and resource cleanup. Those deterministic checks do not promise every remote station's uptime. Audio starts only on a user action, uses no account/API key, and does not restart on reload. Closing the last Music window pauses playback.

SomaFM was researched but is not bundled: its [direct-stream page](https://somafm.com/live/directstreamlinks.html) limits those links to individual personal use and explicitly excludes some integrations. No third-party recordings are copied into the repository. Source links remain available in Music.

## Creative-computing reference map

| Reference | What it offers | Useful adaptation for this computer |
| --- | --- | --- |
| [Aesthetic Computer](https://github.com/whistlegraph/aesthetic-computer) | A prompt launches small creative pieces; drawing, music and code belong to one environment. | Fast entry into playful tools, short editable programs and consistent pointer/keyboard APIs. The supplied GitHub README now labels that repository a read-only mirror and points to its canonical Tangled repository. |
| [Orca](https://github.com/hundredrabbits/Orca) | A grid-based livecoding language where characters are operators and can drive external music interfaces. | Executable character arrangements and visible event flow. Orca itself is a sequencer, so sound generation would be a separate host capability. |
| [Decker](https://beyondloom.com/decker/) | Editable interactive documents combining text, sound, pictures, links and scripts; self-contained HTML export. | Documents that are also small applications, reusable widgets and portable project files. |
| [WigglyPaint](https://internet-janitor.itch.io/wigglypaint) | A Decker drawing tool with animated, tactile brushes and GIF export. | Authored variations of a character stroke, playful tools and retained editable originals. |
| [Hydra](https://hydra.ojack.xyz/docs/) | Browser livecoding with transform chains, modulation and feedback. | A chainable character-field compositor. Hydra's own renderer is WebGL; it would not be embedded in the HTML-only output path. |
| [Sandspiel](https://github.com/MaxBittker/sandspiel) | A falling-sand environment intended for playful cellular materials and sharing/remixing creations. | Small CPU material simulations with character states and saved snapshots. Its own Rust/WASM/WebGL stack is not a drop-in renderer here. |
| [Todepond's ScreenPond / CellPond / Arroost](https://github.com/TodePond/ThingsIWantToMake) | Recursive screens, spatial automata and arrow-based creative experiments. | Recursive character windows, editable spatial rules and event networks. Their different projects should not be conflated into one engine. |
| [Strudel](https://strudel.cc/workshop/getting-started/) | Browser-based algorithmic musical patterns derived from Tidal Cycles. | Short notation, rhythmic transformations and a visible playhead; a small native host synthesizer could support an initial subset. |
| [TIC-80](https://tic80.com/) | A constrained fantasy computer with code, sprite, map and sound editors plus cartridges. | Portable bundles containing code, character art, maps and a manifest. This is a packaging/workflow reference, not cartridge compatibility. |
| [Bitsy](https://bitsy.org/) | Tiny worlds and stories with a low barrier to making games. | Walkable text rooms, dialog, inventory and user-authored maps. |
| [PuzzleScript](https://www.puzzlescript.net/) | An open-source puzzle-game engine. | Declarative character-grid rules, undo and a level editor. |
| [Dwitter](https://www.dwitter.net/) | Very short editable JavaScript demos and remixing. | A gallery of tiny bounded cell programs. Its canvas drawing API would need adaptation to Buffer's API. |
| [Potluck](https://www.inkandswitch.com/potluck/demo/?openDocument=meeting) | A research prototype in which informal documents gain computations and widgets. | Notebook text that can gradually become a calculator, checklist or small tool. |
| [Nicky Case's explorables](https://ncase.me/) | Playable explanations about systems, behavior and feedback. | Small parameter-driven simulations with reversible steps and visible causal state. |

The recurring useful idea is that users can move between playing and authoring with little friction. For buffer.js, character art should stay editable data, running tools should retain their source, and applications should share files and reusable cell UI rather than becoming isolated embedded websites. This is my synthesis of the references.

## Original 24 ideas — now implemented

The following table preserves the original design proposals and their reference map. Every named idea now opens as its own app; see the [implementation feature table](creative-apps.md#the-24-requested-apps) for exact shipped behavior. Effort labels below are the original estimates, not measured implementation time.

| Idea | Interaction | Starting point | Effort |
| --- | --- | --- | --- |
| Glyph Orchestra | Arrange letters that emit notes when a playhead or signal reaches them. | Orca + Strudel | Medium |
| Recursive Desktop | Put a live miniature of a window inside another window; drag the frame to change the recursion. | ScreenPond | Medium |
| Living Notebook | Type `coffee = 4`, turn it into a value, then reference it elsewhere in the page. | Potluck + current parser/Notebook | Medium |
| Character Terrarium | Feed tiny creatures, grow plants and inspect their local rules instead of watching a fixed animation. | CellPond + existing automata | Medium |
| Wobble Ink | Draw once; cycle between three subtly different character outlines while preserving the original stroke. | WigglyPaint + Draw layers | Small |
| Feedback Mirror | Stack offset, mirror, decay and threshold operations on the previous character frame. | Hydra | Medium |
| Sand Mailbox | Pour letters into a box; punctuation floats, letters fall and words form barriers. | Sandspiel | Medium |
| Letter Loom | Build a repeating weaving pattern from a short rhythmic notation and export a stamp. | Strudel + layers | Small |
| Card World | Link editable notebook cards with buttons, little drawings and short scripts. | Decker | Medium |
| Pocket Adventure | Make tiny walkable ASCII rooms, conversations, keys and secret doors. | Bitsy | Medium |
| Rule Puzzle | Push blocks, edit interaction rules, undo a move and author another level. | PuzzleScript | Medium |
| One-line Gallery | Edit one small cell function, see it animate, save a variant beside the original. | Dwitter + bounded Code runtime | Small |
| Rhythm Constellation | Place notes as stars; orbiting markers trigger chords when they pass them. | Aesthetic Computer + Strudel | Medium |
| Sound Postcards | A saved card plays an authored short rhythm while its drawing reacts to it. | Decker + audio host API | Medium |
| Typographic Weather | Blow, attract or repel a cloud of editable words with the pointer. | Creative pieces + current effects | Small |
| Desktop Flock | Small creatures perch on window borders and react to moved windows or pointer proximity. | Spatial simulation | Medium |
| Gravity Desk | Toss small saved ASCII objects that bounce from window edges and settle in a tray. | Material simulation | Medium |
| Elastic Letters | Grab a word, stretch its character scaffold and release it into a damped spring motion. | WigglyPaint's tactile interaction | Medium |
| Wire Garden | Connect clocks, counters and switches; watch signals travel and trigger a picture or note. | Orca + existing circuit demos | Medium |
| Logic Microscope | Pause a small machine, advance one tick and highlight why each cell/gate changed. | Existing machines + explorables | Medium |
| Time Scrubber | Record a bounded simulation; drag a timeline backward, change a cell and branch its history. | Explorable systems | Medium |
| Semantic Magnets | Tag notebook fragments and pull matching words into editable constellations. | Potluck | Medium |
| Palette Alchemist | Connect numeric controls to glyph density, color slots and motion; save the resulting recipe. | Hydra's compositional controls | Small |
| Treasure Folders | Explore folders as a tiny world where real virtual files become readable objects. | Bitsy + Files | Medium |

The original first-three recommendation was Glyph Orchestra, Recursive Desktop and Living Notebook. The subsequent user request authorized all 24, now implemented as described in the [Photo Booth and Playroom guide](creative-apps.md).

## Native application integration

Use the existing application manifest, clipped cell surfaces, hit regions, virtual files, palette and lifecycle. Define explicit document versions and retain editable models separately from rendered frames. Reuse the bounded Worker for user code. Add sound through an explicitly granted, stoppable host API rather than exposing browser globals to guest programs. Keep simulation work bounded, batch changes, and measure heavy worlds before adding them to the desktop loop. External projects using GPU/canvas rendering are interaction references; their visual output would require an independently implemented character renderer to meet this project's constraint.

The implemented apps follow these principles using native character models, a shared audio host, versioned project files and the existing bounded runtime for card scripts. They add no embedded external creative engine, iframe UI, account service or remote code execution. The existing effects remain available.
