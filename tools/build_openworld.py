#!/usr/bin/env python3
"""Build js/ow-data.js for the open-world Freestyle mode: Bangalore's real road network, lakes and parks from
OpenStreetMap (ODbL, (c) OpenStreetMap contributors), plus land-use zones for the roadside buildings.

  python3 tools/build_openworld.py            (Overpass responses are cached in tools/ow_src/; --fetch refetches)

Coordinates are metres east (x) and north (y) of 12.97 N, 77.60 E. Each road is quantised to 1 m, simplified
(Ramer-Douglas-Peucker) and delta-encoded to keep the file small enough to embed."""
import json, math, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'tools', 'ow_src')
OUT = os.path.join(ROOT, 'js', 'ow-data.js')
BBOX = (12.84, 77.46, 13.12, 77.80)            # south, west, north, east: the whole city inside the ORR and well beyond
TILES = 4
LAT0, LON0 = 12.97, 77.60
KX, KY = math.cos(math.radians(LAT0)) * 111320.0, 110574.0
CLASS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service']
LINK = {'motorway_link': 'motorway', 'trunk_link': 'trunk', 'primary_link': 'primary', 'secondary_link': 'secondary', 'tertiary_link': 'tertiary'}
TOL = {0: 2.0, 1: 2.0, 2: 2.0, 3: 2.5, 4: 2.5, 5: 3.0, 6: 3.0, 7: 3.0, 8: 3.0}
ROADQ = '[out:json][timeout:180];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|unclassified|residential|living_street)$"](%s);out tags geom;'
AREAQ = ('[out:json][timeout:180];(way["natural"="water"](%s);way["landuse"~"^(reservoir|basin|grass|recreation_ground|forest|commercial|retail|industrial|residential|military|cemetery|railway|construction|brownfield)$"](%s);'
         'way["leisure"~"^(park|garden|stadium|golf_course)$"](%s);way["amenity"~"^(university|college|school|hospital)$"](%s););out tags geom;')


MIRRORS = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.private.coffee/api/interpreter']


def xy(lat, lon):
    return ((lon - LON0) * KX, (lat - LAT0) * KY)


def overpass(q, path):
    if os.path.exists(path) and '--fetch' not in sys.argv:
        return json.load(open(path))
    if '--cached-only' in sys.argv:
        return {'elements': []}
    os.makedirs(SRC, exist_ok=True)
    for attempt in range(8):
        url = MIRRORS[attempt % len(MIRRORS)]
        out = subprocess.run(['curl', '-sS', '-m', '240', '-A', 'BangaloreRush3D/1.0 (offline map builder)', '--data-urlencode', 'data=' + q,
                              url], capture_output=True).stdout
        try:
            d = json.loads(out)
            if 'elements' not in d:
                raise ValueError
            json.dump(d, open(path, 'w'))
            subprocess.run(['sleep', '3'])
            return d
        except ValueError:
            print('  overpass busy, retrying', file=sys.stderr)
            subprocess.run(['sleep', str(10 * (attempt + 1))])
    raise SystemExit('Overpass failed for ' + path)


def rdp(pts, tol):
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True; stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop(); ax, ay = pts[a]; bx, by = pts[b]; dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy) or 1e-9
        best, bi = -1, -1
        for i in range(a + 1, b):
            d = abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True; stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


def enc(pts):
    out, px, py = [], 0, 0
    for x, y in pts:
        x, y = int(round(x)), int(round(y)); out += [x - px, y - py]; px, py = x, y
    return out


def tiles():
    s, w, n, e = BBOX
    for i in range(TILES):
        for j in range(TILES):
            yield i, j, '%.4f,%.4f,%.4f,%.4f' % (s + (n - s) * i / TILES, w + (e - w) * j / TILES, s + (n - s) * (i + 1) / TILES, w + (e - w) * (j + 1) / TILES)


names, nameIx = [], {}
def nid(t):
    n = (t.get('name') or t.get('name:en') or '').strip()[:60]
    if not n:
        return -1
    if n not in nameIx:
        nameIx[n] = len(names); names.append(n)
    return nameIx[n]


roads, seen = [], set()
for i, j, bb in tiles():
    d = overpass(ROADQ % bb, os.path.join(SRC, 'roads_%d_%d.json' % (i, j)))
    for el in d.get('elements', []):
        if el['id'] in seen or 'geometry' not in el:
            continue
        seen.add(el['id']); t = el.get('tags', {}); hw = t.get('highway', '')
        c = CLASS.index(LINK.get(hw, hw)) if LINK.get(hw, hw) in CLASS else 6
        pts = rdp([xy(g['lat'], g['lon']) for g in el['geometry'] if g], TOL[c])
        if len(pts) < 2:
            continue
        try:
            lanes = max(1, min(8, int(str(t.get('lanes', '0')).split(';')[0])))
        except ValueError:
            lanes = 0
        flags = (1 if t.get('oneway') in ('yes', '1', 'true') or hw in ('motorway', 'motorway_link') else 0) | (2 if t.get('bridge') in ('yes', 'viaduct') else 0) | (4 if hw in LINK else 0) | (8 if t.get('tunnel') in ('yes', 'building_passage') else 0)
        roads.append([c, nid(t), lanes, flags] + enc(pts))

