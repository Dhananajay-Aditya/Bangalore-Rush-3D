#!/usr/bin/env python3
"""Real shops, bakeries, pubs, restobars and eateries along every route, from OpenStreetMap.

  python3 tools/add_pois.py

Writes js/pois-data.js (window.BLR_POI: one [type, name] per business, shared by all routes) and adds `sh` to every
stretch in js/routes-data.js: [fraction along the stretch, side (-1 left, 1 right), business index], for named
businesses within about 30 m of the road. The game turns the roadside block at that spot into a storefront of the
right kind with the business's real name on its board. Types:
  p pub / bar / brewpub / restobar   b bakery / sweets   r restaurant   c cafe / ice cream   f darshini / fast food
  w wine shop   m pharmacy   o mobiles / electronics   g grocery / supermarket   j jewellers   x clothes / tailor
  s salon   h hardware / paints   e opticals
The Overpass response is cached in tools/overpass_pois.json. Data (c) OpenStreetMap contributors, ODbL.
"""
import json, math, os, re, subprocess
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DATA = os.path.join(ROOT, 'js', 'routes-data.js')
OUT = os.path.join(ROOT, 'js', 'pois-data.js')
CACHE = os.path.join(HERE, 'overpass_pois.json')
BB = '12.78,77.48,13.13,77.78'
Q = f"""[out:json][timeout:240];
(
 nwr["name"]["amenity"~"^(pub|bar|biergarten|restaurant|cafe|ice_cream|fast_food|pharmacy)$"]({BB});
 nwr["name"]["shop"~"^(bakery|pastry|confectionery|alcohol|beverages|wine|chemist|mobile_phone|electronics|computer|supermarket|convenience|greengrocer|general|jewelry|clothes|shoes|boutique|fabric|tailor|hairdresser|beauty|hardware|doityourself|paint|optician)$"]({BB});
);
out tags center;"""
SHOP = {'bakery': 'b', 'pastry': 'b', 'confectionery': 'b', 'alcohol': 'w', 'beverages': 'w', 'wine': 'w', 'chemist': 'm',
        'mobile_phone': 'o', 'electronics': 'o', 'computer': 'o', 'supermarket': 'g', 'convenience': 'g', 'greengrocer': 'g', 'general': 'g',
        'jewelry': 'j', 'clothes': 'x', 'shoes': 'x', 'boutique': 'x', 'fabric': 'x', 'tailor': 'x', 'hairdresser': 's', 'beauty': 's',
        'hardware': 'h', 'doityourself': 'h', 'paint': 'h', 'optician': 'e'}
AMEN = {'pub': 'p', 'bar': 'p', 'biergarten': 'p', 'restaurant': 'r', 'cafe': 'c', 'ice_cream': 'c', 'fast_food': 'f', 'pharmacy': 'm'}
BARRY = re.compile(r'\b(pub|bar|brew|brewery|brewpub|lounge|taproom|tap room|restobar|resto-bar)\b', re.I)
RANK = {'p': 0, 'b': 1, 'r': 2, 'f': 2, 'c': 2, 'w': 3}           # pubs, bakeries and eateries first, as on Bengaluru's streets
MAX_PER_ROAD, NEAR_M, MIN_GAP = 18, 30.0, 0.02
COS = math.cos(math.radians(12.97))
def xy(lat, lon): return ((lon - 77.6) * COS * 111320.0, (lat - 12.97) * 110570.0)


def kind(t):
    a, s = t.get('amenity'), t.get('shop')
    if a == 'restaurant' and BARRY.search(t.get('name', '')): return 'p'          # Bengaluru's restobars
    return AMEN.get(a) or SHOP.get(s)


