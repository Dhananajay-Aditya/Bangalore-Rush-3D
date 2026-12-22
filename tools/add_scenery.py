#!/usr/bin/env python3
"""Real flyovers and real roadside scenery for every route stretch, from OpenStreetMap: updates js/routes-data.js.

  python3 tools/add_scenery.py

For each stretch (main and back road) the route line is sampled at 40 evenly spaced points. Each point gets a scenery
code that index.html turns into the roadside theme:
  F flyover   the route runs on an OpenStreetMap bridge (bridge=* on a main road, at least 150 m long), so the road is
              raised and the city drops away below it, exactly where Bengaluru's flyovers are
  G green     parks, gardens, lakes, woods, golf courses, campuses: the beautiful stretches
  U rough     industrial yards, construction sites, railway land, brownfield, quarries: the unfinished, untidy stretches
  T tech      IT parks and business parks
  S shops     commercial and retail land, and residential land fronting a main road (shops line Bengaluru's main roads)
  R houses    residential land on smaller roads
  .           no land-use data: the game keeps its usual scenery
Flyover names (from the bridge, or the road) go in `fl` as [first sample, last sample, name].
Overpass responses are cached in tools/overpass_bridges.json and tools/overpass_landuse.json.
Data (c) OpenStreetMap contributors, ODbL.
"""
import json, math, os, re, subprocess
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(os.path.dirname(HERE), 'js', 'routes-data.js')
BB = '12.78,77.48,13.13,77.78'
N = 40
Q_BRIDGE = f"""[out:json][timeout:180];
way["bridge"]["bridge"!="no"]["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link)$"]({BB});
out tags geom;"""
Q_LAND = f"""[out:json][timeout:300];
(
 way["landuse"~"^(residential|commercial|retail|industrial|construction|brownfield|railway|garages|landfill|quarry|forest|grass|meadow|recreation_ground|village_green|cemetery|orchard)$"]({BB});
 way["leisure"~"^(park|garden|golf_course|nature_reserve)$"]({BB});
 way["natural"~"^(water|wood|scrub|wetland)$"]({BB});
 way["amenity"~"^(university|college)$"]({BB});
);
out tags geom;"""
COS = math.cos(math.radians(12.97))
def xy(lat, lon): return ((lon - 77.6) * COS * 111320.0, (lat - 12.97) * 110570.0)   # metres
TECH = re.compile(r'tech|it park|business park|sez|manyata|bagmane|ecospace|eco ?world|itpl|embassy|rmz|global village|infosys|wipro|software|cyber', re.I)


def fetch(path, q):
    p = os.path.join(HERE, path)
    if not os.path.exists(p):
        out = subprocess.run(['curl', '-s', '-m', '320', '-A', 'BangaloreRush3D/1.0 (offline scenery generator)', '--data-urlencode', 'data=' + q,
                              'https://overpass-api.de/api/interpreter'], capture_output=True, check=True).stdout
        json.loads(out)
        open(p, 'wb').write(out)
    return json.load(open(p))


def land_class(t):
    lu, le, na, am = t.get('landuse'), t.get('leisure'), t.get('natural'), t.get('amenity')
    if le or na or am in ('university', 'college') or lu in ('forest', 'grass', 'meadow', 'recreation_ground', 'village_green', 'cemetery', 'orchard'):
        return 'G'
    if lu in ('industrial', 'construction', 'brownfield', 'railway', 'garages', 'landfill', 'quarry'): return 'U'
    if lu in ('commercial', 'retail'): return 'T' if TECH.search(t.get('name', '')) else 'S'
    if lu == 'residential': return 'R'
    return None


PRI = {'G': 5, 'U': 4, 'T': 3, 'S': 2, 'R': 1}
CELL = 400.0


class Grid:
    def __init__(self): self.c = defaultdict(list)
    def add(self, item, x0, y0, x1, y1):
        for i in range(int(math.floor(x0 / CELL)), int(math.floor(x1 / CELL)) + 1):
            for j in range(int(math.floor(y0 / CELL)), int(math.floor(y1 / CELL)) + 1):
                self.c[(i, j)].append(item)
    def near(self, x, y): return self.c.get((int(math.floor(x / CELL)), int(math.floor(y / CELL))), [])


def inside(poly, x, y):
    n, c = len(poly), False
    for i in range(n):
        x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / ((y2 - y1) or 1e-9) + x1: c = not c
    return c


def seg_dist(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay; L2 = dx * dx + dy * dy
    t = 0 if L2 == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / L2))
    return math.hypot(px - ax - dx * t, py - ay - dy * t), dx, dy


