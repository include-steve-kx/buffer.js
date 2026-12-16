# Additional terminal fonts

The [Opensource.com terminal-font article](https://opensource.com/article/23/4/linux-terminal-fonts) inspired these nine added families and Victor Mono's separate cursive italic selection. Files are self-hosted; no Google Fonts request or operating-system font dependency is needed at runtime.

| Selection | Genuine weights | Family fallback weight | Source and license |
| --- | --- | --- | --- |
| VT323 | 400 | 400 | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/vt323), [SIL OFL](../licenses/Terminal-vt323.txt) |
| Source Code Pro | 200–900 | 300 | [Adobe](https://github.com/adobe-fonts/source-code-pro), Fontsource 5.3.1, [SIL OFL](../licenses/Terminal-source-code-pro.txt) |
| DejaVu Sans Mono | 400, 700 | 400 | [DejaVu 2.37](https://github.com/dejavu-fonts/dejavu-fonts/releases/tag/version_2_37), [Bitstream Vera and included notices](../licenses/Terminal-dejavu-sans-mono.txt) |
| Liberation Mono | 400, 700 | 400 | [Liberation 2.1.5](https://github.com/liberationfonts/liberation-fonts/releases/tag/2.1.5), [SIL OFL](../licenses/Terminal-liberation-mono.txt) |
| Hack | 400, 700 | 400 | [Source Foundry](https://github.com/source-foundry/Hack), [MIT and Bitstream Vera](../licenses/Terminal-hack.txt) |
| Victor Mono | 100–700 | 300 | [Victor Mono](https://github.com/rubjo/victor-mono), Fontsource 5.3.0, [SIL OFL](../licenses/Terminal-victor-mono.txt) |
| Victor Mono Italic | 100–700 | 300 | The same licensed family, with genuine italic outlines rather than synthetic slant |
| Fantasque Sans Mono | 400, 700 | 400 | [Fantasque 1.8.0](https://github.com/belluzj/fantasque-sans/releases/tag/v1.8.0), [SIL OFL](../licenses/Terminal-fantasque-sans-mono.txt) |
| JetBrains Mono | 100–800 | 300 | [JetBrains](https://github.com/JetBrains/JetBrainsMono), Fontsource 5.3.0, [SIL OFL](../licenses/Terminal-jetbrains-mono.txt) |
| Inconsolata | 200–900 | 300 | [Inconsolata](https://github.com/googlefonts/Inconsolata), Fontsource 5.3.0, [SIL OFL](../licenses/Terminal-inconsolata.txt) |

Retrieved December 2, 2026. Exact source URLs, archive members, package versions, source/input SHA-256s and license hashes are locked in [terminal-sources.json](terminal-sources.json). VT323 uses Google Fonts revision `659809eda7ec80537c26fcc286990c183a71dab0`; Hack uses `a737c121cabb337fdfe655d8c7304729f351e30f`. Fontsource's pinned static Latin WOFF2 distributions avoid expensive full-variable-font instancing during preparation.

Each prepared primary subset retains its native printable letterforms and common Latin characters. Positive advances are normalized to the primary font's M advance. This keeps extended symbols on the same cell pitch. Optional ligature/stylistic substitutions are removed; required composition/mark features remain. Some Fontsource Thin/ExtraLight files have a legacy OS/2 weight class of 250; preparation records their declared CSS weight while preserving their distinct genuine outlines. The italic profile contains actual Victor Mono Italic outlines but uses its own normal-style family registration. Runtime synthetic styling remains disabled.

To respect font naming restrictions, derivatives use internal family names **Buffer Terminal 01–10**. Selection labels identify their source families. Each has a small **Buffer Terminal Symbols 01–10** supplement derived from licensed Iosevka Fixed at the same genuine weight. Supplements cover the entire supported terminal repertoire, match the primary advance and vertical metrics, and supply glyphs absent from the primary. Supplement outlines scale offline to the primary em and pitch. All license and copyright notices remain included. Font licenses apply to the fonts independently of the application-code license.

JetBrains Mono is the upstream Latin letterform set, rather than the article's Nerd Font icon patch. Arbitrary Nerd Font icons, emoji and general Unicode width support are outside the renderer's existing repertoire. Monaco, SF Mono and Consolas are not redistributed: [Apple's font guidance](https://developer.apple.com/documentation/technologyoverviews/managing-the-fonts-for-your-app) and [Microsoft's Consolas licensing page](https://learn.microsoft.com/en-us/typography/font-list/consolas) describe their platform/licensing restrictions. IBM VGA remains removed as previously requested; the article's incidental IBM EGA mention does not restore it. Article comments are not additional catalog requirements.

The complete catalog now contains **13 selections, 67 primary faces and 127 font assets totaling 1,923,108 bytes**. The new selections add 1,245,768 bytes to the repository. Only the selected primary face and supplement load; the unchanged default Plex Light pair remains 53,580 bytes. New default pairs range from 19,992 to 52,500 bytes. These are transfer sizes, not rendering benchmarks. Narrower fonts can produce more visible cells and more rendering work at the same character size.

## Reproduce

From the repository root:

```sh
python3 scripts/fetch-terminal-fonts.py /tmp/buffer-terminal-font-sources
uv run --with fonttools --with brotli python scripts/prepare-terminal-fonts.py /tmp/buffer-terminal-font-sources /tmp/buffer-iosevka.zip
```

The Iosevka archive and SHA-256 are documented in [SOURCES.md](SOURCES.md). Preparation reuses checked-in Iosevka subsets for weights 100–700, decoding the full archive only for 800/900. Inputs and licenses are verified before use. The script emits primary/symbol subsets, the generated `src/terminal-fonts.js` catalog, license copies and the complete asset manifest. Source archives and unused styles are not shipped. The shared font controller continues to load and validate the selected stack atomically before committing layout and picking.
