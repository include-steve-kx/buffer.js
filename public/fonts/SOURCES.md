# Font sources and preparation

These self-hosted fonts power the shared HTML stage. Only the selected weight and its small symbol supplement load. `manifest.json` records each shipped file's SHA-256, size, Unicode coverage and advances; the unit suite checks the binary hashes and verifies equal cell advances for the complete terminal repertoire. The additional terminal families are documented in [TERMINAL-SOURCES.md](TERMINAL-SOURCES.md).

| Selection | Source | Distribution |
| --- | --- | --- |
| IBM Plex Mono | [IBM/plex complete WOFF2 files](https://github.com/IBM/plex/tree/master/packages/plex-mono/fonts/complete/woff2) | Seven original upright faces, Thin through Bold; unmodified font binaries. [IBM's SIL OFL](../licenses/IBM-Plex-Mono.txt) |
| Iosevka Fixed | [Official v34.9.2 webfont release](https://github.com/be5invis/Iosevka/releases/tag/v34.9.2) | Seven subsets named **Buffer Fixed**, preserving printable ASCII, extended Latin and the terminal repertoire. Optional stylistic/ligature features are removed. [SIL OFL and upstream copyright](../licenses/Iosevka.txt) |
| Turret Road | [Google Fonts' source files](https://github.com/google/fonts/tree/main/ofl/turretroad), [Dale Sattler's upstream project](https://github.com/noponies/Turret-Road) | Six upright grid adaptations named **Buffer Road Grid**: 200/300/400/500/700/800. [SIL OFL and upstream copyright](../licenses/Turret-Road.txt) |

Retrieved December 2, 2026. The Iosevka source archive `PkgWebFont-IosevkaFixed-34.9.2.zip` has SHA-256 `d75ecd46fa0e77ee7b164d8a235b57b1a591c34a9da8231988610a506a5e6c82`. Google Fonts identifies Turret Road's upstream source revision as `c77a268e22034f5427de1bbed2d13fdf7b91b1d8`. Individual shipped-file hashes are in the manifest.

Turret Road's original spacing is proportional. Its grid adaptation uses a 640-unit advance in a 1,000-unit em. Each positive-advance glyph is centered; outlines wider than 600 units are fitted horizontally into that space. The original vertical shapes and genuine stroke weights remain. This is an adaptation for cell rendering, not the upstream proportional font's original spacing. No per-character HTML elements or runtime glyph stretching are needed.

**Buffer Plex Symbols** and **Buffer Road Symbols** are small, renamed Iosevka derivatives under the same SIL OFL. They supply characters absent from the selected face, including some CP437 art, menu arrows and box/block symbols. Their advances and line metrics match their primary font, avoiding platform-dependent fallback widths. Road's 800 supplement derives from Iosevka Bold; its primary Turret Road face is genuine Extra Bold. The supplements have no separate UI selection.

The original three-family font payload is 677,340 bytes across 33 independently loaded files (see the manifest for authoritative sizes). The 229 MB upstream archive, unused styles and temporary source files are not shipped. IBM VGA was removed at the user's request; it is not part of the catalog or assets.

To regenerate, obtain the pinned Iosevka archive and the six Turret Road TTFs from the links above, retain the original complete Plex WOFF2 files, then run:

```sh
uv run --with fonttools --with brotli python scripts/prepare-fonts.py /tmp/buffer-iosevka.zip /tmp/buffer-turret
```

`--turret-only` rebuilds Road from existing Buffer Fixed files. The script produces renamed derivatives and regenerates the coverage manifest. Font licenses and copyright notices travel with this directory. Fonts remain under their respective SIL OFL licenses; the font licenses do not change the repository's application-code license.
