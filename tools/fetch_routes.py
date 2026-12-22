#!/usr/bin/env python3
"""Fetch real Bangalore road routes from OpenStreetMap and write js/routes-data.js for the game.

For every pair of game places it asks the public OSRM router (OpenStreetMap data) for the driving route,
picks checkpoints at real landmarks/junctions along it, and for each stretch between checkpoints finds a
second, different real road to use as the "back road" shortcut.

Run from the project folder:  python3 tools/fetch_routes.py
Takes a few minutes the first time (the public server allows about 1 request per second).
Responses are cached in tools/osrm_cache.json, so re-runs are fast.
Route data (c) OpenStreetMap contributors, ODbL. Routing by OSRM.
"""
import json, math, os, subprocess, time

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, 'osrm_cache.json')
OUT = os.path.join(os.path.dirname(HERE), 'js', 'routes-data.js')
UA = 'BangaloreRush3D/1.0 (offline route data generator)'
BASE = 'https://router.project-osrm.org/route/v1/driving/'

PLACES = [
    ('bannerghatta', 'Bannerghatta', 12.8004, 77.5776, 'green'), ('ecity', 'Electronic City', 12.8456, 77.6603, 'tech'),
    ('hebbal', 'Hebbal', 13.0358, 77.5970, 'flyover'), ('indiranagar', 'Indiranagar', 12.9784, 77.6408, 'shops'),
    ('jayanagar', 'Jayanagar', 12.9308, 77.5838, 'residential'), ('koramangala', 'Koramangala', 12.9352, 77.6245, 'shops'),
    ('majestic', 'Majestic', 12.9767, 77.5713, 'shops'), ('whitefield', 'Whitefield', 12.9698, 77.7500, 'tech'),
    ('yelahanka', 'Yelahanka', 13.1007, 77.5963, 'residential'),
    ('bellandur', 'Bellandur', 12.9260, 77.6762, 'tech'), ('btm', 'BTM Layout', 12.9166, 77.6101, 'residential'),
    ('hsr', 'HSR Layout', 12.9116, 77.6389, 'residential'), ('jpnagar', 'JP Nagar', 12.9063, 77.5857, 'residential'),
    ('malleshwaram', 'Malleshwaram', 13.0031, 77.5643, 'residential'), ('marathahalli', 'Marathahalli', 12.9569, 77.7011, 'tech')]
LANDMARKS = [
    ('Gottigere', 12.8580, 77.5860, 'green'), ('Hulimavu Gate', 12.8760, 77.6000, 'residential'), ('Meenakshi Mall', 12.8790, 77.5985, 'shops'),
    ('Arekere Gate', 12.8870, 77.5985, 'residential'), ('Bilekahalli', 12.8950, 77.6010, 'residential'), ('JD Mara Junction', 12.9040, 77.5990, 'shops'),
    ('Jayadeva Hospital', 12.9177, 77.5990, 'shops'), ('Swagath Cross', 12.9300, 77.6000, 'shops'), ('Adugodi', 12.9440, 77.6105, 'shops'),
    ('Silk Board', 12.9177, 77.6228, 'flyover'), ('Madiwala', 12.9226, 77.6174, 'shops'), ('Bommanahalli', 12.9082, 77.6238, 'shops'),
    ('HSR Layout', 12.9116, 77.6389, 'residential'), ('Banashankari', 12.9255, 77.5468, 'residential'), ('Dairy Circle', 12.9390, 77.6020, 'shops'),
    ('Forum Mall', 12.9347, 77.6112, 'shops'), ('Lalbagh', 12.9507, 77.5848, 'green'), ('Richmond Circle', 12.9653, 77.5985, 'shops'),
    ('Trinity Circle', 12.9730, 77.6210, 'shops'), ('Domlur', 12.9610, 77.6387, 'shops'), ('Bellandur', 12.9260, 77.6762, 'tech'),
    ('Marathahalli', 12.9569, 77.7011, 'tech'), ('Hoodi', 12.9906, 77.7160, 'tech'), ('ITPL', 12.9850, 77.7280, 'tech'),
    ('Tin Factory', 13.0000, 77.6670, 'shops'), ('KR Puram', 13.0070, 77.6960, 'flyover'), ('Hennur', 13.0358, 77.6400, 'residential'),
    ('Mekhri Circle', 13.0135, 77.5800, 'green'), ('Yeshwanthpur', 13.0285, 77.5400, 'shops'), ('Kodigehalli', 13.0600, 77.5870, 'residential'),
    ('Agara', 12.9230, 77.6480, 'residential'), ('Ibblur', 12.9200, 77.6650, 'tech'), ('Hosur Road Flyover', 12.8800, 77.6450, 'flyover'),
    ('Sony World Signal', 12.9370, 77.6270, 'shops'), ('Ejipura', 12.9450, 77.6300, 'shops'), ('Old Airport Road', 12.9600, 77.6480, 'shops'),
    ('Kundalahalli', 12.9640, 77.7160, 'tech'), ('Banaswadi', 13.0140, 77.6510, 'residential'), ('Nagawara', 13.0420, 77.6230, 'residential'),
    ('Sadashivanagar', 13.0060, 77.5800, 'green'), ('Shivajinagar', 12.9850, 77.6050, 'shops'), ('Cubbon Park', 12.9763, 77.5929, 'green'),
    ('Jalahalli Cross', 13.0400, 77.5200, 'shops'), ('BTM Layout', 12.9166, 77.6101, 'residential'), ('JP Nagar', 12.9063, 77.5857, 'residential')]
