"""Run with: uv run --with fonttools --with brotli python scripts/prepare-fonts.py /tmp/buffer-iosevka.zip /tmp/buffer-turret

Plex originals must already be in public/fonts; see its SOURCES.md.
Generates small, renamed Iosevka derivatives under the original SIL OFL.
"""
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.recordingPen import DecomposingRecordingPen

root = Path(__file__).resolve().parents[1]
required = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", 'import {terminalGlyphs} from "./src/fonts.js"; process.stdout.write(JSON.stringify([...terminalGlyphs].map(c=>c.codePointAt(0))))'], cwd=root))
out = root / "public/fonts"
styles = ["Thin", "ExtraLight", "Light", "Regular", "Medium", "SemiBold", "Bold"]
archive = ZipFile(sys.argv[1])

def renamed(font, family, style):
    for name_id, value in [(1, family), (2, style), (3, family + "-" + style), (4, family + " " + style), (6, family.replace(" ", "") + "-" + style), (16, family), (17, style)]:
        font["name"].setName(value, name_id, 3, 1, 0x409)
        font["name"].setName(value, name_id, 1, 0, 0)

def save_subset(font, path, codes, family, style):
    options = subset.Options(); options.layout_features = ["ccmp", "mark", "mkmk"]; options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14, 16, 17]
    tool = subset.Subsetter(options=options); tool.populate(unicodes=codes); tool.subset(font)
    renamed(font, family, style); font.flavor = "woff2"; path.parent.mkdir(parents=True, exist_ok=True); font.save(path)

for i, style in enumerate([] if "--turret-only" in sys.argv else styles):
    raw = archive.read("WOFF2/IosevkaFixed-" + style + ".woff2")
    save_subset(TTFont(io.BytesIO(raw)), out / "iosevka-fixed" / ("BufferFixed-" + style + ".woff2"), set(required) | set(range(0x20, 0x250)), "Buffer Fixed", style)
    for kind, primary_path, family, sx, sy, dy in [
        ("Plex-" + style, out / "ibm-plex-mono" / ("IBMPlexMono-" + style + ".woff2"), "Buffer Plex Symbols", 1.2, 1, 0),
    ]:
        primary = TTFont(primary_path); font = TTFont(io.BytesIO(raw)); missing = set(required) - set(primary.getBestCmap())
        tool = subset.Subsetter(); tool.populate(unicodes=missing); tool.subset(font)
        # Scale outlines and advances together to preserve uniform cell metrics.
        glyph_set = font.getGlyphSet()
        transformed = {}
        for name in font.getGlyphOrder():
            recording = DecomposingRecordingPen(glyph_set); glyph_set[name].draw(recording)
            pen = TTGlyphPen(None); recording.replay(TransformPen(pen, (sx, 0, 0, sy, 0, dy))); transformed[name] = pen.glyph()
        for name, glyph in transformed.items(): font["glyf"][name] = glyph
        for name, (advance, lsb) in font["hmtx"].metrics.items(): font["hmtx"].metrics[name] = (round(advance * sx), round(lsb * sx))
        font["head"].unitsPerEm = primary["head"].unitsPerEm
        for table, fields in [("hhea", ["ascent", "descent", "lineGap"]), ("OS/2", ["sTypoAscender", "sTypoDescender", "sTypoLineGap", "usWinAscent", "usWinDescent"])]:
            for field in fields: setattr(font[table], field, getattr(primary[table], field))
        save_subset(font, out / "symbols" / (kind + ".woff2"), missing, family, style)

for style in ["ExtraLight", "Light", "Regular", "Medium", "Bold", "ExtraBold"]:
    font = TTFont(Path(sys.argv[2]) / ("TurretRoad-" + style + ".ttf")); primary_cmap = font.getBestCmap()
    # The upstream face is proportional. Keep outlines centered and fit wide
    # letters inside 0.64em; no runtime per-character boxes or font stretching.
    advance = 640
    glyph_set = font.getGlyphSet(); transformed = {}
    for name in font.getGlyphOrder():
        glyph = font["glyf"][name]
        if glyph.isComposite() or glyph.numberOfContours:
            glyph.recalcBounds(font["glyf"])
            width = glyph.xMax - glyph.xMin; sx = min(1, 600 / max(1, width)); dx = (advance - width * sx) / 2 - glyph.xMin * sx
            recording = DecomposingRecordingPen(glyph_set); glyph_set[name].draw(recording)
            pen = TTGlyphPen(None); recording.replay(TransformPen(pen, (sx, 0, 0, 1, dx, 0))); transformed[name] = pen.glyph()
    for name, glyph in transformed.items(): font["glyf"][name] = glyph
    for name in font.getGlyphOrder():
        if font["hmtx"].metrics[name][0] > 0:
            glyph = font["glyf"][name]; glyph.recalcBounds(font["glyf"])
            font["hmtx"].metrics[name] = (advance, getattr(glyph, "xMin", 0))
    font["post"].isFixedPitch = 1
    save_subset(font, out / "turret-road" / ("BufferRoadGrid-" + style + ".woff2"), set(required) | set(range(0x20, 0x250)), "Buffer Road Grid", style)
    primary = TTFont(out / "turret-road" / ("BufferRoadGrid-" + style + ".woff2"))
    symbols = TTFont(out / "iosevka-fixed" / ("BufferFixed-" + ("Bold" if style == "ExtraBold" else style) + ".woff2"))
    missing = set(required) - set(primary_cmap); tool = subset.Subsetter(); tool.populate(unicodes=missing); tool.subset(symbols)
    glyph_set = symbols.getGlyphSet(); transformed = {}
    for name in symbols.getGlyphOrder():
        recording = DecomposingRecordingPen(glyph_set); glyph_set[name].draw(recording)
        pen = TTGlyphPen(None); recording.replay(TransformPen(pen, (1.28, 0, 0, 1, 0, -47))); transformed[name] = pen.glyph()
    for name, glyph in transformed.items(): symbols["glyf"][name] = glyph
    for name, (width, lsb) in symbols["hmtx"].metrics.items(): symbols["hmtx"].metrics[name] = (round(width * 1.28), round(lsb * 1.28))
    symbols["OS/2"].usWeightClass = font["OS/2"].usWeightClass
    for table, fields in [("hhea", ["ascent", "descent", "lineGap"]), ("OS/2", ["sTypoAscender", "sTypoDescender", "sTypoLineGap", "usWinAscent", "usWinDescent"])]:
        for field in fields: setattr(symbols[table], field, getattr(primary[table], field))
    save_subset(symbols, out / "symbols" / ("Road-" + style + ".woff2"), missing, "Buffer Road Symbols", style)

manifest = []
for path in sorted(out.rglob("*.woff*")):
    if path.name.startswith("IosevkaFixed-"): continue
    font = TTFont(path); cmap = font.getBestCmap()
    manifest.append({"file": str(path.relative_to(out)), "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "bytes": path.stat().st_size,
                     "unitsPerEm": font["head"].unitsPerEm, "glyphs": {str(code): font["hmtx"].metrics[name][0] for code, name in cmap.items()}})
(out / "manifest.json").write_text(json.dumps(manifest, separators=(",", ":")) + "\n")
print("Validated assets:", len(manifest), "bytes:", sum(f["bytes"] for f in manifest))
