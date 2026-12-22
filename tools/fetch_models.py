#!/usr/bin/env python3
"""Download free CC0 street props from Poly Haven (polyhaven.com, CC0: no attribution required, credited anyway) and
embed them in js/models-ext-data.js as glTF with data URIs, so the game also runs from a double-clicked file.
Textures are shrunk to 512 px (macOS `sips`) to keep the page light. Run: python3 tools/fetch_models.py
Downloads are cached in tools/model_src/; pass --fetch to download again."""
import base64, json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'tools', 'model_src')
OUT = os.path.join(ROOT, 'js', 'models-ext-data.js')
ASSETS = ['utility_box_01', 'rollershutter_door', 'old_tyre', 'Barrel_01', 'water_manhole_cover']
TEX = 512
UA = {'User-Agent': 'BangaloreRush-asset-fetch/1.0'}


def get(url, path):
    if os.path.exists(path) and '--fetch' not in sys.argv:
        return
    if not url.startswith('https://dl.polyhaven.org/') and not url.startswith('https://api.polyhaven.com/'):
        raise SystemExit('unexpected download host: ' + url)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['curl', '-sSfL', '--max-time', '120', '-A', UA['User-Agent'], '-o', path, url], check=True)   # curl: uses the system certificates


def pack(name):
    d = os.path.join(SRC, name)
    get('https://api.polyhaven.com/files/' + name, os.path.join(d, 'files.json'))
    k = json.load(open(os.path.join(d, 'files.json')))['gltf']['1k']['gltf']
    get(k['url'], os.path.join(d, 'model.gltf'))
    for rel, v in k['include'].items():
        rel = os.path.normpath(rel)
        if rel.startswith('..') or os.path.isabs(rel):
            raise SystemExit('bad path in listing: ' + rel)
        get(v['url'], os.path.join(d, rel))
    g = json.load(open(os.path.join(d, 'model.gltf')))
    for b in g.get('buffers', []):
        raw = open(os.path.join(d, os.path.normpath(b['uri'])), 'rb').read()
        b['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(raw).decode()
    for im in g.get('images', []):
        src = os.path.join(d, os.path.normpath(im['uri']))
        small = src + '.%d.jpg' % TEX
        if not os.path.exists(small):
            subprocess.run(['sips', '-Z', str(TEX), '-s', 'format', 'jpeg', '-s', 'formatOptions', '82', src, '--out', small], check=True, capture_output=True)
        im['uri'] = 'data:image/jpeg;base64,' + base64.b64encode(open(small, 'rb').read()).decode()
        im.pop('mimeType', None)
    return g


models = {n: pack(n) for n in ASSETS}
with open(OUT, 'w') as f:
    f.write('/* Street props from Poly Haven (polyhaven.com), CC0. Built by tools/fetch_models.py. */\n')
    f.write('window.BLR_GLTF = ' + json.dumps(models, separators=(',', ':')) + ';\n')
print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')
