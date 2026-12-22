#!/usr/bin/env python3
"""Road graph, landmarks and the metro line for the Unreal runtime (BRCityDirector, C++).

  python3 tools/unreal/runtime_data.py  -> <UE project>/Content/BRData/roads.bin, meta.json

Unreal coordinates in centimetres: X = metres east * 100, Y = -(metres north) * 100 (the axis mapping build_city.py
measured), origin MG Road, same as the city map.
roads.bin: int32 count, then per way: uint8 class, uint8 flags, uint16 npoints, float32 half_width_cm, npoints * (float32 x, float32 y)."""
import json, math, os, struct

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.expanduser('~/Documents/Unreal Projects/BangaloreRushUE/Content/BRData')
LAT, LON = 12.9756, 77.6066
KX, KY = math.cos(math.radians(12.97)) * 111320.0, 110574.0
CX, CY = (LON - 77.6) * KX, (LAT - 12.97) * KY
raw = open(os.path.join(ROOT, 'js', 'ow-data.js')).read()
D = json.loads(raw[raw.index('{'):raw.rindex('}') + 1])
HALFW = [7.5, 7.0, 6.0, 5.0, 4.0, 3.4, 3.0, 2.6, 2.5]
def ue(x, y): return x * 100.0, -y * 100.0

os.makedirs(OUT, exist_ok=True)
buf = bytearray(); n = 0; mg = []; start = None
for r in D['roads']:
    c = r[0]; x = y = 0; pts = []
    for k in range(4, len(r), 2):
        x += r[k]; y += r[k + 1]; pts.append(ue(x - CX, y - CY))
    if len(pts) < 2: continue
    one = bool(r[3] & 1); half = max(HALFW[c], r[2] * 1.65 if r[2] else 0)
    if one and not r[2]: half = max(2.8, HALFW[c] * 0.62)
    if r[3] & 4: half = min(half, 4.2)
    buf += struct.pack('<BBHf', c, r[3] & 255, len(pts), half * 100.0)
    for p in pts: buf += struct.pack('<ff', *p)
    n += 1
    if c <= 3 and not (r[3] & 2) and not (r[3] & 1):   # player start: nearest main-road point to the origin (MG Road), left lane
        for i in range(len(pts) - 1):
            (ax, ay), (bx, by) = pts[i], pts[i + 1]; dx, dy = bx - ax, by - ay; L2 = dx * dx + dy * dy or 1
            t = max(0.0, min(1.0, -(ax * dx + ay * dy) / L2)); qx, qy = ax + dx * t, ay + dy * t; d = math.hypot(qx, qy)
            if (start is None or d < start[0]) and d > 3000:
                L = math.sqrt(L2); ux, uy = dx / L, dy / L; off = 0 if (r[3] & 1) else half * 40.0
                start = (d, qx + uy * off, qy - ux * off, math.degrees(math.atan2(uy, ux)))
    nm = D['names'][r[1]] if r[1] >= 0 else ''
    if nm == 'Mahatma Gandhi Road': mg.append(pts)
open(os.path.join(OUT, 'roads.bin'), 'wb').write(struct.pack('<i', n) + buf)

# metro: the Purple Line viaduct runs above MG Road. MG Road is two one-way carriageways running roughly east-west, so
# average all its points in 40 m bins along X (within the central stretch) into one centreline
bins = {}
for pts in mg:
    for i in range(len(pts) - 1):
        (ax, ay), (bx, by) = pts[i], pts[i + 1]; L = math.hypot(bx - ax, by - ay); k = max(1, int(L / 1000))
        for j in range(k + 1):
            x, y = ax + (bx - ax) * j / k, ay + (by - ay) * j / k
            if -200000 < x < 200000 and abs(y) < 60000: bins.setdefault(int(x // 4000), []).append(y)
line = [((k + 0.5) * 4000.0, sum(v) / len(v)) for k, v in sorted(bins.items())]
# landmarks: like the web open world, each stands just off its nearest road (pavement edge at half width + 3 m), its
# local -X facing the road. In Unreal: position in cm, yaw = -atan2(north, east) of the road-to-landmark direction.
allw = []
for r in D['roads']:
    x = y = 0; pts = []
    for k in range(4, len(r), 2): x += r[k]; y += r[k + 1]; pts.append((x, y))
    c = r[0]; half = max(HALFW[c], r[2] * 1.65 if r[2] else 0)
    if (r[3] & 1) and not r[2]: half = max(2.8, HALFW[c] * 0.62)
    if r[3] & 4: half = min(half, 4.2)
    allw.append((pts, half))
lms = []
for i, m in enumerate(D['marks']):
    mx, my = m[3], m[4]; best = None
    for pts, half in allw:
        if abs(pts[0][0] - mx) > 3000 or abs(pts[0][1] - my) > 3000: continue
        for a in range(len(pts) - 1):
            (ax, ay), (bx, by) = pts[a], pts[a + 1]; dx, dy = bx - ax, by - ay; L2 = dx * dx + dy * dy or 1
            t = max(0.0, min(1.0, ((mx - ax) * dx + (my - ay) * dy) / L2)); px, py = ax + dx * t, ay + dy * t
            d = math.hypot(mx - px, my - py)
            if d < 2500 and (best is None or d < best[0]): best = (d, px, py, dx, dy, half)
    if not best: continue
    d, px, py, sdx, sdy, half = best
    if d < 0.5: L = math.hypot(sdx, sdy) or 1; ux, uy = -sdy / L, sdx / L
    else: ux, uy = (mx - px) / d, (my - py) / d
    x, y = px + ux * (half + 3), py + uy * (half + 3); X, Y = ue(x - CX, y - CY)
    lms.append([i, round(X, 1), round(Y, 1), round(-math.degrees(math.atan2(uy, ux)), 2)])
marks = [[m[1], ue(m[3] - CX, m[4] - CY)] for m in D['marks']]
meta = {'metro': [[round(a, 1), round(b, 1)] for a, b in line],
        'marks': [[nm, round(p[0], 1), round(p[1], 1)] for nm, p in marks],
        'landmarks': lms,
        'start': [round(start[1], 1), round(start[2], 1), round(start[3], 2)]}
json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'))
L = sum(math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]) for i in range(len(line) - 1)) / 100
print('start', meta['start'], 'landmarks placed', len(lms)); print('ways %d, roads.bin %.1f MB, metro %d pts %.0f m, marks %d' % (n, (len(buf) + 4) / 1e6, len(line), L, len(marks)))