STEP_TURNS = ('turn', 'new name', 'fork', 'merge', 'on ramp', 'off ramp', 'roundabout', 'rotary', 'end of road')

cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
calls = [0]


def osrm(pts, alt=False):
    key = ';'.join('%.5f,%.5f' % (lon, lat) for lat, lon in pts)
    url = BASE + key + '?overview=full&geometries=geojson&steps=true' + ('&alternatives=true' if alt else '')
    if url in cache:
        return cache[url]
    for attempt in range(4):
        try:
            # curl is used instead of urllib because some macOS Python installs lack root certificates
            out = subprocess.run(['curl', '-s', '-m', '40', '-A', UA, url], capture_output=True, check=True).stdout
            data = json.loads(out)
            calls[0] += 1
            time.sleep(1.1)
            cache[url] = data if data.get('code') == 'Ok' else None
            if calls[0] % 20 == 0:
                json.dump(cache, open(CACHE, 'w'))
            return cache[url]
        except Exception:
            time.sleep(3 + attempt * 4)
    return None


COS = math.cos(math.radians(12.97))
def xy(lat, lon): return ((lon - 77.6) * COS * 111.32, (lat - 12.97) * 110.57)
def ll_of(x, y): return (y / 110.57 + 12.97, x / (COS * 111.32) + 77.6)
def cumul(P):
    c = [0.0]
    for i in range(1, len(P)):
        c.append(c[-1] + math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
    return c
def line(coords):
    ll = [(c[1], c[0]) for c in coords]
    P = [xy(*p) for p in ll]
    return ll, P, cumul(P)


def nearest(P, cum, q):
    best = (1e9, 0.0)
    for i in range(len(P) - 1):
        ax, ay = P[i]; dx, dy = P[i + 1][0] - ax, P[i + 1][1] - ay; L2 = dx * dx + dy * dy
        t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((q[0] - ax) * dx + (q[1] - ay) * dy) / L2))
        d = math.hypot(q[0] - ax - dx * t, q[1] - ay - dy * t)
        if d < best[0]:
            best = (d, cum[i] + (cum[i + 1] - cum[i]) * t)
    return best


def interp(ll, cum, s):
    if s <= 0: return ll[0]
    if s >= cum[-1]: return ll[-1]
    lo, hi = 0, len(cum) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if cum[mid] <= s: lo = mid
        else: hi = mid
    t = (s - cum[lo]) / ((cum[hi] - cum[lo]) or 1e-9)
    return (ll[lo][0] + (ll[hi][0] - ll[lo][0]) * t, ll[lo][1] + (ll[hi][1] - ll[lo][1]) * t)


