"""Build terminal font subsets from pinned inputs; see public/fonts/TERMINAL-SOURCES.md.

uv run --with fonttools --with brotli python scripts/prepare-terminal-fonts.py INPUT_DIRECTORY IOSEVKA_ARCHIVE
"""
import hashlib
from copy import deepcopy
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
from zipfile import ZipFile
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen

root = Path(__file__).resolve().parents[1]
inputs = Path(sys.argv[1]); archive_path = Path(sys.argv[2])
if hashlib.sha256(archive_path.read_bytes()).hexdigest() != 'd75ecd46fa0e77ee7b164d8a235b57b1a591c34a9da8231988610a506a5e6c82':
    raise ValueError('Iosevka source archive hash mismatch')
archive = ZipFile(archive_path)
sources = json.loads((root / 'public/fonts/terminal-sources.json').read_text())
required = set(json.loads(subprocess.check_output(['node', '--input-type=module', '-e', 'import {terminalGlyphs} from "./src/fonts.js";process.stdout.write(JSON.stringify([...terminalGlyphs].map(c=>c.codePointAt(0))))'], cwd=root)))
out = root / 'public/fonts'
styles = {100:'Thin',200:'ExtraLight',300:'Light',400:'Regular',500:'Medium',600:'SemiBold',700:'Bold',800:'ExtraBold',900:'Black'}

def digest(path): return hashlib.sha256(path.read_bytes()).hexdigest()

def rename(font, family, style):
    ids = {1,2,3,4,6,16,17}
    font['name'].names = [name for name in font['name'].names if name.nameID not in ids]
    for key,value in [(1,family),(2,style),(3,family+'-'+style),(4,family+' '+style),(6,family.replace(' ','')+'-'+style),(16,family),(17,style)]:
        font['name'].setName(value,key,3,1,0x409); font['name'].setName(value,key,1,0,0)

def save(font, path, family, weight, codes):
    options = subset.Options(); options.layout_features = ['ccmp','mark','mkmk']; options.name_IDs = [0,1,2,3,4,5,6,13,14,16,17]
    tool = subset.Subsetter(options=options); tool.populate(unicodes=codes); tool.subset(font)
    rename(font,family,styles[weight]); font['OS/2'].usWeightClass = weight
    font['post'].isFixedPitch = 1; font.flavor = 'woff2'; font.recalcTimestamp = False; path.parent.mkdir(parents=True,exist_ok=True); font.save(path)

symbol_cache = {}
def symbol_source(weight):
    if weight not in symbol_cache:
        # Reuse the checked-in Iosevka subsets instead of repeatedly decoding
        # the enormous upstream family. Only 800/900 need the source archive.
        prepared = out / f'iosevka-fixed/BufferFixed-{styles[weight]}.woff2'
        name = 'Heavy' if weight == 900 else styles[weight]
        font = TTFont(prepared) if prepared.exists() else TTFont(io.BytesIO(archive.read('WOFF2/IosevkaFixed-'+name+'.woff2')))
        tool = subset.Subsetter(); tool.populate(unicodes=required); tool.subset(font)
        symbol_cache[weight] = font
    return deepcopy(symbol_cache[weight])

