"""Download the pinned terminal font inputs, verifying fonts and licenses.

python3 scripts/fetch-terminal-fonts.py /tmp/buffer-terminal-font-sources
Requires curl. Archives are read in memory; no archive paths are extracted.
"""
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tarfile

root = Path(__file__).resolve().parents[1]
sources = json.loads((root / 'public/fonts/terminal-sources.json').read_text())
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
downloads = {}

def download(url):
    if url not in downloads:
        downloads[url] = subprocess.check_output(['curl', '--fail', '--location', '--silent', '--show-error', '--max-time', '60', url])
    return downloads[url]

def store(name, data, expected):
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError('Input hash mismatch: ' + name)
    (out / name).write_bytes(data)

for source in sources:
    hashes = {**source['inputSha256'], source['licenseFile']: source['licenseSha256']}
    if source.get('archiveMembers'):
        data = download(source['sourceUrl'])
        if hashlib.sha256(data).hexdigest() != source['sourceSha256']:
            raise ValueError('Archive hash mismatch: ' + source['id'])
        with tarfile.open(fileobj=io.BytesIO(data), mode='r:*') as archive:
            for name, member in source['archiveMembers'].items():
                store(name, archive.extractfile(member).read(), hashes[name])
    else:
        for name, url in source['inputUrls'].items():
            store(name, download(url), hashes[name])
    print('Verified', source['name'], flush=True)
