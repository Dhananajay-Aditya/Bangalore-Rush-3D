#!/usr/bin/env python3
"""Where every roadside building and palm stands across all of Bangalore, for the Unreal city (instanced meshes).

  python3 tools/unreal/city_data.py        -> tools/unreal/city_instances.json

Same rules as the MG Road district (tools/blender/ue_district.py): buildings along both sides of every street
(except expressways and service lanes), chosen by OpenStreetMap land use, never on a road, in water or in a park, never
overlapping; palms along the main roads. Coordinates are metres east (x) and north (y) of MG Road (12.9756 N, 77.6066 E),
grouped by 1 km tile: {"tiles": {"tx,ty": {"bldg_shop": [[x, y, yaw_radians, width_scale], ...], ...}}}."""
import json, math, os, random

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LAT, LON = 12.9756, 77.6066
KX, KY = math.cos(math.radians(12.97)) * 111320.0, 110574.0
CX, CY = (LON - 77.6) * KX, (LAT - 12.97) * KY
raw = open(os.path.join(ROOT, 'js', 'ow-data.js')).read()
D = json.loads(raw[raw.index('{'):raw.rindex('}') + 1])
HALFW = [7.5, 7.0, 6.0, 5.0, 4.0, 3.4, 3.0, 2.6, 2.5]
random.seed(11)

ways = []
for r in D['roads']:
    c = r[0]; x = y = 0; pts = []
    for k in range(4, len(r), 2):
        x += r[k]; y += r[k + 1]; pts.append((x - CX, y - CY))
    one = bool(r[3] & 1); half = max(HALFW[c], r[2] * 1.65 if r[2] else 0)
    if one and not r[2]: half = max(2.8, HALFW[c] * 0.62)
    if r[3] & 4: half = min(half, 4.2)
    ways.append((c, half, pts, bool(r[3] & 2)))

# land use grid, decoded once into rows of characters
G = D['grid']; ZR = []
for row in G['rows']:
    out = []; i = 0
    while i < len(row):
        ch = row[i]; i += 1; n = ''
        while i < len(row) and row[i].isdigit(): n += row[i]; i += 1
        out.append(ch * (int(n) if n else 1))
    ZR.append(''.join(out))
def zone(x, y):
    c = int((x + CX - G['x0']) // G['cell']); rr = int((y + CY - G['y0']) // G['cell'])
    return ZR[rr][c] if 0 <= rr < len(ZR) and 0 <= c < len(ZR[rr]) else '.'

CELL = 25.0; SEG = {}
for wi, (c, half, pts, br) in enumerate(ways):
    for i in range(len(pts) - 1):
        (ax, ay), (bx, by) = pts[i], pts[i + 1]
        for gx in range(int(math.floor((min(ax, bx) - 12) / CELL)), int(math.floor((max(ax, bx) + 12) / CELL)) + 1):
            for gy in range(int(math.floor((min(ay, by) - 12) / CELL)), int(math.floor((max(ay, by) + 12) / CELL)) + 1):
                SEG.setdefault((gx, gy), []).append((wi, i))
def on_road(x, y, pad):
    for wi, i in SEG.get((int(math.floor(x / CELL)), int(math.floor(y / CELL))), ()):
        c, half, pts, br = ways[wi]; (ax, ay), (bx, by) = pts[i], pts[i + 1]; dx, dy = bx - ax, by - ay; L2 = dx * dx + dy * dy or 1
        t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / L2)); qx, qy = ax + dx * t - x, ay + dy * t - y
        if qx * qx + qy * qy < (half + pad) ** 2: return True
    return False

DEPTH = {'bldg_shop': 10.0, 'bldg_stilt': 11.0, 'bldg_tiled': 10.0, 'bldg_glass': 12.0}
occ = set(); tiles = {}; count = {}
def add(name, x, y, yaw, sc):
    t = tiles.setdefault('%d,%d' % (math.floor(x / 1000), math.floor(y / 1000)), {})
    t.setdefault(name, []).append([round(x, 2), round(y, 2), round(yaw, 4), round(sc, 3)]); count[name] = count.get(name, 0) + 1
def free(cx, cy, tx, ty, hx, hy):
    ox, oy = -ty, tx
    for a, b in ((0, 0), (-hx, -hy), (hx, -hy), (-hx, hy), (hx, hy)):
        px, py = cx + tx * a + ox * b, cy + ty * a + oy * b
        if on_road(px, py, 2.2) or zone(px, py) in 'GW' or (int(px // 3), int(py // 3)) in occ: return False
    return True
for wi, (c, half, pts, br) in enumerate(ways):
    if c in (0, 8) or br: continue
    for i in range(len(pts) - 1):
        (ax, ay), (bx, by) = pts[i], pts[i + 1]; L = math.hypot(bx - ax, by - ay)
        if L < 14: continue
        tx, ty = (bx - ax) / L, (by - ay) / L
        for side in (-1, 1):
            ox, oy = -ty * side, tx * side; s = 3.0 + random.random() * 3
            while s < L - 7:
                cx0, cy0 = ax + tx * s, ay + ty * s; z = zone(cx0 + ox * (half + 9), cy0 + oy * (half + 9)); r = random.random()
                name = ('bldg_shop' if r < 0.7 else 'bldg_glass') if z == 'C' else ('bldg_stilt' if r < 0.55 else 'bldg_tiled' if r < 0.75 else 'bldg_shop') if z in 'R.' else 'bldg_glass' if z == 'S' else 'bldg_shop' if z == 'I' and r < 0.3 else None
                if c <= 3 and name == 'bldg_tiled': name = 'bldg_shop'
                if not name: s += 8; continue
                fw = 6.1 * (0.95 + random.random() * 0.15); dp = DEPTH[name]; setb = half + 2.6 + (0.2 if name in ('bldg_shop', 'bldg_glass') else 1.5)
                fx, fy = cx0 + tx * fw / 2 + ox * setb, cy0 + ty * fw / 2 + oy * setb
                if free(fx + ox * dp / 2, fy + oy * dp / 2, tx, ty, fw / 2, dp / 2):
                    add(name, fx, fy, math.atan2(oy, ox), fw / 6.1)
                    for a in range(-int(fw / 2) - 1, int(fw / 2) + 2, 2):
                        for b in range(0, int(dp) + 2, 2): occ.add((int((fx + tx * a + ox * b) // 3), int((fy + ty * a + oy * b) // 3)))
                s += fw + 0.3
        if c <= 3:
            for k in range(int(L // 22)):
                sd = 1 if k % 2 else -1; s = 8 + k * 22; px, py = ax + tx * s - ty * sd * (half + 1.2), ay + ty * s + tx * sd * (half + 1.2)
                if not on_road(px, py, 0.6): add('palm', px, py, random.random() * 6.28, 0.8 + random.random() * 0.4)
    if wi % 20000 == 0: print('ways', wi, '/', len(ways), count, flush=True)
out = os.path.join(ROOT, 'tools', 'unreal', 'city_instances.json')
json.dump({'origin': [LAT, LON], 'tile': 1000, 'counts': count, 'tiles': tiles}, open(out, 'w'), separators=(',', ':'))
print('CITY', count, 'tiles', len(tiles), os.path.getsize(out) // 1024, 'KB')