profiles = []
for index,item in enumerate(sources,1):
    for filename,expected in item['inputSha256'].items():
        if digest(inputs/filename) != expected: raise ValueError('Source hash mismatch: '+filename)
    if digest(inputs/item['licenseFile']) != item['licenseSha256']: raise ValueError('License hash mismatch')
    license_id = 'victor-mono' if item['id'] == 'victor-mono-italic' else item['id']
    shutil.copyfile(inputs/item['licenseFile'],root/'public/licenses'/('Terminal-'+license_id+'.txt'))
    family = f'Buffer Terminal {index:02}'
    supplement_family = f'Buffer Terminal Symbols {index:02}'
    files = {}; primaries = {}; missing = False
    for weight in item['weights']:
        font = TTFont(inputs/item['sourceFiles'][str(weight)])
        if 'fvar' in font:
            raise ValueError('Expected the pinned static face at weight '+str(weight))
        # Fontsource's files retain distinct Thin/ExtraLight outlines but some
        # legacy OS/2 records clamp their class to 250. save() registers the
        # package's declared CSS weight without modifying stroke geometry.
        cmap = font.getBestCmap(); advance = font['hmtx'].metrics[cmap[77]][0]
        # A few extended symbols in otherwise monospaced fonts have a different
        # advance. Normalize their cells offline, never with per-character DOM.
        for code,name in cmap.items():
            if code in required or font['hmtx'].metrics[name][0] > 0:
                font['hmtx'].metrics[name] = (advance,font['hmtx'].metrics[name][1])
        filename = f'terminal/{item["id"]}/BufferTerminal-{styles[weight]}.woff2'
        save(font,out/filename,family,weight,required | set(range(0x20,0x250)))
        primary = TTFont(out/filename); files[weight] = filename; primaries[weight] = primary
        missing |= bool(required - set(primary.getBestCmap()))
    supplement_files = {}
    if missing:
        for weight,primary in primaries.items():
            font = symbol_source(weight); source_em = font['head'].unitsPerEm
            target_em = primary['head'].unitsPerEm; advance = primary['hmtx'].metrics[primary.getBestCmap()[77]][0]
            source_advance = font['hmtx'].metrics[font.getBestCmap()[77]][0]
            sx,sy = advance/source_advance,target_em/source_em
            tool = subset.Subsetter(); tool.populate(unicodes=required); tool.subset(font)
            glyph_set = font.getGlyphSet(); transformed = {}
            for name in font.getGlyphOrder():
                recording = DecomposingRecordingPen(glyph_set); glyph_set[name].draw(recording)
                pen = TTGlyphPen(None); recording.replay(TransformPen(pen,(sx,0,0,sy,0,0))); transformed[name] = pen.glyph()
            for name,glyph in transformed.items(): font['glyf'][name] = glyph
            for name,(width,lsb) in font['hmtx'].metrics.items(): font['hmtx'].metrics[name] = (advance if width else 0,round(lsb*sx))
            font['head'].unitsPerEm = target_em
            for table,fields in [('hhea',['ascent','descent','lineGap']),('OS/2',['sTypoAscender','sTypoDescender','sTypoLineGap','usWinAscent','usWinDescent'])]:
                for field in fields:setattr(font[table],field,getattr(primary[table],field))
            filename = f'symbols/Terminal-{index:02}-{styles[weight]}.woff2'
            save(font,out/filename,supplement_family,weight,required); supplement_files[weight] = filename
    primary = primaries[item['default']]
    line_ratio = (primary['hhea'].ascent-primary['hhea'].descent+primary['hhea'].lineGap)/primary['head'].unitsPerEm
    profile = dict(id=item['id'],name=item['name'],family=family,weights=item['weights'],defaultWeight=item['default'],lineRatio=line_ratio,files=files,
        note=('Cursive italic letterforms, prepared for the terminal grid.' if item['id'].endswith('italic') else 'Terminal subset with genuine '+('Regular and Bold weights.' if item['weights']==[400,700] else 'Regular weight.' if item['weights']==[400] else 'weights; Light is the default.')))
    if supplement_files:profile['supplement'] = dict(family=supplement_family,files=supplement_files)
    profiles.append(profile)
    print(item['name'],item['weights'],'advance/em',primary['hmtx'].metrics[primary.getBestCmap()[77]][0]/primary['head'].unitsPerEm,'lineRatio',line_ratio,flush=True)

(root/'src/terminal-fonts.js').write_text('// Generated by scripts/prepare-terminal-fonts.py. Source and license records: public/fonts/terminal-sources.json.\nexport const terminalFonts = '+json.dumps(profiles,indent=2)+';\n')
manifest = []
for path in sorted(out.rglob('*.woff2')):
    if path.name.startswith('IosevkaFixed-'):continue
    font = TTFont(path); cmap = font.getBestCmap()
    manifest.append(dict(file=str(path.relative_to(out)),sha256=digest(path),bytes=path.stat().st_size,unitsPerEm=font['head'].unitsPerEm,glyphs={str(code):font['hmtx'].metrics[name][0] for code,name in cmap.items()}))
(out/'manifest.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
print('Catalog profiles:',len(profiles),'total font assets:',len(manifest),'bytes:',sum(item['bytes'] for item in manifest))
