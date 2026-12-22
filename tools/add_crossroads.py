#!/usr/bin/env python3
"""The real cross road at every checkpoint junction, from OpenStreetMap: adds `x` to the checkpoints in js/routes-data.js.

  python3 tools/add_crossroads.py

At each signal (the start and every checkpoint, not the finish), at the point where the route leaves the junction, the cross traffic in the game needs a road to drive on.
For every route and checkpoint this finds the OpenStreetMap road that really crosses there: a road within 70 m of the
junction that meets the route at more than about 50 degrees and is not the route's own road, preferring the bigger
road class. It stores [name, Kannada name, lanes, divided]: lanes from the lanes=* tag, or the usual count for the road
class; divided when it has 4+ lanes or is mapped as two one-way carriageways. Junctions with no such road get a typical
two-lane cross street. Kannada names come from name:kn tags (and the cached tools/overpass_kn.json, see build_signs.py).
The Overpass response is cached in tools/overpass_cross.json. Data (c) OpenStreetMap contributors, ODbL.
"""
import json, math, os, subprocess
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(os.path.dirname(HERE), 'js', 'routes-data.js')
CACHE = os.path.join(HERE, 'overpass_cross.json')
CLASS = {'motorway': 6, 'trunk': 6, 'primary': 5, 'secondary': 4, 'tertiary': 3, 'unclassified': 2, 'residential': 2, 'living_street': 1, 'service': 1,
         'trunk_link': 2, 'primary_link': 2, 'secondary_link': 2, 'tertiary_link': 2}
LANES = {6: 6, 5: 4, 4: 4, 3: 2, 2: 2, 1: 2}
COS = math.cos(math.radians(12.97))
def xy(lat, lon): return ((lon - 77.6) * COS * 111320.0, (lat - 12.97) * 110570.0)


def kn_map():
    p = os.path.join(HERE, 'overpass_kn.json')
    if not os.path.exists(p): return {}
    votes = defaultdict(Counter)
    for e in json.load(open(p)).get('elements', []):
        t = e.get('tags', {}); k = t.get('name:kn')
        if k and t.get('name'): votes[t['name']][k] += 1
    return {n: c.most_common(1)[0][0] for n, c in votes.items()}


def heading(pts, at_start):
    P = [xy(a, b) for a, b in (pts[:6] if at_start else pts[-6:])]
    dx, dy = P[-1][0] - P[0][0], P[-1][1] - P[0][1]; L = math.hypot(dx, dy) or 1.0
    return dx / L, dy / L


def main():
    src = open(DATA).read(); head, body = src.split('window.BLR_ROUTES = ', 1)
    routes = json.loads(body.rstrip().rstrip(';'))
    def junction(R, i):                                 # where the stretch leaves the signal, on the road itself
        sg = R['segs'][min(i, len(R['segs']) - 1)]['m']['p']
        return sg[0]
    pts = {}
    for R in routes.values():
        for i in range(len(R['cps']) - 1): la, lo = junction(R, i); pts[(round(la, 5), round(lo, 5))] = 1
    if not os.path.exists(CACHE):                      # nearby junctions merged; asked in batches so the public server copes
        keys = sorted(set((round(la, 4), round(lo, 4)) for la, lo in pts)); elements, seen = [], set()
        for bi in range(0, len(keys), 80):
            q = '[out:json][timeout:240];(' + ''.join('way(around:70,%s,%s)["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|trunk_link|primary_link|secondary_link|tertiary_link)$"];' % k for k in keys[bi:bi + 80]) + ');out tags geom;'
            got = None
            for attempt in range(3):
                for ep in ('https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'):
                    raw = subprocess.run(['curl', '-s', '-m', '280', '-A', 'BangaloreRush3D/1.0 (offline junction generator)', '--data-urlencode', 'data=' + q, ep], capture_output=True).stdout
                    try: got = json.loads(raw); break       # mirrors of the same OpenStreetMap data
                    except ValueError: pass
                if got: break
            if not got: raise SystemExit('Overpass is not answering; try again later.')
            for e in got.get('elements', []):
                if e['id'] not in seen: seen.add(e['id']); elements.append(e)
            print('batch', bi // 80 + 1, 'of', (len(keys) + 79) // 80, 'ways so far', len(elements), flush=True)
        json.dump({'elements': elements}, open(CACHE, 'w'))
    ways = []
    for e in json.load(open(CACHE)).get('elements', []):
        g = e.get('geometry') or []; t = e.get('tags', {})
        if len(g) >= 2: ways.append({'P': [xy(q['lat'], q['lon']) for q in g], 't': t})
    KN = kn_map(); found = 0; total = 0; names = Counter()
    for R in routes.values():
        segs = R['segs']
        for i, c in enumerate(R['cps'][:-1]):
            total += 1
            road = segs[i]['m'] if i < len(segs) else segs[-1]['m']
            hx, hy = heading(road['p'], True)
            own = set(road.get('rd') or [])                      # the road you leave on; the one you came in on may well be the crossing road
            jla, jlo = junction(R, i); cx, cy = xy(jla, jlo); best = None
            for w in ways:
                t = w['t']; cls = CLASS.get(t.get('highway'), 0); nm = t.get('name', '')
                if not cls or (nm and nm in own): continue
                P = w['P']; dmin, ang = 1e9, 0
                for k in range(1, len(P)):
                    ax, ay = P[k - 1]; dx, dy = P[k][0] - ax, P[k][1] - ay; L2 = dx * dx + dy * dy
                    if not L2: continue
                    tt = max(0.0, min(1.0, ((cx - ax) * dx + (cy - ay) * dy) / L2)); d = math.hypot(cx - ax - dx * tt, cy - ay - dy * tt)
                    if d < dmin: dmin, ang = d, abs((dx * hx + dy * hy) / math.sqrt(L2))
                if dmin > 70 or ang > 0.64: continue          # must actually cross, at more than ~50 degrees
                score = (1 if (t.get('name') or t.get('ref')) else 0, cls, -dmin)   # a named road beats an unnamed lane
                if best is None or score > best[0]: best = (score, w)
            if best:
                t = best[1]['t']; cls = CLASS[t.get('highway')]
                try: lanes = int(str(t.get('lanes', '')).split(';')[0])
                except ValueError: lanes = 0
                if t.get('oneway') == 'yes' and lanes: lanes *= 2                # one carriageway of a divided road
                lanes = max(2, min(8, lanes or LANES[cls]))
                nm = t.get('name') or t.get('ref') or ''
                kn = t.get('name:kn') or KN.get(nm, '')
                c['x'] = [nm[:40], kn[:40], lanes, 1 if (lanes >= 4 or t.get('oneway') == 'yes') else 0]
                found += 1; names[nm] += 1
            else:
                c['x'] = ['', '', 2, 0]
    with open(DATA, 'w') as f:
        f.write(head + 'window.BLR_ROUTES = '); json.dump(routes, f, separators=(',', ':')); f.write(';\n')
    print('junctions:', total, ' with a real cross road:', found, ' named:', found - names[''], ' most common:', names.most_common(12))


if __name__ == '__main__':
    main()