def main():
    if not os.path.exists(CACHE):
        out = subprocess.run(['curl', '-s', '-m', '260', '-A', 'BangaloreRush3D/1.0 (offline scenery generator)', '--data-urlencode', 'data=' + Q,
                              'https://overpass-api.de/api/interpreter'], capture_output=True, check=True).stdout
        json.loads(out); open(CACHE, 'wb').write(out)
    pois, grid = [], defaultdict(list)
    for e in json.load(open(CACHE)).get('elements', []):
        t = e.get('tags', {}); k = kind(t); c = e.get('center') or ({'lat': e['lat'], 'lon': e['lon']} if 'lat' in e else None)
        n = (t.get('name:en') or t.get('name') or '').strip()
        if not k or not c or not n or len(n) > 34: continue
        x, y = xy(c['lat'], c['lon'])
        pois.append({'k': k, 'n': n, 'x': x, 'y': y})
        grid[(int(x // 200), int(y // 200))].append(len(pois) - 1)
    print('named businesses in Bengaluru:', len(pois))

    src = open(DATA).read(); head, body = src.split('window.BLR_ROUTES = ', 1)
    routes = json.loads(body.rstrip().rstrip(';'))
    used, table = {}, []
    placed = 0; mix = defaultdict(int)
    for R in routes.values():
        for sg in R['segs']:
            for side in ('m', 'b'):
                road = sg.get(side)
                if not road or len(road.get('p', [])) < 2: continue
                P = [xy(a, b) for a, b in road['p']]; cum = [0.0]
                for i in range(1, len(P)): cum.append(cum[-1] + math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
                total = cum[-1] or 1.0
                cand = {}
                for i in range(len(P) - 1):
                    ax, ay = P[i]; dx, dy = P[i + 1][0] - ax, P[i + 1][1] - ay; L2 = dx * dx + dy * dy
                    if L2 == 0: continue
                    for gx in range(int(min(ax, ax + dx) // 200) - 1, int(max(ax, ax + dx) // 200) + 2):
                        for gy in range(int(min(ay, ay + dy) // 200) - 1, int(max(ay, ay + dy) // 200) + 2):
                            for pi in grid.get((gx, gy), []):
                                q = pois[pi]
                                tt = max(0.0, min(1.0, ((q['x'] - ax) * dx + (q['y'] - ay) * dy) / L2))
                                wx, wy = q['x'] - ax - dx * tt, q['y'] - ay - dy * tt; d = math.hypot(wx, wy)
                                if d > NEAR_M: continue
                                f = (cum[i] + math.sqrt(L2) * tt) / total
                                if 0.05 < f < 0.95 and (pi not in cand or d < cand[pi][1]):
                                    cand[pi] = (f, d, -1 if dx * wy - dy * wx > 0 else 1)
                order = sorted(cand.items(), key=lambda kv: (RANK.get(pois[kv[0]]['k'], 4), kv[1][1]))
                picked = []
                for pi, (f, d, s) in order:
                    if all(abs(f - o[0]) > MIN_GAP or s != o[1] for o in picked): picked.append((f, s, pi))
                    if len(picked) >= MAX_PER_ROAD: break
                sh = []
                for f, s, pi in sorted(picked):
                    if pi not in used: used[pi] = len(table); table.append([pois[pi]['k'], pois[pi]['n']])
                    sh.append([round(f, 3), s, used[pi]]); mix[pois[pi]['k']] += 1
                road['sh'] = sh; placed += len(sh)
    with open(DATA, 'w') as f:
        f.write(head + 'window.BLR_ROUTES = '); json.dump(routes, f, separators=(',', ':')); f.write(';\n')
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('/* Real Bengaluru businesses along the routes (generated by tools/add_pois.py): [type, name].\n'
                '   Data (c) OpenStreetMap contributors, ODbL. */\nwindow.BLR_POI = ')
        json.dump(table, f, ensure_ascii=False, separators=(',', ':')); f.write(';\n')
    print('placed', placed, 'storefronts using', len(table), 'businesses; mix', dict(sorted(mix.items(), key=lambda z: -z[1])))


if __name__ == '__main__':
    main()