def cut(ll, cum, s0, s1):
    return [interp(ll, cum, s0)] + [ll[i] for i, c in enumerate(cum) if s0 < c < s1] + [interp(ll, cum, s1)]


def rdp(pts, eps):
    if len(pts) < 3: return pts
    P = [xy(*p) for p in pts]; keep = [False] * len(pts); keep[0] = keep[-1] = True; stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop(); ax, ay = P[a]; dx, dy = P[b][0] - ax, P[b][1] - ay; L = math.hypot(dx, dy) or 1e-9; best, bi = 0, None
        for i in range(a + 1, b):
            d = abs((P[i][0] - ax) * dy - (P[i][1] - ay) * dx) / L
            if d > best: best, bi = d, i
        if bi is not None and best > eps:
            keep[bi] = True; stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


def simp(pts, maxn=26):
    eps = 0.012; out = rdp(pts, eps)
    while len(out) > maxn:
        eps *= 1.6; out = rdp(pts, eps)
    return [[round(a, 4), round(b, 4)] for a, b in out]


def spans(route, scale):
    out, s = [], 0.0
    for leg in route['legs']:
        for st in leg['steps']:
            d = st['distance'] / 1000 * scale
            if d > 0: out.append((s, s + d, st.get('name') or '', st.get('ref') or '', st['duration'], st['maneuver']['type']))
            s += d
    return out


def roads_in(sp, s0, s1):
    acc, refs, t, dsum = {}, set(), 0.0, 0.0
    for a, b, name, ref, dur, _ in sp:
        o = min(b, s1) - max(a, s0)
        if o <= 0: continue
        key = name or ref or 'Unnamed road'; acc[key] = acc.get(key, 0) + o
        if ref: refs.update(r.strip() for r in ref.split(';') if r.strip())
        t += dur * o / (b - a); dsum += o
    names = [k for k in sorted(acc, key=lambda k: -acc[k]) if k != 'Unnamed road'][:3] or ['Unnamed road']
    return names, sorted(refs), round(dsum / (t / 3600), 1) if t > 0 else 30.0


def kind_near(lat, lon):
    q = xy(lat, lon); best, kind = 3.0, 'shops'
    for item in LANDMARKS + [p[1:] for p in PLACES]:
        d = math.hypot(*(a - b for a, b in zip(xy(item[1], item[2]), q)))
        if d < best: best, kind = d, item[3]
    return kind


def overlap(cand_ll, mP, mcum):
    C = [xy(*p) for p in cand_ll[::3]] or [xy(*cand_ll[0])]
    return sum(1 for q in C if nearest(mP, mcum, q)[0] < 0.06) / len(C)


def back_for(c0, c1, main_ll, main_km):
    mP = [xy(*p) for p in main_ll]; mcum = cumul(mP); best = [None]
    def consider(rt):
        ll, P, cum = line(rt['geometry']['coordinates'])
        if len(ll) < 2: return
        km = cum[-1]; ov = overlap(ll, mP, mcum)
        if ov < 0.55 and km <= main_km * 1.7 + 0.3:
            score = km + ov * 2
            if best[0] is None or score < best[0][0]: best[0] = (score, rt, ll, km)
    r = osrm([c0, c1], alt=True)
    for rt in (r or {}).get('routes', []): consider(rt)
    if best[0] is None and main_km >= 1.0:
        (ax, ay), (bx, by) = xy(*c0), xy(*c1); L = math.hypot(bx - ax, by - ay) or 1; nx, ny = -(by - ay) / L, (bx - ax) / L
        for off in (0.6, -0.6, 1.1, -1.1):
            r2 = osrm([c0, ll_of((ax + bx) / 2 + nx * off, (ay + by) / 2 + ny * off), c1])
            if r2: consider(r2['routes'][0])
            if best[0]: break
    return best[0]


