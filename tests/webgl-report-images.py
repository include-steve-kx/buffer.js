"""Lossless, nearest-neighbor detail crops of the frozen comparison PNGs.

Requires ffmpeg, used only for report assets, never the application.
"""
import json
import shutil
import subprocess
from pathlib import Path

root = Path('docs/images/webgl')
metadata = json.loads((root / 'comparison.json').read_text())
ffmpeg = shutil.which('ffmpeg')
if not ffmpeg:
    raise SystemExit('Install ffmpeg to regenerate the optional detail crops.')


def crop(source, target, x, y, width, height):
    subprocess.run([
        ffmpeg, '-hide_banner', '-loglevel', 'error', '-y', '-i', str(root / source),
        '-vf', f'crop={width}:{height}:{x}:{y},scale=iw*2:ih*2:flags=neighbor',
        '-frames:v', '1', '-threads', '1', '-update', '1', str(root / target),
    ], check=True)


for item in metadata['fontMetrics']:
    g = item['geometry']
    x, y = round(g['x'] * 2), round(g['y'] * 2)
    width, height = round(g['width'] * 20), round(g['height'] * 2)
    for backend in ('html', 'webgl2'):
        stem = f"font-{item['font']}-{backend}"
        crop(stem + '.png', stem + '-detail.png', x, y, width, height)

for preset in ('original', 'soft'):
    for backend in ('html', 'webgl2'):
        stem = f'{preset}-{backend}'
        crop(stem + '.png', stem + '-detail.png', 1770, 1200, 150, 90)

print('Created 12 detail crops at 2x; no new browser rendering or smoothing.')