def resample(pts, n):
    P = [xy(a, b) for a, b in pts]; cum = [0.0]
    for i in range(1, len(P)): cum.append(cum[-1] + math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
    total, out, k = cum[-1] or 1.0, [], 0
    for s in range(n):
        d = total * (s + 0.5) / n
        while k < len(P) - 2 and cum[k + 1] < d: k += 1
        seg = (cum[k + 1] - cum[k]) or 1.0; t = (d - cum[k]) / seg
        x = P[k][0] + (P[k + 1][0] - P[k][0]) * t; y = P[k][1] + (P[k + 1][1] - P[k][1]) * t
        hx, hy = P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]; hl = math.hypot(hx, hy) or 1.0
        out.append((x, y, hx / hl, hy / hl))
    return out, total


def main():
    bridges, lands = Grid(), Grid()
    nb = 0
    for e in fetch('overpass_bridges.json', Q_BRIDGE).get('elements', []):
        g = e.get('geometry') or []
        if len(g) < 2: continue
        P = [xy(q['lat'], q['lon']) for q in g]
        length = sum(math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) for i in range(1, len(P)))
        t = e.get('tags', {})
        if length < 150: continue                     # culverts and small drain bridges are not flyovers
        name = t.get('bridge:name') or (t.get('name') if re.search(r'flyover|elevated|bridge|overpass|expressway', t.get('name', ''), re.I) else '')
        b = {'P': P, 'name': name}
        xs = [p[0] for p in P]; ys = [p[1] for p in P]
        bridges.add(b, min(xs) - 20, min(ys) - 20, max(xs) + 20, max(ys) + 20); nb += 1
    nl = 0
    for e in fetch('overpass_landuse.json', Q_LAND).get('elements', []):
        g = e.get('geometry') or []; c = land_class(e.get('tags', {}))
        if len(g) < 4 or not c: continue
        P = [xy(q['lat'], q['lon']) for q in g]
        xs = [p[0] for p in P]; ys = [p[1] for p in P]
        lands.add({'P': P, 'c': c, 'bb': (min(xs), min(ys), max(xs), max(ys))}, min(xs), min(ys), max(xs), max(ys)); nl += 1
    print('flyover bridges:', nb, ' land-use areas:', nl)

    def classify(x, y, hx, hy):
        best = None
        for off in (0.0, 35.0, -35.0):               # the road itself and 35 m to either side
            px, py = x - hy * off, y + hx * off
            for a in lands.near(px, py):
                x0, y0, x1, y1 = a['bb']
                if x0 <= px <= x1 and y0 <= py <= y1 and inside(a['P'], px, py):
                    if best is None or PRI[a['c']] > PRI[best]: best = a['c']
        return best or '.'

    def on_bridge(x, y, hx, hy):
        for b in bridges.near(x, y):
            P = b['P']
            for i in range(1, len(P)):
                d, dx, dy = seg_dist(x, y, P[i - 1][0], P[i - 1][1], P[i][0], P[i][1])
                if d < 9:
                    L = math.hypot(dx, dy) or 1.0
                    if abs((dx * hx + dy * hy) / L) > 0.85: return b
        return None

    src = open(DATA).read(); head, body = src.split('window.BLR_ROUTES = ', 1)
    routes = json.loads(body.rstrip().rstrip(';'))
    stats = defaultdict(int); flys = 0; names = defaultdict(int)
    for key, R in routes.items():
        for sg in R['segs']:
            for t in ('m', 'b'):
                road = sg.get(t)
                if not road or len(road.get('p', [])) < 2: continue
                samples, total = resample(road['p'], N)
                art = bool(road.get('ref')) or road.get('v', 0) >= 32 or t == 'm'
                codes, fl = [], []
                for i, (x, y, hx, hy) in enumerate(samples):
                    br = on_bridge(x, y, hx, hy)
                    if br:
                        codes.append('F')
                        rn = (road.get('rd') or [''])[0]
                        nm = br['name'] or (rn if re.search(r'flyover|elevated', rn, re.I) else (rn + ' Flyover').strip())
                        if fl and fl[-1][1] >= i - 2 and fl[-1][2] == nm: fl[-1][1] = i
                        else: fl.append([i, i, nm])
                        continue
                    c = classify(x, y, hx, hy)
                    if c == 'R' and art and (hash((key, i)) % 10) < 6: c = 'S'   # shops line the main roads
                    codes.append(c)
                fl = [f for f in fl if (f[1] - f[0] + 1) * total / N >= 150]      # at least 150 m of raised road
                keep = set(i for f in fl for i in range(f[0], f[1] + 1))
                codes = [c if c != 'F' or i in keep else '.' for i, c in enumerate(codes)]
                road['th'] = ''.join(codes); road['fl'] = fl
                for c in codes: stats[c] += 1
                flys += len(fl)
                for f in fl: names[f[2]] += 1
    with open(DATA, 'w') as f:
        f.write(head + 'window.BLR_ROUTES = '); json.dump(routes, f, separators=(',', ':')); f.write(';\n')
    tot = sum(stats.values()) or 1
    print('scenery mix:', {k: '%d%%' % round(100 * v / tot) for k, v in sorted(stats.items())})
    print('flyover runs on stretches:', flys, ' most common:', sorted(names.items(), key=lambda z: -z[1])[:14])


if __name__ == '__main__':
    main()