def build(a, b):
    r = osrm([(a[2], a[3]), (b[2], b[3])])
    if not r: return None
    rt = r['routes'][0]; ll, P, cum = line(rt['geometry']['coordinates']); L = cum[-1]
    sp = spans(rt, L / (rt['distance'] / 1000 or L))
    n = max(2, min(7, round(L / 5)))
    cands = []
    for nm, la, lo, kd in LANDMARKS:
        d, s = nearest(P, cum, xy(la, lo))
        if d <= 0.7 and 0.8 < s < L - 0.8: cands.append((s, nm, kd, True))
    prev = None
    for s0, s1, name, ref, dur, typ in sp:
        nm = name or ref
        if nm and nm != prev and typ in STEP_TURNS and 0.8 < s0 < L - 0.8: cands.append((s0, nm + ' junction', None, False))
        if nm: prev = nm
    chosen, last = [], 0.0
    for k in range(n):
        tgt, win = (k + 1) * L / (n + 1), L / (n + 1) * 0.5; pick = None
        for c in cands:
            if abs(c[0] - tgt) <= win and c[0] > last + 0.6 and c[1] not in [x[1] for x in chosen]:
                sc = abs(c[0] - tgt) + (0 if c[3] else 0.8)
                if pick is None or sc < pick[0]: pick = (sc, c)
        if pick: c = pick[1]
        else:
            nm = roads_in(sp, tgt - 0.1, tgt + 0.1)[0][0]; c = (tgt, nm + ' signal', None, False)
        chosen.append(c); last = c[0]
    cps = [{'n': a[1], 'la': a[2], 'lo': a[3], 'k': a[4], 's': 0.0}]
    for s, nm, kd, _ in chosen:
        la, lo = interp(ll, cum, s); cps.append({'n': nm, 'la': round(la, 4), 'lo': round(lo, 4), 'k': kd or kind_near(la, lo), 's': s})
    cps.append({'n': b[1], 'la': b[2], 'lo': b[3], 'k': b[4], 's': L})
    segs = []
    for i in range(len(cps) - 1):
        s0, s1 = cps[i]['s'], cps[i + 1]['s']; mll = cut(ll, cum, s0, s1); names, refs, v = roads_in(sp, s0, s1)
        seg = {'m': {'km': round(s1 - s0, 2), 'rd': names, 'ref': refs, 'v': v, 'p': simp(mll)}, 'b': None}
        bk = back_for(interp(ll, cum, s0), interp(ll, cum, s1), mll, s1 - s0)
        if bk:
            _, brt, bll, bkm = bk; bcum = cumul([xy(*p) for p in bll]); bnames, brefs, bv = roads_in(spans(brt, bkm / (brt['distance'] / 1000 or bkm)), 0, bkm)
            seg['b'] = {'km': round(bkm, 2), 'rd': bnames, 'ref': brefs, 'v': bv, 'p': simp(bll)}
        segs.append(seg)
    for c in cps: c.pop('s')
    return {'km': round(L, 1), 'min': round(rt['duration'] / 60), 'cps': cps, 'segs': segs}


def reverse(R):
    flip = lambda s: None if s is None else dict(s, p=s['p'][::-1])
    return {'km': R['km'], 'min': R['min'], 'cps': R['cps'][::-1], 'segs': [{'m': flip(s['m']), 'b': flip(s['b'])} for s in R['segs'][::-1]]}


def main():
    out = {}
    for i in range(len(PLACES)):
        for j in range(i + 1, len(PLACES)):
            a, b = PLACES[i], PLACES[j]; R = build(a, b)
            if not R:
                print('FAILED', a[0], b[0]); continue
            out[a[0] + '-' + b[0]] = R; out[b[0] + '-' + a[0]] = reverse(R)
            nb = sum(1 for s in R['segs'] if s['b'])
            print('%-26s %5.1f km  %3d min  backs %d/%d  via %s' % (a[0] + '-' + b[0], R['km'], R['min'], nb, len(R['segs']), ', '.join(c['n'] for c in R['cps'][1:-1])), flush=True)
    json.dump(cache, open(CACHE, 'w'))
    with open(OUT, 'w') as f:
        f.write('/* Real Bangalore routes generated by tools/fetch_routes.py.\n   Route data (c) OpenStreetMap contributors (ODbL), routed with OSRM. */\nwindow.BLR_ROUTES = ')
        json.dump(out, f, separators=(',', ':'))
        f.write(';\n')
    print('wrote', OUT, len(out), 'routes,', calls[0], 'requests')


if __name__ == '__main__':
    main()