# land use, water and parks: rasterised to a 40 m grid (one letter per cell, run-length encoded per row)
CELL = 40.0
x0, y0 = xy(BBOX[0], BBOX[1]); x1, y1 = xy(BBOX[2], BBOX[3])
GW, GH = int((x1 - x0) / CELL) + 1, int((y1 - y0) / CELL) + 1
grid = [bytearray(b'.' * GW) for _ in range(GH)]
RANK = {'.': 0, 'R': 1, 'C': 2, 'I': 2, 'U': 2, 'S': 3, 'G': 4, 'W': 5}
def zone(t):
    if t.get('natural') == 'water' or t.get('landuse') in ('reservoir', 'basin'):
        return 'W'
    if t.get('leisure') in ('park', 'garden', 'golf_course') or t.get('landuse') in ('grass', 'recreation_ground', 'forest', 'cemetery', 'military'):
        return 'G'
    if t.get('landuse') in ('commercial', 'retail'):
        return 'C'
    if t.get('landuse') in ('industrial', 'railway', 'construction', 'brownfield'):
        return 'I'
    if t.get('amenity') in ('university', 'college', 'school', 'hospital') or t.get('leisure') == 'stadium':
        return 'S'
    if t.get('landuse') == 'residential':
        return 'R'
    return None
def fill(poly, z):
    ys = [p[1] for p in poly]; r0 = max(0, int((min(ys) - y0) / CELL)); r1 = min(GH - 1, int((max(ys) - y0) / CELL))
    for r in range(r0, r1 + 1):
        yc = y0 + (r + 0.5) * CELL; xs = []
        for k in range(len(poly)):
            (ax, ay), (bx, by) = poly[k], poly[(k + 1) % len(poly)]
            if (ay <= yc < by) or (by <= yc < ay):
                xs.append(ax + (yc - ay) * (bx - ax) / (by - ay))
        xs.sort()
        for a, b in zip(xs[0::2], xs[1::2]):
            for c in range(max(0, int((a - x0) / CELL + 0.5)), min(GW - 1, int((b - x0) / CELL - 0.5)) + 1):
                if RANK[z] >= RANK[chr(grid[r][c])]:
                    grid[r][c] = ord(z)
seenA = set()
for i, j, bb in tiles():
    d = overpass(AREAQ % (bb, bb, bb, bb), os.path.join(SRC, 'areas_%d_%d.json' % (i, j)))
    for el in d.get('elements', []):
        if el['id'] in seenA or 'geometry' not in el:
            continue
        seenA.add(el['id']); z = zone(el.get('tags', {}))
        if z and len(el['geometry']) >= 3:
            fill([xy(g['lat'], g['lon']) for g in el['geometry'] if g], z)
rows = []
for r in range(GH):
    row, out, k = grid[r].decode(), [], 0
    while k < GW:
        m = k
        while m < GW and row[m] == row[k]:
            m += 1
        out.append(row[k] + (str(m - k) if m - k > 1 else '')); k = m
    rows.append(''.join(out))

# landmarks with their own models, at their real coordinates (same list the race routes use)
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import add_landmarks as AL                     # noqa: E402  (its module body only defines data and functions)
marks = []
for row in AL.SPECIAL:
    n, kn, la, lo, k = row[:5]; x, y = xy(la, lo); marks.append([k, n, kn, round(x), round(y)])
for row in AL.FAMOUS:
    n, kn, la, lo = row[:4]; x, y = xy(la, lo); marks.append(['eatery', n, kn, round(x), round(y)])

places = []
for el in json.load(open(os.path.join(ROOT, 'tools', 'overpass_places.json'))).get('elements', []):
    t = el.get('tags', {}); pl = t.get('place'); la, lo = el.get('lat'), el.get('lon')
    if pl in ('suburb', 'town', 'quarter', 'neighbourhood') and t.get('name') and la and BBOX[0] <= la <= BBOX[2] and BBOX[1] <= lo <= BBOX[3]:
        x, y = xy(la, lo); places.append([t['name'][:40], round(x), round(y), 1 if pl in ('suburb', 'town') else 0])
data = {'v': 1, 'places': places, 'origin': [LAT0, LON0], 'names': names, 'roads': roads,
        'grid': {'x0': round(x0), 'y0': round(y0), 'cell': CELL, 'w': GW, 'h': GH, 'rows': rows}, 'marks': marks}
with open(OUT, 'w') as f:
    f.write('/* Open-world Bangalore for Freestyle. Roads, water, parks and land use (c) OpenStreetMap contributors, ODbL.\n'
            '   Built by tools/build_openworld.py. */\nwindow.BLR_OW = ' + json.dumps(data, separators=(',', ':'), ensure_ascii=False) + ';\n')
print('roads', len(roads), 'names', len(names), 'grid', GW, 'x', GH, 'marks', len(marks), '->', os.path.getsize(OUT) // 1024, 'KB')
