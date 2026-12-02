# ASCII assets and cellular-automaton machines

Research checked on 2026-11-28. This document distinguishes the implemented additions from proposed support for very large machines.

## Cursor research and implementation

The online [ASCII pointer challenge](https://codegolf.stackexchange.com/questions/211641/cat-a-mouse-ascii-art-pointers/211653) demonstrates a filled arrow with an explicit tip and diagonal stem. [OSDev's text-mode cursor documentation](https://wiki.osdev.org/Text_Mode_Cursor) describes a related historical technique: composing a compact arrow into character positions rather than adding a separate graphics surface.

This revision originally introduced a compact **3 × 2 stage-cell** pointer. The user's later cursor request supersedes it: the playground now uses a detached native image cursor with vintage status icons, while preserving the target-cell highlight. See [cursor sources](../public/cursors/SOURCES.md) and [current stage architecture](shared-stage.md). The earlier quadrant-character cursor remains an unused compatibility utility.

## What the TEXTFILES archive teaches

The [archive index](http://artscene.textfiles.com/asciiart/) was inspected directly over HTTP after the browser fetch timed out. It contains individual drawings, topic collections, small signatures, stereograms, old program information files, ANSI material and FIGlet font material. The directory is an archive of heterogeneous files, not a ready-made sprite database.

Useful lessons and the changes incorporated:

| Lesson | Implemented response |
| --- | --- |
| Art ranges from tiny signatures to large pictures | Searchable sprite names/categories, dimension labels, clipped previews and bounded imports |
| Alignment is part of the artwork | Preserve leading spaces, normalize line endings and expand tabs to eight-cell stops |
| Old files can use legacy byte encodings | UTF-8 decoding with CP437 fallback for imported files |
| Terminal control sequences differ from artwork | Strip ANSI escape/control codes; imported text is never executed as terminal commands or HTML |
| Credits and context matter | Store a name and author/source credit alongside imported art and preserve it in projects |
| Collections are often subject-oriented | Add ten original drawings across landscape, creatures, objects, space and geometry; 47 bundled sprites total |

Use **Sprites → Import ASCII artwork** to paste or open `.txt`, `.asc`, `.nfo` or `.ans`. ANSI colors/cursor-motion semantics are not emulated; this version imports plain text. A library import does not fetch or redistribute the whole archive. The new bundled pictures are original drawings, not copied archive entries. Imported artwork is limited to 512 × 256 and 60,000 cells, with at most 50 imported entries. Wide and combining Unicode glyphs are rejected because they would break cell geometry.

FIGlet `.flf` rendering, animated text sequences, full ANSI/SAUCE interpretation and richer tags are useful later extensions. They are not implemented here.

## Where to explore complex cellular machines

| Website / software | Useful for | Rule / model considerations |
| --- | --- | --- |
| [Golly](https://golly.sourceforge.io/) | Large clocks, computers, metapixels, pattern collections; desktop and web versions | Multiple algorithms and rules, including HashLife and multistate rule loaders |
| [LifeViewer](https://github.com/rowett/lifeviewer) / [live editor](https://lazyslug.com/lifeviewer/) | Scriptable browser exploration and pattern demonstrations | Broad rule and neighborhood support; its supplied display uses canvas |
| [ConwayLife / LifeWiki](https://conwaylife.com/) | Pattern discovery, technical explanations and community constructions | Identify the rule on each pattern rather than inferring it from its appearance |
| [copy.sh/life](https://copy.sh/life/) | Running enormous Life constructions in a browser | JavaScript HashLife; includes Turing-machine and Tetris-processor examples |
| [MCell](https://mcell.ca/pages/mcell.html) | Exploring many CA families with curated rules and patterns | Life, Generations, Margolus, weighted and other rule families |
| [CAViewer](https://jedlimlx.github.io/Cellular-Automaton-Viewer/) | Advanced rule spaces and pattern searches | Java/Kotlin application supporting neighborhoods beyond standard Life |
| [CelLab / WebCA](https://fourmilab.ch/cellab/) | Authoring and learning local rule programs | Programmable JavaScript rules and evaluators |
| [Ready](https://github.com/GollyGang/ready) | Continuous/discrete automata, reaction-diffusion and 3D field experiments | OpenCL computation; useful research reference, not a rendering dependency for this HTML app |

These are different tools with different performance and rule capabilities. Their existence does not mean the current playground supports their entire pattern libraries.

## What rules produce clocks, computers and games?

**Ordinary Life is enough for universal computation.** In `B3/S23`, an empty cell is born with exactly three live neighbors; a live cell survives with two or three. Spatial arrangements of guns, gliders, eaters, gates and memory implement machines while those same local rules remain unchanged. [Paul Rendell's own machine description](https://rendell-attic.org/gol/tm.htm) and [his university research record](https://uwe-repository.worktribe.com/output/822575/turing-machine-universality-of-the-game-of-life) establish the relevant construction and the importance of fast simulation.

The supplied [Rutherford Journal article](https://www.rutherfordjournal.org/article050110.html) explains the distinction between individual cells and higher-level machines made from persistent interacting patterns. It is a conceptual article about software, not a downloadable machine catalog. That supports keeping rule, pattern, component metadata and presentation separate.

The [digital-clock construction by dim](https://codegolf.stackexchange.com/questions/88783/build-a-digital-clock-in-conways-game-of-life) is a genuine Life construction with a periodic time display, rather than JavaScript drawing a clock over the cells.

**Wireworld is different.** It uses empty, conductor, electron-head and electron-tail states. Heads become tails; tails become conductor; a conductor becomes a head when one or two adjacent cells are heads. It is convenient for signal circuits. The [Wireworld computer](https://www.quinapalus.com/wi-index.html) is a separate construction in that model. The site was indexed but direct fetching was blocked during this research; the [Tetris authors' technical explanation](https://codegolf.stackexchange.com/questions/11880/build-a-working-game-of-tetris-in-conways-game-of-life/142673) independently identifies its architectural role.

**The verified game example is Tetris.** Its authors built a processor using VarLife rule types, programmed it, then translated the machine into OTCA metapixels running in ordinary Life. VarLife's rule families include `B/S`, `B1/S`, `B2/S` and `B12/S1`; these are not Wireworld's four states. Each metapixel is itself a large Life mechanism. See the [authors' implementation write-up](https://codegolf.stackexchange.com/questions/11880/build-a-working-game-of-tetris-in-conways-game-of-life/142673) and [VarLife details](https://raw.githubusercontent.com/QuestForTetris/tetris-writeup/master/VarLife.md). The latter contains a swapped canonical-Life example; the correct Life rule used by this application is `B3/S23`.

I did not verify a specific Pac-Man construction running entirely in Life from the supplied references and targeted searches. Pac-Man-like demonstrations can use custom local rules, an ordinary game engine, a universal CA computer, or a mixture. A particular demonstration needs its pattern/rule file before it can be classified accurately. Turing completeness establishes possibility, not proof that a given video runs in `B3/S23`.

## Implemented machine foundation

**Experiments → Machines and circuits** provides six runnable demonstrations:

- A Wireworld clock loop, verified to repeat every 68 generations.
- Two independent Wireworld clocks with different periods.
- A Wireworld signal fan-out, verified to reach both outgoing branches.
- A Life oscillator bank with period-2, period-3 and period-15 components.
- Opposing Life gliders that annihilate through normal Life evolution.
- A Gosper gun serving as a repeating glider signal source.

These are computed automata, not prerecorded animations or host-code updates of clock hands. Loading one pauses it, fits the view and retains authored drawing/sprite layers. Large clock, computer, Turing-machine and Tetris sources are linked separately with engine requirements. They are not advertised as runnable inside the current sparse engine.

RLE imports now retain declared rules and titles and support multistate A–X notation plus the supported extended states. A different declared rule is applied before stamping; unsupported rules and invalid states fail before modifying the simulation. Current rule families and limits still apply: 60,000 stored cells, 300,000 candidates, supported Life-like/Generations rules, Wireworld, elementary presets and the ant. A rule-table name such as LifeHistory is not silently interpreted as ordinary Life.

## Best path to enormous constructions

The next engine should run in a **CPU Web Worker**, retaining the existing HTML character renderer. Add a HashLife backend for repeated two-state Life structures and retain a sparse/tiled backend for rules where HashLife is unsuitable. Faster drawing alone does not remove the cost of evolving hundreds of thousands or billions of cells.

Recommended engine boundary:

```ts
loadPattern({ format, rule, data }): Promise<PatternInfo>
step({ generations, budgetMs }): Promise<GenerationInfo>
queryViewport({ bounds, cellsX, cellsY }): Promise<CellSummary[]>
edit(batch): Promise<void>
snapshot(): Promise<Snapshot>
restore(snapshot): Promise<void>
```

Important implementation constraints:

1. Read Macrocell trees without expanding them into flat live-cell lists. [Golly's format documentation](https://golly.sourceforge.io/Help/formats.html) explains why RLE is unsuitable for some huge compressed universes.
2. Query only the visible region at the current output resolution. Use subtree occupancy/aggregation at low zoom, preserving rare live cells and electron-head priority.
3. Keep worker snapshots versioned so stale simulation responses cannot replace newer edits, settings or imports.
4. Use explicit generation step sizes and limits. One displayed frame need not equal one automaton generation. A large computed clock's “minute” is a generation interval, not automatically wall-clock time.
5. Use immutable engine roots/checkpoints for undo and pause; do not copy every live cell each frame.
6. Preserve exact large generation counts and coordinates. Review BigInt/chunk-coordinate handling before allowing values beyond safe JavaScript integer ranges.
7. Treat rule loaders as data interpreters with explicit capabilities. Do not execute imported scripts or assume every RLE rule is supported.
8. Benchmark regular machines and chaotic patterns separately. Select/review the engine implementation and its license before vendoring third-party code.

This backend work is proposed. This update ships the small-machine gallery, rule-aware import and source catalog, not a HashLife or Macrocell engine.

## 3D and character geometry

Seven new software-rendered effects join the existing nine: shaded cube, torus, globe, wave mesh, procedural city, orbital spheres and a rotating 4D tesseract projected into 3D. Mesh triangles use a CPU depth buffer and perspective projection; output is still characters in `stage`.

**View → Character size** changes measured font/pitch from 10–24 pixels. The new default is 16px with 21px line pitch. At 1440 × 960, this yields 150 × 45 = 6,750 cells, compared with the former 184 × 56 = 10,304. **World zoom** changes only the camera projection. Character-size changes retain world center, zoom, authored data and simulation; recompute symmetric margins and pointer transforms; reflow/clamp controls; and persist in version-4 projects. Older projects migrate to the new default.
